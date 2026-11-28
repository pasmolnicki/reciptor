from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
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
