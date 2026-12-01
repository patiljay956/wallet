"use client"

import { useRef, useState, type FormEvent } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  ApiError,
  deposit,
  getTransferQuote,
  retryWalletWrite,
  transfer,
} from "@/lib/api"
import { formatBalance, toPaise } from "@/lib/money"

type Movement = {
  amountPaise: number
  recipient: string
  key: string
  feePaise: string
}

export function MoneyForm({
  accountId,
  balancePaise,
  mode,
  onSuccess,
}: {
  accountId: string
  balancePaise: string
  mode: "deposit" | "transfer"
  onSuccess: () => Promise<void>
}) {
  const sending = mode === "transfer"
  const [amount, setAmount] = useState("")
  const [recipient, setRecipient] = useState("")
  const [validation, setValidation] = useState("")
  const lastRequest = useRef<Movement | null>(null)

  let parsedAmount: number | undefined
  try {
    parsedAmount = toPaise(amount)
  } catch {
    // Show validation on submit. Incomplete values do not request quotes.
  }
  const quote = useQuery({
    queryKey: ["transfer-quote", parsedAmount],
    queryFn: () => getTransferQuote(parsedAmount!),
    enabled: sending && parsedAmount !== undefined,
  })
  const insufficient =
    quote.data && BigInt(quote.data.totalPaise) > BigInt(balancePaise)

  const movement = useMutation({
    mutationFn: async ({ amountPaise, recipient, key, feePaise }: Movement) => {
      if (sending)
        await transfer(accountId, recipient, amountPaise, key, feePaise)
      else await deposit(accountId, amountPaise, key)
    },
    retry: retryWalletWrite,
    onError: (error) => {
      if (error instanceof ApiError && error.status < 500) {
        lastRequest.current = null
        if (error.code === "FEE_CHANGED") void quote.refetch()
      }
    },
    onSuccess: async () => {
      lastRequest.current = null
      setAmount("")
      setRecipient("")
      await onSuccess()
    },
  })

  // An uncertain response can be replayed with the original fee and key,
  // even if the visible balance has already changed.
  const canReplay =
    movement.error !== null &&
    retryWalletWrite(0, movement.error) &&
    movement.variables?.amountPaise === parsedAmount &&
    movement.variables?.recipient === recipient.trim().toLowerCase()
  const quoteUnavailable = !quote.data || quote.isFetching || quote.isError
  const blocked =
    sending && !canReplay && (quoteUnavailable || Boolean(insufficient))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidation("")

    try {
      const amountPaise = toPaise(amount)
      const target = recipient.trim().toLowerCase()
      if (sending && target === accountId) {
        throw new Error("Choose a different recipient account.")
      }

      if (blocked) return
      const previous = lastRequest.current
      const next =
        previous?.amountPaise === amountPaise && previous.recipient === target
          ? previous
          : {
              amountPaise,
              recipient: target,
              key: crypto.randomUUID(),
              feePaise: quote.data?.feePaise ?? "0",
            }
      lastRequest.current = next
      movement.mutate(next)
    } catch (error) {
      if (error instanceof Error) setValidation(error.message)
    }
  }

  const error = validation || movement.error?.message

  return (
    <form onSubmit={submit}>
      <fieldset disabled={movement.isPending} className="grid gap-4">
        {sending && (
          <div className="grid gap-2">
            <Label htmlFor="recipient">Recipient account ID</Label>
            <Input
              id="recipient"
              placeholder="Paste an account ID"
              value={recipient}
              onChange={(event) => setRecipient(event.target.value)}
              autoComplete="off"
              required
            />
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor={`${mode}-amount`}>Amount (₹)</Label>
          <Input
            id={`${mode}-amount`}
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
        </div>
        {sending && quote.data && (
          <dl
            className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 rounded-lg bg-muted/50 p-3 text-sm"
            aria-live="polite"
          >
            <dt>Recipient gets</dt>
            <dd>{formatBalance(quote.data.amountPaise)}</dd>
            <dt>Processing fee</dt>
            <dd>{formatBalance(quote.data.feePaise)}</dd>
            <dt className="font-medium">Total debit</dt>
            <dd className="font-medium">
              {formatBalance(quote.data.totalPaise)}
            </dd>
          </dl>
        )}
        {sending && parsedAmount !== undefined && quote.isFetching && (
          <p role="status" className="text-sm text-muted-foreground">
            Checking fee…
          </p>
        )}
        {sending && quote.isError && (
          <Button
            variant="outline"
            type="button"
            onClick={() => void quote.refetch()}
          >
            Retry fee quote
          </Button>
        )}
        {sending && insufficient && !error && !canReplay && (
          <Alert variant="destructive">
            <AlertDescription>
              Insufficient funds to cover the amount and fee.
            </AlertDescription>
          </Alert>
        )}
        {!sending && (
          <p className="text-xs text-muted-foreground">
            Deposits use simulated funds.
          </p>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button className="h-10" type="submit" disabled={blocked}>
          {movement.isPending
            ? "Saving…"
            : sending
              ? "Send transfer"
              : "Add funds"}
        </Button>
        {movement.isSuccess && (
          <p role="status" className="text-sm text-primary">
            {sending ? "Transfer sent." : "Funds added."}
          </p>
        )}
      </fieldset>
    </form>
  )
}
