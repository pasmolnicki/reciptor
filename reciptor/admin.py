from django.contrib import admin

# Register your models here.
from .models import User, Receipt, ReceiptItem, ReceiptItemShare, Balance, Group, ReceiptPayment

admin.site.register(User)
admin.site.register(Receipt)
admin.site.register(ReceiptItem)
admin.site.register(ReceiptItemShare)
admin.site.register(Balance)
admin.site.register(Group)
admin.site.register(ReceiptPayment)