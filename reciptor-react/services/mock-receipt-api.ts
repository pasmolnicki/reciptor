export type ReceiptItem = {
  name: string;
  price: number;
};

export type ParsedReceipt = {
  fileName: string;
  items: ReceiptItem[];
  total: number;
};

export type GroupSummary = {
  id: number;
  name: string;
  code: string;
};

export type UserOverview = {
  user: {
    id: number;
    name: string;
  };
  group: (GroupSummary & {
    members: Array<{ id: number; name: string; amount: number }>;
  }) | null;
  balance: {
    amount: number;
    currency: string;
  };
};

export type ReceiptHistoryItem = {
  id: number;
  created_at: string;
  store_name: string;
  total: string | number | null;
  currency: string;
  status: string;
  uploaded: boolean;
  shared: boolean;
};

export type ReceiptDraftItem = {
  id: number | null;
  name: string;
  line_total: string;
  quantity: string;
  unit_price: string | null;
  discount: string;
  user_ids: number[];
};

export type ReceiptDraft = {
  id: number;
  store_name: string;
  purchase_date: string | null;
  total_amount: string;
  subtotal: string;
  discount: string;
  payer: number | null;
  my_id: number;
  bonus_discount: string;
  currency: string;
  group_users: Array<{ id: number; name: string }>;
  items: ReceiptDraftItem[];
};

export type GroupSearchResult = GroupSummary & {
  member_count: number;
};

type DjangoReceiptProduct = {
  product: string;
  cost: number;
};

type DjangoReceiptResponse = {
  receipt_id: number;
  products: DjangoReceiptProduct[];
  total: number | null;
};

type DjangoReceiptDetails = Omit<ReceiptDraft, "items"> & {
  items: Array<Omit<ReceiptDraftItem, "user_ids"> & {
    users: Array<{ id: number; name: string }>;
  }>;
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
): ParsedReceipt & { receiptId: number } {
  const items = response.products.map((product) => ({
    name: product.product,
    price: product.cost,
  }));

  return {
    fileName,
    receiptId: response.receipt_id,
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

export class ApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function readApiResponse<T>(response: Response): Promise<T> {
  let data: { error?: unknown } & T;
  try {
    data = (await response.json()) as { error?: unknown } & T;
  } catch {
    throw new ApiError("The service returned an invalid response.", response.status);
  }

  if (!response.ok) {
    throw new ApiError(
      typeof data.error === "string"
        ? data.error
        : "The request failed. Please try again.",
      response.status,
    );
  }

  return data;
}

async function getApiData<T>(endpoint: string): Promise<T> {
  const response = await fetch(endpoint, { credentials: "same-origin" });
  return readApiResponse<T>(response);
}

async function postApiForm<T>(
  endpoint: string,
  values: Record<string, string>,
): Promise<T> {
  let csrfToken = getCsrfToken();
  if (!csrfToken) {
    const csrfResponse = await fetch("/api/csrf/", {
      credentials: "same-origin",
    });
    if (!csrfResponse.ok) {
      throw new ApiError("Could not initialize this request.");
    }
    csrfToken = getCsrfToken();
  }

  if (!csrfToken) {
    throw new ApiError("Could not initialize this request.");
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
  return readApiResponse<T>(response);
}

async function postApiJson<T>(endpoint: string, value: unknown): Promise<T> {
  let csrfToken = getCsrfToken();
  if (!csrfToken) {
    const csrfResponse = await fetch("/api/csrf/", {
      credentials: "same-origin",
    });
    if (!csrfResponse.ok) {
      throw new ApiError("Could not initialize this request.");
    }
    csrfToken = getCsrfToken();
  }

  if (!csrfToken) {
    throw new ApiError("Could not initialize this request.");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    body: JSON.stringify(value),
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      "X-CSRFToken": csrfToken,
    },
  });
  return readApiResponse<T>(response);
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

export async function getUserOverview(): Promise<UserOverview> {
  return getApiData<UserOverview>("/api/overview/");
}

export async function getUserReceiptsOverview(): Promise<{
  receipts: ReceiptHistoryItem[];
}> {
  return getApiData("/api/receipts/overview/");
}

export async function getReceiptDetails(receiptId: number): Promise<ReceiptDraft> {
  const response = await getApiData<{ receipt: DjangoReceiptDetails }>(
    `/api/receipts/${receiptId}/`,
  );
  return {
    ...response.receipt,
    items: response.receipt.items.map(({ users, ...item }) => ({
      ...item,
      user_ids: users.map((user) => user.id),
    })),
  };
}

export async function saveReceiptDetails(
  receiptId: number,
  receipt: ReceiptDraft,
): Promise<void> {
  await postApiJson(`/api/receipts/${receiptId}/update/`, receipt);
}

export async function searchGroups(
  search: string,
): Promise<{ groups: GroupSearchResult[] }> {
  return getApiData(`/api/groups/?search=${encodeURIComponent(search)}`);
}

export async function createGroup(name: string): Promise<GroupSummary> {
  return postApiForm("/api/groups/create/", { name });
}

export async function joinGroup(identifier: string): Promise<GroupSummary> {
  return postApiForm("/api/groups/join/", { identifier });
}

/**
 * Sends a receipt to Django's multipart upload endpoint.
 *
 * Django stores the parsed receipt and returns its ID for the edit page.
 */
export async function parseReceipt(
  file: File,
  {
    endpoint = "/api/receipts/parse/",
    csrfEndpoint = "/api/csrf/",
    fetcher = fetch,
  }: ReceiptApiOptions = {},
): Promise<ParsedReceipt & { receiptId: number }> {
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
  if (!Number.isInteger(data.receipt_id)) {
    throw new ReceiptApiError("The receipt service returned an invalid response.");
  }

  return normalizeResponse(file.name, data);
}
