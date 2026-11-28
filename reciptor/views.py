import os
import secrets
import tempfile

from django.contrib.auth import authenticate, login, logout
from django.db.models import Count, Q, Sum
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from receipt_parser import GenericReceiptParser
from .models import Receipt, ReceiptItem, User, Balance, ReceiptItemShare, Group
from .decorators import require_authentication

MAX_RECEIPT_SIZE = 10 * 1024 * 1024
ALLOWED_RECEIPT_EXTENSIONS = {".pdf", ".png"}


@ensure_csrf_cookie
@require_GET
def csrf_token(_):
    return JsonResponse({"detail": "CSRF cookie set."})


@require_POST
def register_user(request):
    email = request.POST.get("email")
    password = request.POST.get("password")
    name = request.POST.get("name")

    if not email or not password or not name:
        return JsonResponse({"error": "Email, password, and name are required."}, status=400)

    if User.objects.filter(email=email).exists():
        return JsonResponse({"error": "A user with this email already exists."}, status=400)

    if User.objects.filter(name=name).exists():
        return JsonResponse({"error": "A user with this name already exists."}, status=400)

    user = User.objects.create_user(email=email, password=password, name=name)
    Balance.objects.create(user=user)

    return JsonResponse({"detail": "User registered successfully."})


@require_POST
def auth(request):
    user = authenticate(request, email=request.POST.get("email"), password=request.POST.get("password"))
    if user is not None:
        login(request, user)
        return JsonResponse({"detail": "Authentication successful."})
    else:
        return JsonResponse({"error": "Invalid username or password."}, status=401)


@require_GET
@require_authentication
def deauth(request):
    logout(request)
    return JsonResponse({"detail": "Deauthentication successful."})


@require_POST
@require_authentication
def parse_receipt(request):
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

        total_discount = (receipt.discount if receipt.discount else 0.0) + (receipt.bonus_discount if receipt.bonus_discount else 0.0)

        # Save the receipt and its items to the database
        Receipt.objects.create(
            uploader=request.user,
            group=request.user.group,
            store_name=receipt.store,
            purchase_date=receipt.date,
            image=uploaded_receipt,
            total=receipt.total,
            discount=total_discount,
            subtotal=receipt.total - total_discount,
            currency=receipt.currency,
            status=Receipt.Status.DRAFT,
            raw_ocr_text=receipt.raw_text,
        )

        return JsonResponse({
            "products": [
                {
                    "product": product["product"],
                    "cost": product["cost"],
                }
                for product in receipt.products
            ],
            "total": receipt.total,
        })
    except (OSError, ValueError) as error:
        return JsonResponse({"error": str(error)}, status=422)
    finally:
        if temporary_path is not None:
            try:
                os.unlink(temporary_path)
            except OSError:
                pass


@require_GET
@require_authentication
def get_user_overview(request):
    user = request.user
    balance = Balance.objects.filter(user=user).first()
    group = user.group
    debts_by_user = {}

    if group:
        debts = (
            ReceiptItemShare.objects.filter(
                user=user,
                item__receipt__group=group,
                item__receipt__payment__isnull=False,
                item__receipt__payment__payer__group=group,
            )
            .exclude(item__receipt__payment__payer=user)
            .values(
                "item__receipt__payment__payer_id",
                "item__receipt__payment__payer__name",
                "item__receipt__currency",
            )
            .annotate(amount=Sum("amount"))
            .order_by("item__receipt__payment__payer__name")
        )

        for debt in debts:
            payer_id = debt["item__receipt__payment__payer_id"]
            payer_debt = debts_by_user.setdefault(
                payer_id,
                {
                    "user_id": payer_id,
                    "name": debt["item__receipt__payment__payer__name"],
                    "totals": [],
                },
            )
            payer_debt["totals"].append(
                {
                    "amount": debt["amount"],
                    "currency": debt["item__receipt__currency"],
                }
            )

    return JsonResponse({
        "user": {
            "id": user.id,
            "name": user.name,
        },
        "group": {
            "id": group.id,
            "name": group.name,
            "code": group.group_code,
            "members": [
                {"id": member.id, "name": member.name}
                for member in group.users.exclude(id=user.id).order_by("name")
            ],
        } if group else None,
        "owes_to": list(debts_by_user.values()),
        "balance": {
            "amount": balance.total_balance if balance else 0,
        },
    })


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
    user = request.user
    try:
        receipt = Receipt.objects.get(id=receipt_id)
    except Receipt.DoesNotExist:
        return JsonResponse({"error": "Receipt not found."}, status=404)

    receipt_items = ReceiptItem.objects.filter(receipt=receipt)
    shared_items = ReceiptItemShare.objects.filter(receipt=receipt)

    return JsonResponse({
        "receipt": {
            "status": receipt.status,
            "id": receipt.id,
            "created_at": receipt.created_at,
            "total_amount": receipt.total_amount,
            "currency": receipt.currency,
            "items": [
                {
                    "id": item.id,
                    "product": item.product,
                    "cost": item.cost,
                    "users": [
                        {
                            "id": share.user.id,
                            "name": share.user.name,
                        }
                        for share in shared_items.filter(receipt_item=item)
                    ]
                }
                for item in receipt_items
            ]
        }
    })

@require_GET
@require_authentication
def get_all_groups(request):
    search = request.GET.get("search", "").strip()
    groups = Group.objects.annotate(member_count=Count("users"))

    if search:
        search_query = Q(name__icontains=search) | Q(group_code__iexact=search)
        if search.isdecimal():
            search_query |= Q(id=int(search))
        groups = groups.filter(search_query)

    return JsonResponse({
        "groups": [
            {
                "id": group.id,
                "name": group.name,
                "code": group.group_code,
                "member_count": group.member_count,
            }
            for group in groups.order_by("name")[:20]
        ]
    })

@require_POST
@require_authentication
def create_group(request):
    group_name = request.POST.get("name", "").strip()
    if not group_name:
        return JsonResponse({"error": "Group name is required."}, status=400)

    if request.user.group_id:
        return JsonResponse({"error": "You already belong to a group."}, status=400)

    if Group.objects.filter(name__iexact=group_name).exists():
        return JsonResponse({"error": "A group with this name already exists."}, status=400)

    group_code = secrets.token_hex(5).upper()
    while Group.objects.filter(group_code=group_code).exists():
        group_code = secrets.token_hex(5).upper()

    group = Group.objects.create(
        name=group_name,
        group_code=group_code,
        admin=request.user,
    )
    request.user.group = group
    request.user.save()

    return JsonResponse({
        "id": group.id,
        "name": group.name,
        "code": group.group_code,
    })


@require_POST
@require_authentication
def join_group(request):
    identifier = request.POST.get("identifier", "").strip()
    if not identifier:
        return JsonResponse({"error": "Enter a group name or code."}, status=400)

    if request.user.group_id:
        return JsonResponse({"error": "You already belong to a group."}, status=400)

    group = Group.objects.filter(group_code__iexact=identifier).first()
    if group is None:
        group = Group.objects.filter(name__iexact=identifier).first()
    if group is None and identifier.isdecimal():
        group = Group.objects.filter(id=int(identifier)).first()
    if group is None:
        return JsonResponse({"error": "No group matched that name or code."}, status=404)

    request.user.group = group
    request.user.save(update_fields=["group"])

    return JsonResponse({
        "id": group.id,
        "name": group.name,
        "code": group.group_code,
    })