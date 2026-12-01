export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string
  ) {
    super(message)
  }
}

export type User = {
  id: string
  name: string
  username: string
  role: "USER" | "ADMIN" | "SUPER_ADMIN"
}
export type Account = { id: string; balancePaise: string }
export type Credentials = { identifier: string; password: string }
export type Registration = {
  name: string
  username: string
  email: string
  password: string
}

type Session = { user: User; token: string }
type ApiOptions = {
  body?: object
  key?: string
  token?: string
  method?: "PATCH"
}

let accessToken: string | undefined
let refreshRequest: Promise<Session> | undefined

async function request<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers = new Headers()
  if (options.body) headers.set("Content-Type", "application/json")
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`)
  if (options.key) headers.set("Idempotency-Key", options.key)

  const response = await fetch(`/api${path}`, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  })
  const result = await response.json().catch(() => null)

  if (!response.ok || result?.success !== true) {
    throw new ApiError(
      response.status,
      result?.message ?? "Could not complete the request.",
      result?.details?.code
    )
  }

  return result.data as T
}

function rememberSession(session: Session) {
  accessToken = session.token
  return session
}

function refreshSession() {
  refreshRequest ??= request<Session>("/auth/refresh", { body: {} })
    .then(rememberSession)
    .finally(() => {
      refreshRequest = undefined
    })
  return refreshRequest
}

export async function getSession() {
  try {
    return (await refreshSession()).user
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export async function signIn(body: Credentials) {
  return rememberSession(await request<Session>("/auth/login", { body })).user
}

export async function register(body: Registration) {
  return rememberSession(await request<Session>("/auth/register", { body }))
    .user
}

export async function signOut() {
  await request("/auth/logout", { body: {} })
  accessToken = undefined
}

async function authenticatedRequest<T>(path: string, options: ApiOptions = {}) {
  const token = accessToken ?? (await refreshSession()).token

  try {
    return await request<T>(path, { ...options, token })
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error
    // Another request may already have refreshed the rejected token.
    const renewed =
      accessToken && accessToken !== token
        ? accessToken
        : (await refreshSession()).token
    return request<T>(path, { ...options, token: renewed })
  }
}

export const listAccounts = () =>
  authenticatedRequest<Account[]>("/wallet/accounts")

export const createAccount = (key: string) =>
  authenticatedRequest<Account>("/wallet/accounts", { body: {}, key })

export const deposit = (accountId: string, amountPaise: number, key: string) =>
  authenticatedRequest<Account>(`/wallet/accounts/${accountId}/deposits`, {
    body: { amountPaise },
    key,
  })

export const transfer = (
  fromAccountId: string,
  toAccountId: string,
  amountPaise: number,
  key: string,
  expectedFeePaise: string
) =>
  authenticatedRequest("/wallet/transfers", {
    body: { fromAccountId, toAccountId, amountPaise, expectedFeePaise },
    key,
  })

export function retryWalletWrite(failures: number, error: Error) {
  return (
    failures < 1 &&
    (error instanceof TypeError ||
      (error instanceof ApiError && error.status >= 500))
  )
}

export type TransferQuote = {
  amountPaise: string
  feePaise: string
  totalPaise: string
}

export const getTransferQuote = (amountPaise: number) =>
  authenticatedRequest<TransferQuote>(
    `/wallet/transfers/quote?amountPaise=${amountPaise}`
  )

export type FeeMode = "NONE" | "FIXED" | "PERCENTAGE"
export type FeeSetting = { mode: FeeMode; value: string }
type Pagination = {
  page: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}
export type AdminWalletAccount = Account & {
  owner: Pick<User, "id" | "name" | "username"> & {
    email: string
    status: string
  }
}
export type AdminWalletTransaction = TransferQuote & {
  id: string
  kind: "TRANSFER" | "DEPOSIT"
  actorId: string
  fromAccountId: string | null
  toAccountId: string
  createdAt: string
}

export const listAdminAccounts = (page: number, search: string) =>
  authenticatedRequest<{ items: AdminWalletAccount[]; pagination: Pagination }>(
    `/admin/wallet/accounts?${new URLSearchParams({ page: String(page), search })}`
  )

export const listAdminTransactions = (page: number, accountId?: string) => {
  const query = new URLSearchParams({ page: String(page) })
  if (accountId) query.set("accountId", accountId)
  return authenticatedRequest<{
    items: AdminWalletTransaction[]
    pagination: Pagination
    totalFeesPaise: string
  }>(`/admin/wallet/transactions?${query}`)
}

export const getFeeSetting = () =>
  authenticatedRequest<FeeSetting>("/admin/wallet/fee")

export const updateFeeSetting = (body: { mode: FeeMode; value: number }) =>
  authenticatedRequest<FeeSetting>("/admin/wallet/fee", {
    method: "PATCH",
    body,
  })
