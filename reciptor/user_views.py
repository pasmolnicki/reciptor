import secrets

from django.contrib.auth import authenticate, login, logout
from django.db.models import Count, Q, Sum
from django.http import JsonResponse
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from .models import BalanceOwesTo, User, Balance, ReceiptItemShare, Group
from .decorators import require_authentication


class ReqisterPostData:
    email: str
    password: str
    name: str

    def __init__(self, data: dict):
        self.email = data.get("email")
        self.password = data.get("password")
        self.name = data.get("name")

    def is_valid(self):
        return all([self.email, self.password, self.name])


@ensure_csrf_cookie
@require_GET
def csrf_token(_):
    return JsonResponse({"detail": "CSRF cookie set."})


@require_POST
def register_user(request):
    data = ReqisterPostData(request.POST)

    if not data.is_valid():
        return JsonResponse({"error": "Email, password, and name are required."}, status=400)

    if User.objects.filter(email=data.email).exists():
        return JsonResponse({"error": "A user with this email already exists."}, status=400)

    if User.objects.filter(name=data.name).exists():
        return JsonResponse({"error": "A user with this name already exists."}, status=400)

    user = User.objects.create_user(email=data.email, password=data.password, name=data.name)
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


@require_GET
@require_authentication
def get_user_overview(request):
    user = request.user
    balance = Balance.objects.filter(user=user).first()
    group = user.group
    user_balances = BalanceOwesTo.objects.filter(balance=balance).select_related('user_context').values(
        "user_context__id", "user_context__name", "amount"
    ).order_by("user_context__name")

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
                {"id": member['user_context__id'], "name": member['user_context__name'], "amount": member['amount']}
                for member in user_balances
            ],
        } if group else None,
        "balance": {
            "amount": balance.total_balance if balance else 0,
            "currency": balance.currency,
        },
    })

@require_GET
@require_authentication
def get_user_group_members(request):
    users = request.user.group.all().order_by("name")
    return JsonResponse({
        "users": [
            {
                "id": user.id,
                "name": user.name,
            }
            for user in users
        ],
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