"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  Input,
  List,
  ListItem,
  PageLayout,
} from "@/components";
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
import {
  formatAmount,
  formatCurrency,
  formatDate,
} from "@/shared-components/formatting";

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
    <PageLayout className="min-h-full px-4 py-8 sm:px-6 sm:py-12">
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
            <ButtonLink
              href="/upload-receipt"
              variant="primary"
              className="shrink-0"
            >
              Upload receipt
            </ButtonLink>
          )}
        </header>

        {loadError && (
          <Alert variant="error" className="mb-6">
            {loadError}{" "}
            <Button
              variant="subtle"
              size="sm"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="p-0 underline underline-offset-2"
            >
              Try again
            </Button>
          </Alert>
        )}

        {isLoading && !overview ? (
          <Card padding="lg" className="text-sm text-zinc-500 dark:text-zinc-400">
            Loading your overview...
          </Card>
        ) : overview?.group ? (
          <div className="space-y-5">
            <Card>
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
            </Card>

            <section aria-label="Balance summary" className="grid gap-4 sm:grid-cols-2">
              <Card as="article">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Your total balance
                </p>
                <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {formatCurrency(overview.balance.amount, overview.balance.currency)}
                </p>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  {
                    overview.group.members.find((member) => member.amount < 0)
                      ? "You owe money to other group members."
                      : overview.group.members.find((member) => member.amount > 0)
                      ? "Other group members owe you money."
                      : "No one owes you or you owe anyone."
                  }
                </p>
              </Card>

              <Card as="article">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Group members
                </p>
                <List className="mt-3">
                  {overview.group.members.map((member) => {
                    return (
                      <ListItem
                        key={member.id}
                        spacing="none"
                        className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                      >
                        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                          {member.name}
                        </span>
                        <span className={["text-right text-sm",
                          member.amount == 0 ? "text-zinc-500 dark:text-zinc-400"
                          : (member.amount < 0) ? "text-red-600 dark:text-red-400"
                          : "text-green-600 dark:text-green-400"
                        ].join(" ")}>
                          {member.amount
                            ? formatCurrency(member.amount, overview.balance.currency)
                            : "No recorded balance"}
                        </span>
                      </ListItem>
                    );
                  })}
                  {overview.group.members.length === 0 && (
                    <ListItem spacing="none" className="text-sm text-zinc-500 dark:text-zinc-400">
                      Invite a group member to start sharing receipts.
                    </ListItem>
                  )}
                </List>
              </Card>
            </section>

            <Card>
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
                <List>
                  {receipts.map((receipt) => (
                    <ListItem
                      key={receipt.id}
                      spacing="none"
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
                        <ButtonLink
                          href={`/edit-receipt/${receipt.id}`}
                          size="sm"
                          className="px-3 py-2 text-sm"
                        >
                          Details
                        </ButtonLink>
                      </div>
                    </ListItem>
                  ))}
                </List>
              )}
            </Card>
          </div>
        ) : overview ? (
          <section className="grid gap-5 md:grid-cols-2">
            <Card as="article">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                Find a group
              </h2>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Search by group name, code, or numeric ID.
              </p>
              <label htmlFor="group-search" className="sr-only">
                Search groups by name or code
              </label>
              <Input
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
                className="mt-4"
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
                <List className="mt-3">
                  {groups.map((group) => (
                    <ListItem
                      key={group.id}
                      className="flex items-center justify-between gap-3"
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
                      <Button
                        size="sm"
                        disabled={isJoining}
                        onClick={() => void handleJoin(group.code)}
                        className="shrink-0 px-3 py-2"
                      >
                        Join
                      </Button>
                    </ListItem>
                  ))}
                  {groups.length === 0 && (
                    <ListItem className="text-sm text-zinc-500 dark:text-zinc-400">
                      No matching groups found.
                    </ListItem>
                  )}
                </List>
              )}
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (searchTerm.trim()) void handleJoin(searchTerm.trim());
                }}
                className="mt-4"
              >
                <Button
                  type="submit"
                  variant="secondary"
                  fullWidth
                  disabled={!searchTerm.trim() || isJoining}
                >
                  {isJoining ? "Joining..." : "Join by name or code"}
                </Button>
              </form>
            </Card>

            <Card as="article">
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
                <Input
                  id="group-name"
                  type="text"
                  required
                  maxLength={100}
                  value={groupName}
                  onChange={(event) => setGroupName(event.target.value)}
                  placeholder="Give your group a name"
                />
                <Button
                  type="submit"
                  fullWidth
                  disabled={isCreating || !groupName.trim()}
                >
                  {isCreating ? "Creating group..." : "Create group"}
                </Button>
              </form>
            </Card>

            {groupActionError && (
              <Alert variant="error" className="md:col-span-2">
                {groupActionError}
              </Alert>
            )}
          </section>
        ) : null}
    </PageLayout>
  );
}
