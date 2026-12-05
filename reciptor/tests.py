from datetime import date
import json
import tempfile
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse

from .models import Balance, Group, Receipt, ReceiptItem, ReceiptItemShare, ReceiptPayment


class OverviewApiTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            email="member@example.com",
            password="test-password",
            name="Member",
        )
        self.other_user = user_model.objects.create_user(
            email="payer@example.com",
            password="test-password",
            name="Payer",
        )
        self.group = Group.objects.create(
            name="Household",
            group_code="HOUSE12345",
            admin=self.other_user,
        )
        self.user.group = self.group
        self.user.save(update_fields=["group"])
        self.other_user.group = self.group
        self.other_user.save(update_fields=["group"])
        Balance.objects.create(user=self.user, total_balance=Decimal("12.34"))
        self.client.force_login(self.user)

    def create_receipt(self, uploader, store_name):
        return Receipt.objects.create(
            uploader=uploader,
            group=self.group,
            image="receipt.png",
            store_name=store_name,
            currency="PLN",
            total=Decimal("20.00"),
            status=Receipt.Status.CONFIRMED,
        )

    def test_overview_includes_balance_members_and_amount_owed_to_payer(self):
        receipt = self.create_receipt(self.other_user, "Market")
        item = ReceiptItem.objects.create(
            receipt=receipt,
            name="Apples",
            line_total=Decimal("7.50"),
        )
        ReceiptPayment.objects.create(receipt=receipt, payer=self.other_user)
        ReceiptItemShare.objects.create(
            item=item,
            user=self.user,
            amount=Decimal("7.50"),
        )

        response = self.client.get(reverse("get-user-overview"))

        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["balance"]["amount"], "12.34")
        self.assertEqual(data["group"]["members"], [
            {"id": self.other_user.id, "name": self.other_user.name},
        ])
        self.assertEqual(data["owes_to"], [
            {
                "user_id": self.other_user.id,
                "name": self.other_user.name,
                "totals": [{"amount": "7.50", "currency": "PLN"}],
            },
        ])

    def test_receipt_history_combines_uploads_and_shares_in_creation_order(self):
        receipts = []
        for index in range(6):
            uploader = self.user if index in (0, 5) else self.other_user
            receipts.append(self.create_receipt(uploader, f"Store {index}"))

        shared_item = ReceiptItem.objects.create(
            receipt=receipts[1],
            name="Bread",
            line_total=Decimal("2.00"),
        )
        ReceiptItemShare.objects.create(
            item=shared_item,
            user=self.user,
            amount=Decimal("2.00"),
        )

        response = self.client.get(reverse("get-user-receipts-overview"))

        self.assertEqual(response.status_code, 200)
        history = response.json()["receipts"]
        self.assertEqual(len(history), 5)
        self.assertEqual(history[0]["id"], receipts[5].id)
        self.assertTrue(history[0]["uploaded"])
        shared_receipt = next(row for row in history if row["id"] == receipts[1].id)
        self.assertTrue(shared_receipt["shared"])


class GroupApiTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            email="member@example.com",
            password="test-password",
            name="Member",
        )
        self.client.force_login(self.user)

    def test_create_group_assigns_user_and_generates_unique_code(self):
        response = self.client.post(
            reverse("create-group"),
            {"name": "Weekend shoppers"},
        )

        self.assertEqual(response.status_code, 200)
        group = Group.objects.get(name="Weekend shoppers")
        self.user.refresh_from_db()
        self.assertEqual(self.user.group, group)
        self.assertEqual(group.admin, self.user)
        self.assertRegex(group.group_code, r"^[A-F0-9]{10}$")

    def test_group_can_be_found_and_joined_by_code(self):
        group = Group.objects.create(
            name="Household",
            group_code="HOUSE12345",
        )

        search_response = self.client.get(
            reverse("get-groups"),
            {"search": group.group_code},
        )
        self.assertEqual(search_response.status_code, 200)
        self.assertEqual(
            search_response.json()["groups"][0]["code"],
            group.group_code,
        )

        join_response = self.client.post(
            reverse("join-group"),
            {"identifier": group.group_code},
        )
        self.assertEqual(join_response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.group, group)


class ReceiptEditingApiTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            email="editor@example.com",
            password="test-password",
            name="Editor",
        )
        self.member = user_model.objects.create_user(
            email="member@example.com",
            password="test-password",
            name="Member",
        )
        self.group = Group.objects.create(
            name="Receipt group",
            group_code="RECEIPT123",
            admin=self.user,
        )
        self.user.group = self.group
        self.user.save(update_fields=["group"])
        self.member.group = self.group
        self.member.save(update_fields=["group"])
        self.receipt = Receipt.objects.create(
            uploader=self.user,
            group=self.group,
            image="receipt.png",
            store_name="Market",
            purchase_date=date(2026, 11, 1),
            currency="PLN",
            subtotal=Decimal("8.00"),
            total=Decimal("7.00"),
            status=Receipt.Status.DRAFT,
        )
        self.item = ReceiptItem.objects.create(
            receipt=self.receipt,
            name="Apples",
            quantity=Decimal("2"),
            unit_price=Decimal("4.00"),
            line_total=Decimal("8.00"),
            discount=Decimal("1.00"),
        )
        self.client.force_login(self.user)

    def make_payload(self):
        return {
            "store_name": "Corrected Market",
            "purchase_date": "2026-11-02",
            "currency": "PLN",
            "subtotal": "15.00",
            "discount": "2.00",
            "bonus_discount": "1.00",
            "items": [
                {
                    "id": self.item.id,
                    "name": "Green apples",
                    "quantity": "2.000",
                    "unit_price": "5.00",
                    "line_total": "10.00",
                    "discount": "1.00",
                    "user_ids": [self.user.id, self.member.id],
                },
                {
                    "id": None,
                    "name": "Bread",
                    "quantity": "1.000",
                    "unit_price": "5.00",
                    "line_total": "5.00",
                    "discount": "0.00",
                    "user_ids": [self.member.id],
                },
            ],
        }

    @patch("reciptor.receipt_views.GenericReceiptParser")
    def test_upload_persists_items_and_returns_receipt_id(self, parser_class):
        parser_class.return_value.parse_receipt.return_value = SimpleNamespace(
            products=[
                {
                    "product": "Pear",
                    "cost": 4.50,
                    "discount": 0.50,
                    "unit_price": 4.50,
                    "quantity": 1,
                },
            ],
            total=4.00,
            raw_text="receipt text",
            store="Market",
            discount=0.50,
            bonus_discount=0.25,
            date=date(2026, 11, 3),
            currency="PLN",
        )
        with tempfile.TemporaryDirectory() as media_root:
            with override_settings(MEDIA_ROOT=media_root):
                response = self.client.post(
                    reverse("parse-receipt"),
                    {
                        "receipt": SimpleUploadedFile(
                            "receipt.png",
                            b"receipt image",
                            content_type="image/png",
                        ),
                    },
                )

        self.assertEqual(response.status_code, 200)
        receipt_id = response.json()["receipt_id"]
        saved_receipt = Receipt.objects.get(pk=receipt_id)
        self.assertEqual(saved_receipt.items.count(), 1)
        self.assertEqual(saved_receipt.items.get().name, "Pear")
        self.assertEqual(response.json()["products"][0]["product"], "Pear")

    def test_receipt_copy_updates_details_items_shares_and_recalculated_total(self):
        response = self.client.post(
            reverse("update-user-receipt-detail", args=[self.receipt.id]),
            data=json.dumps(self.make_payload()),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 200)
        self.receipt.refresh_from_db()
        self.assertEqual(self.receipt.store_name, "Corrected Market")
        self.assertEqual(self.receipt.purchase_date, date(2026, 11, 2))
        self.assertEqual(self.receipt.subtotal, Decimal("15.00"))
        self.assertEqual(self.receipt.total, Decimal("11.00"))
        self.assertEqual(self.receipt.bonus_discount, Decimal("1.00"))
        self.assertEqual(self.receipt.items.count(), 2)

        updated_item = self.receipt.items.get(name="Green apples")
        shares = {
            share.user_id: share
            for share in ReceiptItemShare.objects.filter(item=updated_item)
        }
        self.assertEqual(set(shares), {self.user.id, self.member.id})
        self.assertEqual(shares[self.user.id].amount, Decimal("4.50"))
        self.assertEqual(shares[self.member.id].quantity, Decimal("1.000"))

        details = self.client.get(
            reverse("get-user-receipt-detail", args=[self.receipt.id]),
        ).json()["receipt"]
        self.assertEqual(details["total_amount"], "11.00")
        self.assertEqual(details["purchase_date"], "2026-11-02")
        self.assertEqual(
            {user["id"] for user in details["group_users"]},
            {self.user.id, self.member.id},
        )
        self.assertEqual(
            {user["id"] for user in details["items"][0]["users"]},
            {self.user.id, self.member.id},
        )

    def test_receipt_copy_rejects_users_outside_group_without_partial_updates(self):
        outsider = get_user_model().objects.create_user(
            email="outsider@example.com",
            password="test-password",
            name="Outsider",
        )
        payload = self.make_payload()
        payload["items"][0]["user_ids"] = [outsider.id]

        response = self.client.post(
            reverse("update-user-receipt-detail", args=[self.receipt.id]),
            data=json.dumps(payload),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 400)
        self.receipt.refresh_from_db()
        self.item.refresh_from_db()
        self.assertEqual(self.receipt.store_name, "Market")
        self.assertEqual(self.item.name, "Apples")
