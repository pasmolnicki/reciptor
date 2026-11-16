import type { ParsedReceipt } from "@/services/mock-receipt-api";

interface TableProps {
    receipt: ParsedReceipt;
};

function formatPrice(price: number) {
  return new Intl.NumberFormat("pl-PL", {
    style: "currency",
    currency: "PLN",
  }).format(price);
}

export default function Table({receipt} : TableProps) {
    return (
        <section
          aria-live="polite"
          className="mt-6 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 className="font-semibold text-zinc-900 dark:text-zinc-100">
                Receipt items
              </h2>
              <p className="mt-1 truncate text-sm text-zinc-500">{receipt.fileName}</p>
            </div>
            <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
              Parsed
            </span>
          </div>
          <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {receipt.items.map((item) => (
              <li
                key={`${item.name}-${item.price}`}
                className="flex justify-between gap-4 py-3 text-sm"
              >
                <span className="text-zinc-700 dark:text-zinc-300">{item.name}</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                  {formatPrice(item.price)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-zinc-200 pt-4 text-sm font-semibold dark:border-zinc-800">
            <span>Total</span>
            <span>{formatPrice(receipt.total)}</span>
          </div>
        </section>
    )
}