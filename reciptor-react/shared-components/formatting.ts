export function formatAmount(value: string | number) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : String(value);
}

export function formatCurrency(
  value: string | number,
  currency: string,
  locale?: string,
) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `${value} ${currency}`;

  if (!/^[A-Z]{3}$/.test(currency)) {
    return `${formatAmount(amount)} ${currency}`;
  }

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(amount);
}

export function formatDate(value: string, locale?: string) {
  return new Date(value).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
