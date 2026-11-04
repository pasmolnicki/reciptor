import os
import tempfile

from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from receipt_parser import GenericReceiptParser


MAX_RECEIPT_SIZE = 10 * 1024 * 1024
ALLOWED_RECEIPT_EXTENSIONS = {".pdf", ".png"}


@ensure_csrf_cookie
@require_GET
def csrf_token(request):
    return JsonResponse({"detail": "CSRF cookie set."})


@require_POST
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
