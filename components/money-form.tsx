"use client"

import { useRef, useState, type FormEvent } from "react"
import { useMutation } from "@tanstack/react-query"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { deposit, retryWalletWrite, transfer } from "@/lib/api"
import { toPaise } from "@/lib/money"

type Movement = { amountPaise: number; recipient: string; key: string }

export function MoneyForm({
  accountId,
  mode,
  onSuccess,
}: {
  accountId: string
  mode: "deposit" | "transfer"
  onSuccess: () => Promise<void>
}) {
  const sending = mode === "transfer"
  const [amount, setAmount] = useState("")
  const [recipient, setRecipient] = useState("")
  const [validation, setValidation] = useState("")
  const lastRequest = useRef<Movement | null>(null)

  const movement = useMutation({
    mutationFn: async ({ amountPaise, recipient, key }: Movement) => {
      if (sending) await transfer(accountId, recipient, amountPaise, key)
      else await deposit(accountId, amountPaise, key)
    },
    retry: retryWalletWrite,
    onSuccess: async () => {
      lastRequest.current = null
      setAmount("")
      setRecipient("")
      await onSuccess()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidation("")

    try {
      const amountPaise = toPaise(amount)
      const target = recipient.trim().toLowerCase()
      if (sending && target === accountId) {
        throw new Error("Choose a different recipient account.")
      }

      // Keep the same key when retrying an unchanged request after a lost reply.
      const previous = lastRequest.current
      const key =
        previous?.amountPaise === amountPaise && previous.recipient === target
          ? previous.key
          : crypto.randomUUID()
      const next = { amountPaise, recipient: target, key }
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
        <Button className="h-10" type="submit">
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
