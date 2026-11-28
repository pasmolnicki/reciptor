"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ApiError,
  createGroup,
  getUserOverview,
  getUserReceiptsOverview,
  joinGroup,
  searchGroups,
} from "@/services/mock-receipt-api";
import type {
  GroupSearchResult,
  ReceiptHistoryItem,
  UserOverview,
} from "@/services/mock-receipt-api";

function formatAmount(value: string | number) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : String(value);
}

function formatCurrency(value: string | number, currency: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `${value} ${currency}`;

  if (!/^[A-Z]{3}$/.test(currency)) {
    return `${formatAmount(amount)} ${currency}`;
  }

  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(amount);
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function receiptRole(receipt: ReceiptHistoryItem) {
  if (receipt.uploaded && receipt.shared) return "Uploaded / Shared";
  return receipt.uploaded ? "Uploaded" : "Shared";
}

export default function Home() {
  const router = useRouter();
  const [overview, setOverview] = useState<UserOverview | null>(null);
  const [receipts, setReceipts] = useState<ReceiptHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [searchTerm, setSearchTerm] = useState("");
  const [groups, setGroups] = useState<GroupSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [groupActionError, setGroupActionError] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [userOverview, receiptOverview] = await Promise.all([
          getUserOverview(),
          getUserReceiptsOverview(),
        ]);
        if (cancelled) return;
        setOverview(userOverview);
        setReceipts(receiptOverview.receipts);
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          router.replace("/login");
          return;
        }
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "We couldn't load your overview. Please try again.",
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [router, refreshKey]);

  useEffect(() => {
    const query = searchTerm.trim();
    if (!overview || overview.group || !query) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const result = await searchGroups(query);
        if (!cancelled) setGroups(result.groups);
      } catch (error) {
        if (cancelled) return;
        setSearchError(
          error instanceof ApiError
            ? error.message
            : "We couldn't search groups. Please try again.",
        );
      } finally {
        if (!cancelled) setIsSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [overview, searchTerm]);

  async function handleJoin(identifier: string) {
    setGroupActionError(null);
    setIsJoining(true);
    try {
      await joinGroup(identifier);
      setRefreshKey((key) => key + 1);
      setSearchTerm("");
      setGroups([]);
    } catch (error) {
      setGroupActionError(
        error instanceof ApiError
          ? error.message
          : "We couldn't join that group. Please try again.",
      );
    } finally {
      setIsJoining(false);
    }
  }

  async function handleCreateGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setGroupActionError(null);
    setIsCreating(true);
    try {
      await createGroup(groupName.trim());
      setGroupName("");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      setGroupActionError(
        error instanceof ApiError
          ? error.message
          : "We couldn't create your group. Please try again.",
      );
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <main className="min-h-full flex-1 bg-zinc-50 px-4 py-8 font-sans dark:bg-black sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-4xl">
        <header className="mb-8 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
              Reciptor
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
              Your overview
            </h1>
            {overview && (
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                Hello, {overview.user.name}
              </p>
            )}
          </div>
          {overview?.group && (
            <Link
              href="/upload-receipt"
              className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              Upload receipt
            </Link>
          )}
        </header>

        {loadError && (
          <div
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            role="alert"
          >
            {loadError}{" "}
            <button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="font-medium underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        )}

        {isLoading && !overview ? (
          <section className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            Loading your overview...
          </section>
        ) : overview?.group ? (
          <div className="space-y-5">
            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    Your group
                  </p>
                  <h2 className="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-50">
                    {overview.group.name}
                  </h2>
                </div>
                <div className="rounded-lg bg-zinc-100 px-3 py-2 text-right dark:bg-zinc-900">
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Group code
                  </p>
                  <p className="font-mono text-sm font-medium tracking-wide text-zinc-900 dark:text-zinc-100">
                    {overview.group.code}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
                {overview.group.members.length + 1} group{" "}
                {overview.group.members.length === 0 ? "member" : "members"}
              </p>
            </section>

            <section
              aria-label="Balance summary"
              className="grid gap-4 sm:grid-cols-2"
            >
              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Your total balance
                </p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {formatAmount(overview.balance.amount)}
                </p>
              </article>

              <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Owes to group members
                </p>
                <ul className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {overview.group.members.map((member) => {
                    const debt = overview.owes_to.find(
                      (entry) => entry.user_id === member.id,
                    );
                    return (
                      <li
                        key={member.id}
                        className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                          {member.name}
                        </span>
                        <span className="text-right text-sm text-zinc-600 dark:text-zinc-400">
                          {debt?.totals.length
                            ? debt.totals
                                .map((total) =>
                                  formatCurrency(total.amount, total.currency),
                                )
                                .join(" / ")
                            : "No recorded balance"}
                        </span>
                      </li>
                    );
                  })}
                  {overview.group.members.length === 0 && (
                    <li className="text-sm text-zinc-500 dark:text-zinc-400">
                      Invite a group member to start sharing receipts.
                    </li>
                  )}
                </ul>
              </article>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                    Recent receipts
                  </h2>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Your uploads and receipts you share
                  </p>
                </div>
              </div>

              {receipts.length === 0 ? (
                <p className="rounded-xl bg-zinc-50 p-4 text-sm text-zinc-500 dark:bg-zinc-900/70 dark:text-zinc-400">
                  No receipts to show yet. Upload one to get started.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {receipts.map((receipt) => (
                    <li
                      key={receipt.id}
                      className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                          {receipt.store_name}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                          {formatDate(receipt.created_at)} / {receiptRole(receipt)} /{" "}
                          {receipt.status}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-4 sm:justify-end">
                        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                          {receipt.total === null
                            ? "Total pending"
                            : formatCurrency(receipt.total, receipt.currency)}
                        </span>
                        <Link
                          href={`/receipts/${receipt.id}`}
                          className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                        >
                          Details
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : overview ? (
          <section className="grid gap-5 md:grid-cols-2">
            <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                Find a group
              </h2>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Search by group name, code, or numeric ID.
              </p>
              <label htmlFor="group-search" className="sr-only">
                Search groups by name or code
              </label>
              <input
                id="group-search"
                type="search"
                value={searchTerm}
                onChange={(event) => {
                  const query = event.target.value;
                  setSearchTerm(query);
                  setGroups([]);
                  setSearchError(null);
                  setIsSearching(Boolean(query.trim()));
                }}
                placeholder="Enter a group name or code"
                className="mt-4 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-500 dark:focus:ring-zinc-800"
              />
              {searchError && (
                <p className="mt-3 text-sm text-red-600 dark:text-red-400" role="alert">
                  {searchError}
                </p>
              )}
              {isSearching && (
                <p className="mt-3 text-sm text-zinc-500 dark:text-zinc-400">
                  Searching groups...
                </p>
              )}
              {searchTerm.trim() && !isSearching && !searchError && (
                <ul className="mt-3 divide-y divide-zinc-100 dark:divide-zinc-800">
                  {groups.map((group) => (
                    <li
                      key={group.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                          {group.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          Code {group.code} / {group.member_count}{" "}
                          {group.member_count === 1 ? "member" : "members"}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isJoining}
                        onClick={() => void handleJoin(group.code)}
                        className="shrink-0 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
                      >
                        Join
                      </button>
                    </li>
                  ))}
                  {groups.length === 0 && (
                    <li className="py-3 text-sm text-zinc-500 dark:text-zinc-400">
                      No matching groups found.
                    </li>
                  )}
                </ul>
              )}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (searchTerm.trim()) void handleJoin(searchTerm.trim());
                }}
                className="mt-4"
              >
                <button
                  type="submit"
                  disabled={!searchTerm.trim() || isJoining}
                  className="w-full rounded-lg border border-zinc-300 px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  {isJoining ? "Joining..." : "Join by name or code"}
                </button>
              </form>
            </article>

            <article className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-6">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                Create a group
              </h2>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Start a group and invite others with its unique code.
              </p>
              <form onSubmit={handleCreateGroup} className="mt-4 space-y-3">
                <label htmlFor="group-name" className="sr-only">
                  Group name
                </label>
                <input
                  id="group-name"
                  type="text"
                  required
                  maxLength={100}
                  value={groupName}
                  onChange={(event) => setGroupName(event.target.value)}
                  placeholder="Give your group a name"
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none transition focus:border-zinc-500 focus:ring-2 focus:ring-zinc-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-zinc-500 dark:focus:ring-zinc-800"
                />
                <button
                  type="submit"
                  disabled={isCreating || !groupName.trim()}
                  className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  {isCreating ? "Creating group..." : "Create group"}
                </button>
              </form>
            </article>

            {groupActionError && (
              <p
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 md:col-span-2"
                role="alert"
              >
                {groupActionError}
              </p>
            )}
          </section>
        ) : null}
      </div>
    </main>
  );
}
