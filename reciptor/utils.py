from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from django.db import transaction
from django.utils.dateparse import parse_date
from django.db import models

from .models import Receipt, ReceiptItem, ReceiptItemShare, Balance, Group, ReceiptPayment, User, BalanceOwesTo

MONEY_PRECISION = Decimal("0.01")
QUANTITY_PRECISION = Decimal("0.001")
MAX_MONEY_VALUE = Decimal("9999999999.99")
MAX_QUANTITY_VALUE = Decimal("9999999.999")


def _decimal(value, field_name, *, minimum=None, maximum=None, nullable=False):
    if value is None or value == "":
        if nullable:
            return None
        raise ValueError(f"{field_name} is required.")

    try:
        number = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as error:
        raise ValueError(f"{field_name} must be a number.") from error

    if not number.is_finite():
        raise ValueError(f"{field_name} must be a finite number.")
    if minimum is not None and number < minimum:
        raise ValueError(f"{field_name} must be at least {minimum}.")
    if maximum is not None and number > maximum:
        raise ValueError(f"{field_name} must be no more than {maximum}.")
    return number


def _split_amount(amount, count):
    cents = int((amount * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    base, remainder = divmod(cents, count)
    return [
        Decimal(base + (index < remainder)) / 100
        for index in range(count)
    ]


@transaction.atomic
def update_whole_group_balances(group):
    balances = Balance.objects.filter(user__group=group).prefetch_related("user")
    all_receipts = Receipt.objects.filter(group=group, status=Receipt.Status.CONFIRMED).prefetch_related(
        "items__shares",
        "items__shares__user",
    )
    payments = ReceiptPayment.objects.filter(receipt__group=group).select_related("payer")
    balances.update(total_balance=Decimal("0"))
    user_balances = {balance.user.name: {b.user.name:Decimal("0") for b in balances if b.user.id != balance.user.id} for balance in balances}

    for receipt in all_receipts:
        shares = ReceiptItemShare.objects.filter(item__receipt=receipt).select_related("user", "item")
        total_per_user = shares.values("user__name").annotate(total_amount=models.Sum("amount"))
        payer_id = payments.filter(receipt=receipt).values_list("payer__name", flat=True).first()

        for share in total_per_user:
            user_id = share["user__name"]
            amount = share["total_amount"]

            if user_id == payer_id:
                continue  # Skip the payer's own shares

            user_balances[payer_id][user_id] += amount # Payer should receive money from the user
            user_balances[user_id][payer_id] += -amount # User owes money to the payer

        # print(f"Receipt {receipt.id} shares: {list(total_per_user)}, sum={sum([d['total_amount'] for d in list(total_per_user)])}, receipt_total={receipt.total}")
    # print(f"User balances: {user_balances}")
    for balance in balances:
        balance.total_balance = sum([v for _, v in user_balances[balance.user.name].items()])
        balance.updated_at = models.functions.Now()
        balance.save()

        BalanceOwesTo.objects.filter(balance=balance).delete()
        BalanceOwesTo.objects.bulk_create([
            BalanceOwesTo(balance=balance, user_context=User.objects.get(name=other_user_name), amount=amount)
            for other_user_name, amount in user_balances[balance.user.name].items()
        ])
        # print(f"Updating balance for {balance.user.name}: total_balance={balance.total_balance}, related_users={list(balance.user_relation.values_list('name', flat=True))}") 


@transaction.atomic
def update_receipt_details(receipt: Receipt, data: dict, allowed_user_ids: set[int]) -> None:
    item_data = data.get("items")
    if not isinstance(item_data, list):
        raise ValueError("Items must be provided as a list.")

    store_name = data.get("store_name")
    currency = data.get("currency")
    purchase_date = data.get("purchase_date")
    if not isinstance(store_name, str) or len(store_name) > 150:
        raise ValueError("Store name must be 150 characters or fewer.")
    if not isinstance(currency, str) or len(currency) != 3:
        raise ValueError("Currency must be a three-letter code.")

    if purchase_date in ("", None):
        parsed_purchase_date = None
    else:
        parsed_purchase_date = parse_date(purchase_date) if isinstance(purchase_date, str) else None
        if parsed_purchase_date is None:
            raise ValueError("Purchase date must be a valid date.")

    subtotal = _decimal(
        data.get("subtotal"),
        "Subtotal",
        minimum=Decimal("0"),
        maximum=MAX_MONEY_VALUE,
    )
    discount = _decimal(
        data.get("discount"),
        "Discount",
        minimum=Decimal("0"),
        maximum=MAX_MONEY_VALUE,
    )
    bonus_discount = _decimal(
        data.get("bonus_discount"),
        "Bonus discount",
        minimum=Decimal("0"),
        maximum=MAX_MONEY_VALUE,
    )

    prepared_items = []
    seen_item_ids = set()
    for row in item_data:
        if not isinstance(row, dict):
            raise ValueError("Each item must be an object.")

        item_id = row.get("id")
        if item_id is not None:
            if not isinstance(item_id, int) or isinstance(item_id, bool) or item_id in seen_item_ids:
                raise ValueError("Item IDs must be unique integers.")
            seen_item_ids.add(item_id)

        name = row.get("name")
        if not isinstance(name, str) or not name.strip() or len(name) > 255:
            raise ValueError("Each item needs a name of 255 characters or fewer.")

        quantity = _decimal(
            row.get("quantity"),
            "Item quantity",
            minimum=QUANTITY_PRECISION,
            maximum=MAX_QUANTITY_VALUE,
        ).quantize(QUANTITY_PRECISION)
        unit_price = _decimal(
            row.get("unit_price"),
            "Unit price",
            minimum=Decimal("0"),
            maximum=MAX_MONEY_VALUE,
            nullable=True,
        )
        if unit_price is not None:
            unit_price = unit_price.quantize(MONEY_PRECISION)
        line_total = _decimal(
            row.get("line_total"),
            "Item total",
            minimum=Decimal("0"),
            maximum=MAX_MONEY_VALUE,
        ).quantize(MONEY_PRECISION)
        item_discount = _decimal(
            row.get("discount"),
            "Item discount",
            minimum=Decimal("0"),
            maximum=MAX_MONEY_VALUE,
        ).quantize(MONEY_PRECISION)
        if item_discount > line_total:
            raise ValueError("An item discount cannot exceed its total.")

        user_ids = row.get("user_ids", [])
        if (
            not isinstance(user_ids, list)
            or any(
                not isinstance(user_id, int) or isinstance(user_id, bool)
                for user_id in user_ids
            )
            or len(user_ids) != len(set(user_ids))
        ):
            raise ValueError("Item users must be a list of unique user IDs.")
        if not set(user_ids).issubset(allowed_user_ids):
            raise ValueError("Item users must belong to this receipt's group.")

        prepared_items.append({
            "id": item_id,
            "name": name.strip(),
            "quantity": quantity,
            "unit_price": unit_price,
            "line_total": line_total,
            "discount": item_discount,
            "user_ids": user_ids,
        })

    existing_items = {
        item.pk: item
        for item in ReceiptItem.objects.filter(receipt=receipt)
    }
    if not seen_item_ids.issubset(existing_items):
        raise ValueError("An item does not belong to this receipt.")

    item_discount_total = sum(
        (row["discount"] for row in prepared_items),
        Decimal("0"),
    )
    total = subtotal - discount - bonus_discount - item_discount_total
    if total < 0:
        raise ValueError("Discounts cannot exceed the subtotal.")

    receipt.store_name = store_name.strip()
    receipt.purchase_date = parsed_purchase_date
    receipt.currency = currency.upper()
    receipt.subtotal = subtotal.quantize(MONEY_PRECISION)
    receipt.discount = discount.quantize(MONEY_PRECISION)
    receipt.bonus_discount = bonus_discount.quantize(MONEY_PRECISION)
    receipt.total = total.quantize(MONEY_PRECISION)
    receipt.status = Receipt.Status.CONFIRMED
    receipt.save()

    retained_item_ids = set()
    for row in prepared_items:
        item = existing_items.get(row["id"])
        if item is None:
            item = ReceiptItem(receipt=receipt)
        item.name = row["name"]
        item.quantity = row["quantity"]
        item.unit_price = row["unit_price"]
        item.line_total = row["line_total"]
        item.discount = row["discount"]
        item.save()
        retained_item_ids.add(item.pk)

        user_ids = row["user_ids"]
        ReceiptItemShare.objects.filter(item=item).exclude(
            user_id__in=user_ids,
        ).delete()
        if not user_ids:
            continue

        amount_shares = _split_amount(
            row["line_total"] - row["discount"],
            len(user_ids),
        )
        quantity_shares = [
            (row["quantity"] / len(user_ids)).quantize(QUANTITY_PRECISION)
            for _ in user_ids
        ]
        quantity_shares[-1] = row["quantity"] - sum(
            quantity_shares[:-1],
            Decimal("0"),
        )
        for user_id, amount, quantity in zip(
            user_ids,
            amount_shares,
            quantity_shares,
        ):
            ReceiptItemShare.objects.update_or_create(
                item=item,
                user_id=user_id,
                defaults={"amount": amount, "quantity": quantity},
            )

    # Update the receipt's payment information if provided
    if User.objects.filter(id=data["payer"]).exists():
        ReceiptPayment.objects.update_or_create(
            receipt=receipt,
            defaults={"payer_id": data["payer"]},
        )

    # Update the balances for all users in the group after modifying the receipt
    update_whole_group_balances(receipt.group)
    ReceiptItem.objects.filter(receipt=receipt).exclude(pk__in=retained_item_ids).delete()
