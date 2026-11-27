export type ReceiptItem = {
  name: string;
  price: number;
};

export type ParsedReceipt = {
  fileName: string;
  items: ReceiptItem[];
  total: number;
};

type DjangoReceiptProduct = {
  product: string;
  cost: number;
};

type DjangoReceiptResponse = {
  products: DjangoReceiptProduct[];
  total: number | null;
};

export type ReceiptApiOptions = {
  endpoint?: string;
  csrfEndpoint?: string;
  fetcher?: typeof fetch;
};

export class ReceiptApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "ReceiptApiError";
  }
}

function getCookie(name: string) {
  if (typeof document === "undefined") return undefined;

  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`))
    ?.split("=")[1];
}

function getCsrfToken() {
  if (typeof document === "undefined") return undefined;

  const token = getCookie("csrftoken");
  return token ? decodeURIComponent(token) : undefined;
}

function normalizeResponse(
  fileName: string,
  response: DjangoReceiptResponse,
): ParsedReceipt {
  const items = response.products.map((product) => ({
    name: product.product,
    price: product.cost,
  }));

  return {
    fileName,
    items,
    total: response.total ?? items.reduce((sum, item) => sum + item.price, 0),
  };
}

export class AuthApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "AuthApiError";
  }
}

async function submitAuthRequest(
  endpoint: string,
  values: Record<string, string>,
) {
  let csrfToken = getCsrfToken();
  if (!csrfToken) {
    const csrfResponse = await fetch("/api/csrf/", {
      credentials: "same-origin",
    });
    if (!csrfResponse.ok) {
      throw new AuthApiError("Could not initialize authentication.");
    }
    csrfToken = getCsrfToken();
  }

  if (!csrfToken) {
    throw new AuthApiError("Could not initialize authentication.");
  }

  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.append(key, value);
  }

  const response = await fetch(endpoint, {
    method: "POST",
    body: formData,
    credentials: "same-origin",
    headers: { "X-CSRFToken": csrfToken },
  });

  let data: { detail?: unknown; error?: unknown };
  try {
    data = (await response.json()) as { detail?: unknown; error?: unknown };
  } catch {
    throw new AuthApiError("The authentication service returned an invalid response.");
  }

  if (!response.ok) {
    throw new AuthApiError(
      typeof data.error === "string"
        ? data.error
        : "The authentication request failed. Please try again.",
      response.status,
    );
  }
}

export async function login(email: string, password: string): Promise<void> {
  await submitAuthRequest("/api/auth/", { email, password });
}

export async function register(
  name: string,
  email: string,
  password: string,
): Promise<void> {
  await submitAuthRequest("/api/register/", { name, email, password });
}

export async function getUserOverview() {
  return await fetch('/api/overview/', {method: 'GET'});
}

/**
 * Sends a receipt to Django's multipart upload endpoint.
 *
 * Django should return:
 * { "products": [{ "product": "...", "cost": 1.23 }], "total": 1.23 }
 */
export async function parseReceipt(
  file: File,
  {
    endpoint = "/api/receipts/parse/",
    csrfEndpoint = "/api/csrf/",
    fetcher = fetch,
  }: ReceiptApiOptions = {},
): Promise<ParsedReceipt> {
  const formData = new FormData();
  formData.append("receipt", file, file.name);

  let csrfToken = getCsrfToken();
  if (!csrfToken) {
    const csrfResponse = await fetcher(csrfEndpoint, {
      credentials: "same-origin",
    });
    if (!csrfResponse.ok) {
      throw new ReceiptApiError("Could not initialize the receipt upload.");
    }
    csrfToken = getCsrfToken();
  }

  const response = await fetcher(endpoint, {
    method: "POST",
    body: formData,
    credentials: "same-origin",
    headers: csrfToken ? { "X-CSRFToken": csrfToken } : undefined,
  });

  if (!response.ok) {
    throw new ReceiptApiError(
      response.status === 400
        ? "The receipt could not be read. Please try a clearer image or PDF."
        : "The receipt service is unavailable. Please try again.",
      response.status,
    );
  }

  let data: DjangoReceiptResponse;
  try {
    data = (await response.json()) as DjangoReceiptResponse;
  } catch {
    throw new ReceiptApiError("The receipt service returned an invalid response.");
  }

  if (!Array.isArray(data.products)) {
    throw new ReceiptApiError("The receipt service returned an invalid response.");
  }

  return normalizeResponse(file.name, data);
}
