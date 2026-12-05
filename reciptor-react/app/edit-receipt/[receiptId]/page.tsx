"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { Alert, Button, ButtonLink, Card, Icon, Input, PageLayout } from "@/components";
import {
  ApiError,
  getReceiptDetails,
  saveReceiptDetails,
} from "@/services/mock-receipt-api";
import type { ReceiptDraft, ReceiptDraftItem } from "@/services/mock-receipt-api";
import ReceiptEditButton from "./components/ReceiptEditButton";

function amount(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function money(value: number) {
  return value.toFixed(2);
}

function itemDiscountTotal(items: ReceiptDraftItem[]) {
  return items.reduce((sum, item) => sum + amount(item.discount), 0);
}

function calculatedTotal(receipt: ReceiptDraft) {
  return Math.max(
    0,
    amount(receipt.subtotal) -
    amount(receipt.discount) -
    amount(receipt.bonus_discount) -
    itemDiscountTotal(receipt.items),
  );
}

function editableCopy(receipt: ReceiptDraft): ReceiptDraft {
  return {
    ...receipt,
    store_name: receipt.store_name ?? "",
    purchase_date: receipt.purchase_date ?? "",
    total_amount: String(receipt.total_amount ?? "0.00"),
    subtotal: String(receipt.subtotal ?? "0.00"),
    discount: String(receipt.discount ?? "0.00"),
    bonus_discount: String(receipt.bonus_discount ?? "0.00"),
    payer: receipt.payer ?? receipt.my_id,
    items: receipt.items.map((item) => ({
      ...item,
      line_total: String(item.line_total ?? "0.00"),
      quantity: String(item.quantity ?? "1"),
      unit_price: item.unit_price === null ? "" : String(item.unit_price),
      discount: String(item.discount ?? "0.00"),
    })),
  };
}

type ItemSortField = "name" | "price" | "quantity" | "discount";
type SortDirection = "asc" | "desc";

const labelClass = "block text-xs font-medium text-zinc-700 dark:text-zinc-300";

export default function EditReceiptPage() {
  const params = useParams<{ receiptId: string }>();
  const router = useRouter();
  const receiptId = Number(params.receiptId);
  const validReceiptId = Number.isInteger(receiptId) && receiptId > 0;
  const [receipt, setReceipt] = useState<ReceiptDraft | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [isEditingReceipt, setIsEditingReceipt] = useState(false);
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);
  const [sortField, setSortField] = useState<ItemSortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  useEffect(() => {
    if (!validReceiptId) return;

    let cancelled = false;
    async function loadReceipt() {
      try {
        const loaded = await getReceiptDetails(receiptId);
        if (!cancelled) setReceipt(editableCopy(loaded));
      } catch (loadError) {
        if (cancelled) return;
        if (loadError instanceof ApiError && loadError.status === 401) {
          router.replace("/login");
          return;
        }
        setError(
          loadError instanceof ApiError
            ? loadError.message
            : "We couldn't load this receipt. Please try again.",
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadReceipt();
    return () => {
      cancelled = true;
    };
  }, [receiptId, router, validReceiptId]);

  function updateReceipt<K extends keyof ReceiptDraft>(
    key: K,
    value: ReceiptDraft[K],
  ) {
    setReceipt((current) => {
      if (!current) return current;
      const updated = { ...current, [key]: value };
      if (
        key === "subtotal" ||
        key === "discount" ||
        key === "bonus_discount"
      ) {
        updated.total_amount = money(calculatedTotal(updated));
      }
      return updated;
    });
    setSaved(false);
    setHasChanges(true);
  }

  function updateItem(index: number, patch: Partial<ReceiptDraftItem>) {
    setReceipt((current) => {
      if (!current) return current;
      const items = current.items.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        const updated = { ...item, ...patch };
        if (
          ("quantity" in patch || "unit_price" in patch) &&
          updated.unit_price !== "" &&
          updated.unit_price !== null
        ) {
          const quantity = amount(updated.quantity);
          const unitPrice = amount(updated.unit_price);
          updated.line_total = money(quantity * unitPrice);
        }
        return updated;
      });
      const updated = { ...current, items };
      if ("line_total" in patch || "quantity" in patch || "unit_price" in patch) {
        updated.subtotal = money(
          items.reduce((sum, item) => sum + amount(item.line_total), 0),
        );
      }
      updated.total_amount = money(calculatedTotal(updated));
      return updated;
    });
    setSaved(false);
    setHasChanges(true);
  }

  function assignItemToAll(index: number) {
    if (!receipt) return;
    updateItem(index, {
      user_ids: receipt.group_users.map((user) => user.id),
    });
  }

  function clearItemAssignments(index: number) {
    updateItem(index, { user_ids: [] });
  }

  function toggleItemAssignment(index: number, userId: number) {
    const item = receipt?.items[index];
    if (!item) return;
    const user_ids = item.user_ids.includes(userId)
      ? item.user_ids.filter((id) => id !== userId)
      : [...item.user_ids, userId];
    updateItem(index, { user_ids });
  }

  function updateTotal(value: string) {
    setReceipt((current) => {
      if (!current) return current;
      const updated = { ...current, total_amount: value };
      if (value !== "" && Number.isFinite(Number(value))) {
        const maximum =
          amount(current.subtotal) -
          amount(current.bonus_discount) -
          itemDiscountTotal(current.items);
        updated.discount = money(Math.max(0, maximum - Number(value)));
        updated.total_amount = money(calculatedTotal(updated));
      }
      return updated;
    });
    setSaved(false);
    setHasChanges(true);
  }

  function addItem() {
    const newItemIndex = receipt?.items.length ?? 0;
    setReceipt((current) => {
      if (!current) return current;
      const items = [
        ...current.items,
        {
          id: null,
          name: "",
          line_total: "0.00",
          quantity: "1",
          unit_price: "",
          discount: "0.00",
          user_ids: [],
        },
      ];
      const updated = { ...current, items };
      updated.subtotal = money(
        items.reduce((sum, item) => sum + amount(item.line_total), 0),
      );
      updated.total_amount = money(calculatedTotal(updated));
      return updated;
    });
    setEditingItemIndex(newItemIndex);
    setSaved(false);
    setHasChanges(true);
  }

  function removeItem(index: number) {
    setReceipt((current) => {
      if (!current) return current;
      const items = current.items.filter((_, itemIndex) => itemIndex !== index);
      const updated = { ...current, items };
      updated.subtotal = money(
        items.reduce((sum, item) => sum + amount(item.line_total), 0),
      );
      updated.total_amount = money(calculatedTotal(updated));
      return updated;
    });
    setEditingItemIndex((current) => {
      if (current === index) return null;
      return current !== null && current > index ? current - 1 : current;
    });
    setSaved(false);
    setHasChanges(true);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!receipt) return;

    setError(null);
    setSaved(false);
    setIsSaving(true);
    try {
      await saveReceiptDetails(receiptId, receipt);
      const updated = await getReceiptDetails(receiptId);
      setReceipt(editableCopy(updated));
      setIsEditingReceipt(false);
      setEditingItemIndex(null);
      setSaved(true);
      setHasChanges(false);
    } catch (saveError) {
      if (saveError instanceof ApiError && saveError.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        saveError instanceof ApiError
          ? saveError.message
          : "We couldn't save this receipt. Please try again.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  const totalDiscount = receipt
    ? amount(receipt.discount) +
    amount(receipt.bonus_discount) +
    itemDiscountTotal(receipt.items)
    : 0;
  const sortedItems = receipt
    ? receipt.items
      .map((item, index) => ({ item, index }))
      .sort((left, right) => {
        const comparison =
          sortField === "name"
            ? left.item.name.localeCompare(right.item.name, undefined, {
              sensitivity: "base",
            })
            : amount(
              left.item[sortField === "price" ? "line_total" : sortField],
            ) -
            amount(
              right.item[sortField === "price" ? "line_total" : sortField],
            );
        if (comparison === 0) return left.index - right.index;
        return sortDirection === "asc" ? comparison : -comparison;
      })
    : [];
  const visibleError = error ?? (
    validReceiptId ? null : "This receipt URL is invalid."
  );

  return (
    <PageLayout
      size="receipt"
      className="min-h-full px-3 py-4 sm:px-5 sm:py-7"
    >
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
            Reciptor
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Receipt review
          </h1>
        </div>
        <ButtonLink
          href="/"
          size="sm"
        >
          Overview
        </ButtonLink>
      </header>

      {visibleError && (
        <Alert variant="error" size="sm" className="mb-3">
          {visibleError}
        </Alert>
      )}
      {saved && (
        <Alert variant="success" size="sm" className="mb-3">
          Changes saved.
        </Alert>
      )}
      {isLoading && validReceiptId ? (
        <Card shape="compact" padding="none" className="p-4 text-xs text-zinc-500">
          Loading receipt...
        </Card>
      ) : receipt ? (
        <form onSubmit={handleSave} className="space-y-3">
          <Card shape="compact" padding="sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                  {receipt.store_name || "Receipt"}
                </h2>
                <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                  {receipt.purchase_date || "Date not set"} · {receipt.currency}
                </p>
              </div>
              <ReceiptEditButton
                label="receipt details"
                expanded={isEditingReceipt}
                onClick={() => setIsEditingReceipt((current) => !current)}
              />
            </div>

            {isEditingReceipt ? (
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
                <label className={`${labelClass} col-span-2 sm:col-span-1`}>
                  Store
                  <Input
                    required
                    maxLength={150}
                    value={receipt.store_name}
                    onChange={(event) =>
                      updateReceipt("store_name", event.target.value)
                    }
                    size="sm"
                  />
                </label>
                <label className={labelClass}>
                  Purchase date
                  <Input
                    type="date"
                    value={receipt.purchase_date ?? ""}
                    onChange={(event) =>
                      updateReceipt("purchase_date", event.target.value || null)
                    }
                    size="sm"
                  />
                </label>
                <label className={labelClass}>
                  Currency
                  <Input
                    required
                    minLength={3}
                    maxLength={3}
                    value={receipt.currency}
                    onChange={(event) =>
                      updateReceipt("currency", event.target.value.toUpperCase())
                    }
                    size="sm"
                  />
                </label>
                <label className={labelClass}>
                  Subtotal
                  <Input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={receipt.subtotal}
                    onChange={(event) =>
                      updateReceipt("subtotal", event.target.value)
                    }
                    size="sm"
                  />
                </label>
                <label className={labelClass}>
                  Discount
                  <Input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={receipt.discount}
                    onChange={(event) =>
                      updateReceipt("discount", event.target.value)
                    }
                    size="sm"
                  />
                </label>
                <label className={labelClass}>
                  Bonus discount
                  <Input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={receipt.bonus_discount}
                    onChange={(event) =>
                      updateReceipt("bonus_discount", event.target.value)
                    }
                    size="sm"
                  />
                </label>
                <label className={labelClass}>
                  Total discounts
                  <Input
                    readOnly
                    value={money(totalDiscount)}
                    size="sm"
                    className="bg-zinc-100 dark:bg-zinc-800"
                  />
                </label>
                <label className={labelClass}>
                  Total
                  <Input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={receipt.total_amount}
                    onChange={(event) => updateTotal(event.target.value)}
                    size="sm"
                  />
                </label>
                <label htmlFor="item-sort" className={labelClass}>
                  Payer
                  <div>
                    <select
                    id="item-sort"
                    value={receipt.payer ?? receipt.my_id}
                    onChange={(event) => updateReceipt("payer", Number(event.target.value))}
                    className="h-8 max-w-28 rounded-md border border-zinc-300 bg-white px-2 text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    {receipt.group_users.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name}
                      </option>
                    ))}
                  </select>
                  </div>
                </label>
              </div>
            ) : (
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[10px] sm:grid-cols-4">
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">Subtotal</dt>
                  <dd className="font-medium text-zinc-800 dark:text-zinc-200">
                    {money(amount(receipt.subtotal))}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">Total discount</dt>
                  <dd className="font-medium text-zinc-800 dark:text-zinc-200">
                    {money(totalDiscount)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-zinc-500">Payer</dt>
                  <dd className="font-medium text-zinc-800 dark:text-zinc-200">
                    {receipt.group_users.find((user) => user.id === (receipt.payer ?? receipt.my_id))?.name ?? "Unknown"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="font-medium text-zinc-700 dark:text-zinc-300">Total</dt>
                  <dd className="font-semibold text-zinc-900 dark:text-zinc-50">
                    {money(amount(receipt.total_amount))} {receipt.currency}
                  </dd>
                </div>
              </dl>
            )}
          </Card>

          <Card shape="compact" padding="sm">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Items <span className="text-[10px] font-normal text-zinc-500">({receipt.items.length})</span>
              </h2>
              <div className="flex items-center gap-1">
                <label htmlFor="item-sort" className="sr-only">
                  Sort items by
                </label>
                <select
                  id="item-sort"
                  value={sortField}
                  onChange={(event) =>
                    setSortField(event.target.value as ItemSortField)
                  }
                  className="h-8 max-w-28 rounded-md border border-zinc-300 bg-white px-2 text-[10px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <option value="name">Name</option>
                  <option value="price">Price</option>
                  <option value="quantity">Quantity</option>
                  <option value="discount">Discount</option>
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  aria-label={`Sort ${sortDirection === "asc" ? "descending" : "ascending"}`}
                  title={sortDirection === "asc" ? "Descending" : "Ascending"}
                  onClick={() =>
                    setSortDirection((current) =>
                      current === "asc" ? "desc" : "asc",
                    )
                  }
                  className="h-8 min-w-8 px-2"
                >
                  <Icon name={sortDirection === "asc" ? "arrow-up" : "arrow-down"} size={14} />
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={addItem}
                  className="h-8 rounded-md px-2 text-[10px]"
                >
                  + Add item
                </Button>
              </div>
            </div>

            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {sortedItems.map(({ item, index }, displayIndex) => (
                <article key={item.id ?? `new-${index}`} className="py-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {item.name || "New item"}
                        </h3>
                        <span className="shrink-0 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {money(amount(item.line_total))} {receipt.currency}
                        </span>
                      </div>
                      {editingItemIndex !== index ? (
                        <p className="mt-0.5 truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                          Qty {item.quantity}
                          {amount(item.discount) > 0 &&
                            ` · Discount ${money(amount(item.discount))}`}
                        </p>
                      ) : null}
                    </div>
                    <ReceiptEditButton
                      label={`item ${displayIndex + 1}`}
                      expanded={editingItemIndex === index}
                      onClick={() =>
                        setEditingItemIndex((current) =>
                          current === index ? null : index,
                        )
                      }
                    />
                  </div>

                  {receipt.group_users.length > 0 ? (
                    <div
                      aria-label={`Assign ${item.name || `item ${index + 1}`} to group members`}
                      className="mt-1 flex flex-wrap items-center gap-1"
                    >
                      <button
                        type="button"
                        aria-pressed={
                          item.user_ids.length === receipt.group_users.length &&
                          receipt.group_users.every((user) =>
                            item.user_ids.includes(user.id),
                          )
                        }
                        onClick={() => assignItemToAll(index)}
                        className={`min-h-8 rounded-full px-2.5 text-[10px] font-medium ${item.user_ids.length === receipt.group_users.length &&
                            receipt.group_users.every((user) =>
                              item.user_ids.includes(user.id),
                            )
                            ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                            : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                          }`}
                      >
                        Everyone
                      </button>
                      {receipt.group_users.map((user) => {
                        const isAssigned = item.user_ids.includes(user.id);
                        return (
                          <button
                            key={user.id}
                            type="button"
                            aria-pressed={isAssigned}
                            onClick={() => toggleItemAssignment(index, user.id)}
                            className={`min-h-8 rounded-full px-2.5 text-[10px] font-medium ${isAssigned
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                                : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                              }`}
                          >
                            {user.name}
                          </button>
                        );
                      })}
                      {item.user_ids.length > 0 && (
                        <button
                          type="button"
                          onClick={() => clearItemAssignments(index)}
                          className="min-h-8 px-1.5 text-[10px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400">
                      No group members available.
                    </p>
                  )}

                  {editingItemIndex === index && (
                    <div className="mt-2 border-t border-zinc-100 pt-2 dark:border-zinc-800">
                      <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
                        <label className={`${labelClass} col-span-2 sm:col-span-4`}>
                          Item name
                          <Input
                            required
                            maxLength={255}
                            value={item.name}
                            onChange={(event) =>
                              updateItem(index, { name: event.target.value })
                            }
                            size="sm"
                          />
                        </label>
                        <label className={labelClass}>
                          Quantity
                          <Input
                            required
                            type="number"
                            min="0.001"
                            step="0.001"
                            value={item.quantity}
                            onChange={(event) =>
                              updateItem(index, { quantity: event.target.value })
                            }
                            size="sm"
                          />
                        </label>
                        <label className={labelClass}>
                          Unit price
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unit_price ?? ""}
                            onChange={(event) =>
                              updateItem(index, {
                                unit_price: event.target.value || null,
                              })
                            }
                            size="sm"
                          />
                        </label>
                        <label className={labelClass}>
                          Total cost
                          <Input
                            required
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.line_total}
                            onChange={(event) =>
                              updateItem(index, { line_total: event.target.value })
                            }
                            size="sm"
                          />
                        </label>
                        <label className={labelClass}>
                          Discount
                          <Input
                            required
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.discount}
                            onChange={(event) =>
                              updateItem(index, { discount: event.target.value })
                            }
                            size="sm"
                          />
                        </label>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        className="mt-2 text-[10px] font-medium text-red-600 hover:underline dark:text-red-400"
                      >
                        Remove item
                      </button>
                    </div>
                  )}
                </article>
              ))}
              {receipt.items.length === 0 && (
                <p className="py-3 text-xs text-zinc-500 dark:text-zinc-400">
                  No items yet. Add one to complete this receipt.
                </p>
              )}
            </div>
          </Card>

          {hasChanges && (
            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                type="submit"
                disabled={isSaving}
              >
                {isSaving ? "Saving..." : "Save changes"}
              </Button>
            </div>
          )}
        </form>
      ) : null}
    </PageLayout>
  );
}