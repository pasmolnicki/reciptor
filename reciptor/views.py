import os
import tempfile

from django.contrib.auth import authenticate, login, logout
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from receipt_parser import GenericReceiptParser
from .models import Receipt, ReceiptItem, User, Balance


MAX_RECEIPT_SIZE = 10 * 1024 * 1024
ALLOWED_RECEIPT_EXTENSIONS = {".pdf", ".png"}


@ensure_csrf_cookie
@require_GET
def csrf_token(request):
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
def deauth(request):
    if request.user.is_authenticated:
        logout(request)
        return JsonResponse({"detail": "Deauthentication successful."})
    else:
        return JsonResponse({"error": "User is not authenticated."}, status=401)

@require_POST
def parse_receipt(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)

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


@require_GET
def get_user_overview(request, user_id):
    # Make suer this user is authenticated
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Authentication required."}, status=401)

    user = request.user
    balance = Balance.objects.filter(user=user).first()

    return JsonResponse({
        "user": {
            "id": user.id,
            "name": user.name,
            "group": user.group.name if user.group else None,
        },
        "balance": {
            "amount": balance.amount if balance else 0,
            "currency": balance.currency if balance else None,
        },
    })