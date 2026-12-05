"""
URL configuration for web project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path
from reciptor.views import \
    csrf_token, parse_receipt, get_user_overview, auth, deauth, register_user, \
    get_user_receipts_overview, get_user_receipt_details, save_user_receipt_details, \
    get_all_groups, create_group, join_group, test_calculate_balances

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/csrf/', csrf_token, name='csrf-token'),
    path('api/receipts/parse/', parse_receipt, name='parse-receipt'),
    path('api/overview/', get_user_overview, name='get-user-overview'),
    path('api/auth/', auth, name='auth'),
    path('api/register/', register_user, name='register'),
    path('api/deauth/', deauth, name='deauth'),
    path('api/receipts/overview/', get_user_receipts_overview, name='get-user-receipts-overview'),
    path('api/receipts/<int:receipt_id>/', get_user_receipt_details, name='get-user-receipt-detail'),
    path('api/receipts/<int:receipt_id>/update/', save_user_receipt_details, name='update-user-receipt-detail'),
    path('api/groups/', get_all_groups, name='get-groups'),
    path('api/groups/create/', create_group, name='create-group'),
    path('api/groups/join/', join_group, name='join-group'),
    path('api/groups/<int:group_id>/update_balances/', test_calculate_balances, name='update-whole-group-balances'),
]
