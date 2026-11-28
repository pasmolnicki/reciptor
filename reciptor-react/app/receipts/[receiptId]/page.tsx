"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

export default function ReceiptDetailsPlaceholder() {
  const { receiptId } = useParams<{ receiptId: string }>();

  return (
    <main className="flex flex-1 items-center justify-center bg-zinc-50 px-6 py-12 font-sans dark:bg-black">
      <section className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950 sm:p-8">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-zinc-500 dark:text-zinc-400">
          Reciptor
        </p>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Receipt details
        </h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Detailed receipt information will be available here soon.
        </p>
        <p className="mt-4 rounded-lg bg-zinc-100 px-3 py-2 font-mono text-sm text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
          Receipt #{receiptId}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Back to overview
        </Link>
      </section>
    </main>
  );
}
