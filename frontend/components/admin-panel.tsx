"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  getFeeSetting,
  listAdminAccounts,
  listAdminTransactions,
  updateFeeSetting,
  type FeeMode,
  type FeeSetting,
} from "@/lib/api"
import { formatBalance, toPaise } from "@/lib/money"

type View = "accounts" | "transactions" | "fees"
const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
})

function QueryError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        {error.message}
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  )
}

function Pagination({
  data,
  setPage,
}: {
  data: {
    page: number
    totalPages: number
    hasNextPage: boolean
    hasPreviousPage: boolean
  }
  setPage: (page: number) => void
}) {
  if (!data.hasNextPage && !data.hasPreviousPage) return null
  return (
    <div className="flex items-center justify-end gap-3 pt-4 text-sm">
      <Button
        variant="outline"
        disabled={!data.hasPreviousPage}
        onClick={() => setPage(data.page - 1)}
      >
        Previous
      </Button>
      <span>
        Page {data.page} of {Math.max(data.totalPages, 1)}
      </span>
      <Button
        variant="outline"
        disabled={!data.hasNextPage}
        onClick={() => setPage(data.page + 1)}
      >
        Next
      </Button>
    </div>
  )
}

function Table({
  columns,
  children,
}: {
  columns: string[]
  children: ReactNode
}) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-muted/50">
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col" className="px-4 py-3 font-medium">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">{children}</tbody>
      </table>
    </div>
  )
}

function Accounts({ onHistory }: { onHistory: (id: string) => void }) {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ["wallet-admin", "accounts", page, search],
    queryFn: () => listAdminAccounts(page, search),
  })

  return (
    <div className="space-y-4">
      <form
        className="flex max-w-md gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          setPage(1)
          setSearch(
            String(new FormData(event.currentTarget).get("search")).trim()
          )
        }}
      >
        <Input
          name="search"
          aria-label="Search accounts"
          placeholder="Account ID, name, or email"
          maxLength={255}
        />
        <Button variant="outline" type="submit">
          Search
        </Button>
      </form>
      {query.isPending && <p role="status">Loading accounts…</p>}
      {query.isError && (
        <QueryError error={query.error} retry={() => void query.refetch()} />
      )}
      {query.data && (
        <>
          {query.data.items.length ? (
            <Table
              columns={["Account ID", "Owner", "Status", "Balance", "Activity"]}
            >
              {query.data.items.map(({ id, balancePaise, owner }) => (
                <tr key={id}>
                  <td className="px-4 py-3 font-mono text-xs">{id}</td>
                  <td className="px-4 py-3">
                    {owner.name}
                    <p className="text-xs text-muted-foreground">
                      @{owner.username} · {owner.email}
                    </p>
                  </td>
                  <td className="px-4 py-3 capitalize">
                    {owner.status.toLowerCase()}
                  </td>
                  <td className="px-4 py-3 font-medium whitespace-nowrap">
                    {formatBalance(balancePaise)}
                  </td>
                  <td className="px-4 py-3">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onHistory(id)}
                    >
                      View activity
                    </Button>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">
              No matching accounts.
            </p>
          )}
          <Pagination data={query.data.pagination} setPage={setPage} />
        </>
      )}
    </div>
  )
}

function Transactions({
  accountId,
  clearAccount,
}: {
  accountId?: string
  clearAccount: () => void
}) {
  const [page, setPage] = useState(1)
  const query = useQuery({
    queryKey: ["wallet-admin", "transactions", page, accountId],
    queryFn: () => listAdminTransactions(page, accountId),
  })

  if (query.isPending) return <p role="status">Loading transactions…</p>
  if (query.isError)
    return <QueryError error={query.error} retry={() => void query.refetch()} />

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Total fees collected{" "}
        <strong className="ml-2 text-foreground">
          {formatBalance(query.data.totalFeesPaise)}
        </strong>
      </p>
      {accountId && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs break-all">{accountId}</span>
          <Button variant="outline" size="sm" onClick={clearAccount}>
            Show all
          </Button>
        </div>
      )}
      {query.data.items.length ? (
        <Table
          columns={["Time", "Transaction", "Amount", "Fee", "Sender debit"]}
        >
          {query.data.items.map((entry) => (
            <tr key={entry.id}>
              <td className="px-4 py-3 whitespace-nowrap">
                {dateFormat.format(new Date(entry.createdAt))}
              </td>
              <td className="px-4 py-3">
                <details>
                  <summary className="cursor-pointer capitalize">
                    {entry.kind.toLowerCase()}
                  </summary>
                  <dl className="mt-2 grid gap-1 font-mono text-xs text-muted-foreground">
                    <div>
                      <dt className="inline">ID </dt>
                      <dd className="inline">{entry.id}</dd>
                    </div>
                    <div>
                      <dt className="inline">Actor </dt>
                      <dd className="inline">{entry.actorId}</dd>
                    </div>
                    {entry.fromAccountId && (
                      <div>
                        <dt className="inline">From </dt>
                        <dd className="inline">{entry.fromAccountId}</dd>
                      </div>
                    )}
                    <div>
                      <dt className="inline">To </dt>
                      <dd className="inline">{entry.toAccountId}</dd>
                    </div>
                  </dl>
                </details>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                {formatBalance(entry.amountPaise)}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                {formatBalance(entry.feePaise)}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                {entry.kind === "TRANSFER"
                  ? formatBalance(entry.totalPaise)
                  : "—"}
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <p className="text-sm text-muted-foreground">
          No transactions recorded.
        </p>
      )}
      <Pagination data={query.data.pagination} setPage={setPage} />
    </div>
  )
}

function FeeForm({ setting }: { setting: FeeSetting }) {
  const [mode, setMode] = useState(setting.mode)
  const [error, setError] = useState("")
  const client = useQueryClient()
  const mutation = useMutation({
    mutationFn: updateFeeSetting,
    onSuccess: async (data) => {
      client.setQueryData(["wallet-admin", "fee"], data)
      await client.invalidateQueries({ queryKey: ["transfer-quote"] })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError("")
    const input = new FormData(event.currentTarget).get("value")
    let value = 0
    try {
      if (mode !== "NONE") value = toPaise(String(input))
      if (mode === "PERCENTAGE" && value > 10_000) throw new Error()
    } catch {
      setError(
        mode === "PERCENTAGE"
          ? "Enter a percentage above 0 and at most 100, with up to two decimals."
          : "Enter a positive fee in rupees with up to two decimals."
      )
      return
    }
    mutation.mutate({ mode, value })
  }

  const current =
    setting.mode === "NONE"
      ? "No fee"
      : setting.mode === "FIXED"
        ? formatBalance(setting.value)
        : `${Number(setting.value) / 100}%`

  return (
    <Card className="max-w-lg">
      <CardContent>
        <h2 className="font-serif text-2xl">Transfer fee</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Current fee <strong className="text-foreground">{current}</strong>
        </p>
        <form className="mt-5" onSubmit={submit}>
          <fieldset disabled={mutation.isPending} className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="fee-mode">Fee type</Label>
              <select
                id="fee-mode"
                value={mode}
                onChange={(event) => setMode(event.target.value as FeeMode)}
                className="h-9 rounded-lg border border-input bg-background px-2.5 text-sm"
              >
                <option value="NONE">No fee</option>
                <option value="FIXED">Fixed amount</option>
                <option value="PERCENTAGE">Percentage</option>
              </select>
            </div>
            {mode !== "NONE" && (
              <div className="grid gap-2">
                <Label htmlFor="fee-value">
                  {mode === "FIXED" ? "Fee (₹)" : "Fee (%)"}
                </Label>
                <Input
                  key={mode}
                  id="fee-value"
                  name="value"
                  inputMode="decimal"
                  defaultValue={
                    mode === setting.mode
                      ? formatBalance(setting.value).replace(/[₹,]/g, "")
                      : ""
                  }
                  required
                />
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              Applies to future transfers. The sender pays the fee in addition
              to the recipient amount.
            </p>
            {(error || mutation.error) && (
              <Alert variant="destructive">
                <AlertDescription>
                  {error || mutation.error?.message}
                </AlertDescription>
              </Alert>
            )}
            <Button type="submit">
              {mutation.isPending ? "Saving…" : "Save fee"}
            </Button>
            {mutation.isSuccess && (
              <p role="status" className="text-sm text-primary">
                Transfer fee saved.
              </p>
            )}
          </fieldset>
        </form>
      </CardContent>
    </Card>
  )
}

function Fees() {
  const query = useQuery({
    queryKey: ["wallet-admin", "fee"],
    queryFn: getFeeSetting,
  })
  if (query.isPending) return <p role="status">Loading fee settings…</p>
  if (query.isError)
    return <QueryError error={query.error} retry={() => void query.refetch()} />
  return <FeeForm setting={query.data} />
}

export function AdminPanel() {
  const [view, setView] = useState<View>("accounts")
  const [accountId, setAccountId] = useState<string>()

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">
        Wallet admin
      </h1>
      <nav aria-label="Wallet admin" className="flex flex-wrap gap-2">
        {(["accounts", "transactions", "fees"] as const).map((name) => (
          <Button
            key={name}
            variant={view === name ? "default" : "outline"}
            aria-pressed={view === name}
            className="capitalize"
            onClick={() => {
              setAccountId(undefined)
              setView(name)
            }}
          >
            {name}
          </Button>
        ))}
      </nav>
      {view === "accounts" && (
        <Accounts
          onHistory={(id) => {
            setAccountId(id)
            setView("transactions")
          }}
        />
      )}
      {view === "transactions" && (
        <Transactions
          key={accountId ?? "all"}
          accountId={accountId}
          clearAccount={() => setAccountId(undefined)}
        />
      )}
      {view === "fees" && <Fees />}
    </div>
  )
}
