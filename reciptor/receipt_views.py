import os
import tempfile
import json
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.http import require_GET, require_POST
from django.db.models import Q

from receipt_parser import GenericReceiptParser
from .models import Receipt, ReceiptItem, ReceiptItemShare, ReceiptPayment
from .decorators import require_authentication
from .utils import update_receipt_details as save_receipt_details


MAX_RECEIPT_SIZE = 10 * 1024 * 1024
ALLOWED_RECEIPT_EXTENSIONS = {".pdf", ".png"}


@require_POST
@require_authentication
def parse_receipt(request):
    if request.user.group_id is None:
        return JsonResponse({"error": "Join a group before uploading a receipt."}, status=400)

    uploaded_receipt = request.FILES.get("receipt")
    if uploaded_receipt is None:
        return JsonResponse({"error": "A receipt file is required."}, status=400)

    extension = os.path.splitext(uploaded_receipt.name)[1].lower()
    if extension not in ALLOWED_RECEIPT_EXTENSIONS:
        return JsonResponse({"error": "Only PDF and PNG receipts are supported."}, status=400)

    if uploaded_receipt.size > MAX_RECEIPT_SIZE:
        return JsonResponse({"error": "The receipt must be smaller than 10 MB."}, status=400)

    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=extension, delete=False) as temporary_file:
            temporary_path = temporary_file.name
            for chunk in uploaded_receipt.chunks():
                temporary_file.write(chunk)

        receipt = GenericReceiptParser(temporary_path).parse_receipt()

        parsed_items = []
        subtotal = Decimal("0")
        item_discounts = Decimal("0")
        for position, product in enumerate(receipt.products):
            try:
                line_total = Decimal(str(product["cost"])).quantize(Decimal("0.01"))
            except (InvalidOperation, TypeError, ValueError) as error:
                raise ValueError("A parsed item has an invalid total.") from error
            if line_total < 0:
                raise ValueError("A parsed item has a negative total.")

            try:
                quantity = Decimal(str(product.get("quantity") or 1)).quantize(Decimal("0.001"))
                unit_price = product.get("unit_price")
                unit_price = (
                    Decimal(str(unit_price)).quantize(Decimal("0.01"))
                    if unit_price is not None
                    else None
                )
                item_discount = abs(
                    Decimal(str(product.get("discount") or 0)).quantize(Decimal("0.01"))
                )
            except (InvalidOperation, TypeError, ValueError) as error:
                raise ValueError("A parsed item has invalid pricing.") from error
            if quantity <= 0 or (unit_price is not None and unit_price < 0):
                raise ValueError("A parsed item has invalid quantity or unit price.")

            parsed_items.append({
                "name": product["product"],
                "quantity": quantity,
                "unit_price": unit_price,
                "line_total": line_total,
                "discount": item_discount,
                "position": position,
            })
            subtotal += line_total
            item_discounts += item_discount

        try:
            total_discount = abs(
                Decimal(str(receipt.discount or 0)).quantize(Decimal("0.01"))
            )
            bonus_discount = abs(
                Decimal(str(receipt.bonus_discount or 0)).quantize(Decimal("0.01"))
            )
            parsed_total = (
                Decimal(str(receipt.total)).quantize(Decimal("0.01"))
                if receipt.total is not None
                else subtotal - total_discount - bonus_discount - item_discounts
            )
        except (InvalidOperation, TypeError, ValueError) as error:
            raise ValueError("The parsed receipt totals are invalid.") from error
        if parsed_total < 0:
            raise ValueError("The parsed receipt total cannot be negative.")

        with transaction.atomic():
            saved_receipt = Receipt.objects.create(
                uploader=request.user,
                group=request.user.group,
                store_name=receipt.store,
                purchase_date=receipt.date,
                image=uploaded_receipt,
                total=parsed_total,
                discount=total_discount,
                bonus_discount=bonus_discount,
                subtotal=subtotal,
                currency=receipt.currency,
                status=Receipt.Status.DRAFT,
                raw_ocr_text=receipt.raw_text,
            )
            ReceiptItem.objects.bulk_create([
                ReceiptItem(receipt=saved_receipt, **product)
                for product in parsed_items
            ])

        return JsonResponse({
            "receipt_id": saved_receipt.id,
            "products": [
                {
                    "product": product["name"],
                    "cost": float(product["line_total"]),
                }
                for product in parsed_items
            ],
            "total": float(saved_receipt.total),
        })
    except (OSError, ValueError) as error:
        return JsonResponse({"error": str(error)}, status=422)
    finally:
        if temporary_path is not None:
            try:
                os.unlink(temporary_path)
            except OSError:
                pass

def paginated_request_params(request):
    try:
        page = int(request.GET.get("page", 1))
        page_size = int(request.GET.get("page_size", 10))
        sort_by = request.GET.get("sort_by", "created_at")
    except ValueError:
        raise ValueError("Page and page size must be integers.")

    if page < 1 or page_size < 1 or page_size > 100:
        raise ValueError("Page must be >= 1, page size must be between 1 and 100.")

    offset = (page - 1) * page_size
    return page, page_size, sort_by, offset

@require_GET
@require_authentication
def get_group_receipts_overview(request):
    user = request.user
    if user.group is None:
        return JsonResponse({"error": "You are not part of any group."}, status=400)

    try:
        page, page_size, sort_by, offset = paginated_request_params(request)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)

    receipts = (
        Receipt.objects.filter(group=user.group)
        .order_by(f"-{sort_by}", "-id")
    )

    paginated_receipts = receipts[offset:offset + page_size]

    return JsonResponse({
        "receipts": [
            {
                "id": receipt.id,
                "created_at": receipt.created_at,
                "store_name": receipt.store_name or f"Receipt #{receipt.id}",
                "total": receipt.total,
                "currency": receipt.currency,
                "status": receipt.status,
                "uploaded_by_user": receipt.uploader_id == user.id,
            }
            for receipt in paginated_receipts
        ],
        "total_count": receipts.count(),
        "page": page,
        "page_size": page_size,
    })

@require_GET
@require_authentication
def test_calculate_balances(request, group_id):
    from .utils import update_whole_group_balances
    update_whole_group_balances(group_id)
    return JsonResponse({"message": "Balances updated successfully."})

@require_GET
@require_authentication
def get_user_receipts_overview(request):
    user = request.user
    receipts = (
        Receipt.objects.filter(
            Q(uploader=user) | Q(items__shares__user=user)
        )
        .distinct()
        .order_by("-created_at", "-pk")[:5]
    )

    return JsonResponse({
        "receipts": [
            {
                "id": receipt.id,
                "created_at": receipt.created_at,
                "store_name": receipt.store_name or f"Receipt #{receipt.id}",
                "total": receipt.total,
                "currency": receipt.currency,
                "status": receipt.status,
                "uploaded": receipt.uploader_id == user.id,
                "shared": ReceiptItemShare.objects.filter(
                    item__receipt=receipt,
                    user=user,
                ).exists(),
            }
            for receipt in receipts
        ]
    })


@require_GET
@require_authentication
def get_user_receipt_details(request, receipt_id):
    try:
        receipt = Receipt.objects.select_related("group", "uploader").get(id=receipt_id)
    except Receipt.DoesNotExist:
        return JsonResponse({"error": "Receipt not found."}, status=404)

    if receipt.uploader_id != request.user.id and receipt.group_id != request.user.group_id:
        return JsonResponse({"error": "You do not have access to this receipt."}, status=403)

    receipt_items = ReceiptItem.objects.filter(receipt=receipt).prefetch_related("shares__user")
    payer = ReceiptPayment.objects.filter(receipt=receipt).first().payer.id if ReceiptPayment.objects.filter(receipt=receipt).exists() else None

    return JsonResponse({
        "receipt": {
            "id": receipt.id,
            "status": receipt.status,
            "store_name": receipt.store_name,
            "purchase_date": receipt.purchase_date,
            "total_amount": receipt.total,
            "discount": receipt.discount,
            "bonus_discount": receipt.bonus_discount,
            "subtotal": receipt.subtotal,
            "currency": receipt.currency,
            "payer": payer,
            "my_id": request.user.id,
            "group_users": [
                {"id": user.id, "name": user.name}
                for user in receipt.group.users.order_by("name")
            ],
            "items": [
                {
                    "id": item.id,
                    "name": item.name,
                    "line_total": item.line_total,
                    "quantity": item.quantity,
                    "unit_price": item.unit_price,
                    "discount": item.discount,
                    "users": [
                        {
                            "id": share.user.id,
                            "name": share.user.name,
                        }
                        for share in item.shares.all()
                    ]
                }
                for item in receipt_items
            ]
        }
    })


@require_POST
@require_authentication
def save_user_receipt_details(request, receipt_id):
    if request.content_type != "application/json":
        return JsonResponse({"error": "A JSON receipt copy is required."}, status=400)
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "The receipt copy is not valid JSON."}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({"error": "The receipt copy must be an object."}, status=400)

    try:
        with transaction.atomic():
            receipt = Receipt.objects.select_for_update().get(id=receipt_id)
            if receipt.uploader_id != request.user.id:
                return JsonResponse({"error": "You do not have permission to update this receipt."}, status=403)
            group_user_ids = set(receipt.group.users.values_list("id", flat=True))
            save_receipt_details(receipt, data, group_user_ids)
    except Receipt.DoesNotExist:
        return JsonResponse({"error": "Receipt not found."}, status=404)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)

    return JsonResponse({"message": "Receipt details updated successfully."})