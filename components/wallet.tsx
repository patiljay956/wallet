"use client"

import { useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Plus,
  Wallet as WalletIcon,
} from "lucide-react"
import { AdminPanel } from "@/components/admin-panel"
import { AuthForm } from "@/components/auth-form"
import { MoneyForm } from "@/components/money-form"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  createAccount,
  getSession,
  listAccounts,
  retryWalletWrite,
  signOut,
  type User,
} from "@/lib/api"
import { balanceInWords, formatBalance, type BalanceUnit } from "@/lib/money"
import { cn } from "@/lib/utils"

const sessionKey = ["session"]

export function Wallet() {
  const queryClient = useQueryClient()
  const [showAdmin, setShowAdmin] = useState(false)
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: getSession,
    staleTime: Infinity,
  })
  const logout = useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      setShowAdmin(false)
      queryClient.removeQueries({ queryKey: ["accounts"] })
      queryClient.removeQueries({ queryKey: ["wallet-admin"] })
      queryClient.removeQueries({ queryKey: ["transfer-quote"] })
      queryClient.setQueryData(sessionKey, null)
    },
  })

  const canAdmin =
    session.data?.role === "ADMIN" || session.data?.role === "SUPER_ADMIN"

  return (
    <div className="min-h-svh bg-sidebar text-foreground">
      <header className="border-b bg-background">
        <div className="mx-auto flex min-h-16 max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <WalletIcon aria-hidden="true" className="size-4" />
            </span>
            Wallet
          </div>
          {session.data && (
            <div className="flex min-w-0 items-center gap-3">
              <span className="truncate text-sm text-muted-foreground">
                {session.data.name}
              </span>
              {canAdmin && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAdmin(!showAdmin)}
                >
                  {showAdmin ? "Wallet" : "Admin"}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => logout.mutate()}
                disabled={logout.isPending}
              >
                Sign out
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-16">
        {logout.isError && session.data && (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{logout.error.message}</AlertDescription>
          </Alert>
        )}
        {session.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">
            Loading wallet…
          </p>
        ) : session.isError ? (
          <Alert>
            <AlertDescription className="flex items-center justify-between gap-4">
              {session.error.message}
              <Button variant="outline" onClick={() => void session.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : session.data ? (
          canAdmin && showAdmin ? (
            <AdminPanel />
          ) : (
            <Accounts key={session.data.id} user={session.data} />
          )
        ) : (
          <div className="grid items-start gap-8 md:grid-cols-[1fr_380px] md:gap-20 md:pt-12">
            <div className="md:pt-10">
              <p className="font-serif text-5xl leading-[1.08] tracking-tight sm:text-6xl">
                Your wallet.
              </p>
              <p className="mt-4 max-w-72 text-sm leading-relaxed text-muted-foreground sm:text-base">
                Create accounts, add funds, and transfer money in rupees.
              </p>
            </div>
            <AuthForm
              onSuccess={(user) => queryClient.setQueryData(sessionKey, user)}
            />
          </div>
        )}
      </main>
    </div>
  )
}

function Accounts({ user }: { user: User }) {
  const queryClient = useQueryClient()
  const queryKey = ["accounts", user.id]
  const accounts = useQuery({ queryKey, queryFn: listAccounts })
  const [selectedId, setSelectedId] = useState<string>()
  const [balanceUnit, setBalanceUnit] = useState<BalanceUnit>("rupees")
  const [copyStatus, setCopyStatus] = useState("")
  const pendingCreateKey = useRef<string | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey })
  const create = useMutation({
    mutationFn: createAccount,
    retry: retryWalletWrite,
    onSuccess: async (account) => {
      pendingCreateKey.current = null
      queryClient.setQueryData(queryKey, (previous: typeof accounts.data) => [
        ...(previous ?? []).filter(({ id }) => id !== account.id),
        account,
      ])
      setSelectedId(account.id)
      await refresh()
    },
  })

  const selected =
    accounts.data?.find(({ id }) => id === selectedId) ?? accounts.data?.[0]

  async function copyAccountId(id: string) {
    try {
      await navigator.clipboard.writeText(id)
      setCopyStatus("Account ID copied.")
    } catch {
      setCopyStatus("Copy unavailable. Select and copy the ID.")
    }
  }

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">
          Accounts
        </h1>
        <Button
          disabled={create.isPending}
          onClick={() => {
            pendingCreateKey.current ??= crypto.randomUUID()
            create.mutate(pendingCreateKey.current)
          }}
        >
          <Plus aria-hidden="true" />
          {create.isPending ? "Creating…" : "New account"}
        </Button>
      </div>

      {create.error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{create.error.message}</AlertDescription>
        </Alert>
      )}
      {accounts.isError && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-4">
            {accounts.error.message}
            <Button variant="outline" onClick={() => void accounts.refetch()}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {accounts.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading accounts…
        </p>
      ) : selected ? (
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-5">
            <section
              aria-label="Selected account"
              className="rounded-xl bg-[#123b32] px-6 py-7 text-white sm:px-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-[#c0ddd3]">Available balance</p>
                <div
                  role="group"
                  aria-label="Balance unit"
                  className="inline-flex rounded-lg border border-white/20 p-0.5"
                >
                  {(["rupees", "paise"] as const).map((unit) => (
                    <Button
                      key={unit}
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-pressed={balanceUnit === unit}
                      onClick={() => setBalanceUnit(unit)}
                      className="h-7 px-2 text-white capitalize hover:bg-white/10 hover:text-white aria-pressed:bg-white/20"
                    >
                      {unit}
                    </Button>
                  ))}
                </div>
              </div>
              <p className="mt-2 font-serif text-4xl tracking-tight break-all tabular-nums sm:text-5xl">
                {formatBalance(selected.balancePaise, balanceUnit)}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#c0ddd3] first-letter:uppercase">
                {balanceInWords(selected.balancePaise)}
              </p>
              <div className="mt-8 flex items-end justify-between gap-3 border-t border-white/20 pt-4">
                <div className="min-w-0">
                  <p className="text-xs text-[#c0ddd3]">Account ID</p>
                  <p className="mt-1 font-mono text-xs break-all">
                    {selected.id}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Copy account ID"
                  className="text-white hover:bg-white/10 hover:text-white"
                  onClick={() => void copyAccountId(selected.id)}
                >
                  {copyStatus === "Account ID copied." ? <Check /> : <Copy />}
                </Button>
              </div>
              <p className="sr-only" role="status">
                {copyStatus}
              </p>
            </section>

            <Card className="py-0">
              <ul className="divide-y" aria-label="Wallet accounts">
                {accounts.data?.map((account) => (
                  <li key={account.id}>
                    <button
                      type="button"
                      aria-pressed={selected.id === account.id}
                      onClick={() => {
                        setSelectedId(account.id)
                        setCopyStatus("")
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm first:rounded-lg hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
                        selected.id === account.id && "bg-muted/50"
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block font-medium">
                          Account · {account.id.slice(-6).toUpperCase()}
                        </span>
                        {selected.id === account.id && (
                          <span className="text-xs text-muted-foreground">
                            Selected
                          </span>
                        )}
                      </span>
                      <span className="text-right font-semibold break-all tabular-nums">
                        {formatBalance(account.balancePaise, balanceUnit)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <Card key={selected.id} className="py-6">
            <CardContent className="px-5 sm:px-6">
              <Tabs defaultValue="deposit">
                <TabsList className="mb-3 w-full">
                  <TabsTrigger value="deposit">
                    <ArrowDownLeft aria-hidden="true" /> Add funds
                  </TabsTrigger>
                  <TabsTrigger value="transfer">
                    <ArrowUpRight aria-hidden="true" /> Transfer
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="deposit">
                  <MoneyForm
                    accountId={selected.id}
                    balancePaise={selected.balancePaise}
                    mode="deposit"
                    onSuccess={refresh}
                  />
                </TabsContent>
                <TabsContent value="transfer">
                  <MoneyForm
                    accountId={selected.id}
                    balancePaise={selected.balancePaise}
                    mode="transfer"
                    onSuccess={refresh}
                  />
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      ) : (
        !accounts.isError && (
          <Card className="border-dashed py-12 text-center">
            <CardContent>
              <WalletIcon
                aria-hidden="true"
                className="mx-auto mb-4 size-6 text-primary"
              />
              <h2 className="font-serif text-2xl">No accounts yet</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Create an account to add funds and make transfers.
              </p>
            </CardContent>
          </Card>
        )
      )}
    </>
  )
}
