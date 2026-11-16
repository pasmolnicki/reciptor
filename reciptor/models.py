from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone
from decimal import Decimal


class Group(models.Model):
    name = models.CharField(max_length=100)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return self.name


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("Email is required")

        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)

        if not extra_fields.get("is_staff"):
            raise ValueError("Superusers must have is_staff=True")
        if not extra_fields.get("is_superuser"):
            raise ValueError("Superusers must have is_superuser=True")

        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=150)
    group = models.ForeignKey(
        Group,
        models.SET_NULL,
        related_name="users",
        null=True,
        blank=True,
    )
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(default=timezone.now)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]

    def __str__(self) -> str:
        return self.name or self.email


class Receipt(models.Model):
    class Status(models.TextChoices):
        PARSING = "parsing", "Parsing"
        DRAFT = "draft", "Draft"
        CONFIRMED = "confirmed", "Confirmed"

    uploader = models.ForeignKey(
        User,
        models.PROTECT,
        related_name="uploaded_receipts",
    )
    group = models.ForeignKey(
        Group,
        models.PROTECT,
        related_name="receipts",
    )
    image = models.ImageField(upload_to="receipts/%Y/%m/")
    store_name = models.CharField(max_length=150, blank=True)
    purchase_date = models.DateField(null=True, blank=True)
    currency = models.CharField(max_length=3, default="PLN")
    subtotal = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
    )
    discount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0"),
        validators=[MinValueValidator(0)],
    )
    total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    status = models.CharField(
        max_length=10,
        choices=Status.choices,
        default=Status.PARSING,
    )
    raw_ocr_text = models.TextField(blank=True)
    ocr_data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"Receipt {self.pk} - {self.store_name or 'Unknown store'}"


class ReceiptItem(models.Model):
    receipt = models.ForeignKey(
        Receipt,
        models.CASCADE,
        related_name="items",
    )
    name = models.CharField(max_length=255)
    quantity = models.DecimalField(
        max_digits=10,
        decimal_places=3,
        default=Decimal("1"),
        validators=[MinValueValidator(0.001)],
    )
    unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(0)],
    )
    line_total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    discount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0"),
        validators=[MinValueValidator(0)],
    )
    position = models.PositiveIntegerField(default=0)
    source_name = models.CharField(max_length=255, blank=True)
    source_quantity = models.DecimalField(
        max_digits=10,
        decimal_places=3,
        null=True,
        blank=True,
    )
    source_unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
    )
    source_line_total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
    )
    raw_ocr_data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("position", "pk")

    def __str__(self) -> str:
        return f"{self.name} ({self.line_total})"


class ReceiptPayment(models.Model):
    receipt = models.OneToOneField(
        Receipt,
        models.CASCADE,
        related_name="payment",
    )
    payer = models.ForeignKey(
        User,
        models.PROTECT,
        related_name="receipt_payments",
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    paid_at = models.DateTimeField(default=timezone.now)

    def __str__(self) -> str:
        return f"{self.payer} paid {self.amount}"


class ReceiptItemShare(models.Model):
    item = models.ForeignKey(
        ReceiptItem,
        models.CASCADE,
        related_name="shares",
    )
    user = models.ForeignKey(
        User,
        models.PROTECT,
        related_name="receipt_item_shares",
    )
    quantity = models.DecimalField(
        max_digits=10,
        decimal_places=3,
        default=Decimal("1"),
        validators=[MinValueValidator(0.001)],
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("item", "user"),
                name="unique_receipt_item_user_share",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user} owes {self.amount} for {self.item.name}"


class Balance(models.Model):
    user = models.OneToOneField(
        User,
        models.CASCADE,
        related_name="balance",
    )
    total_balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0"),
    )
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.user}: {self.total_balance}"