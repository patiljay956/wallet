"use client"

import { useState, type FormEvent } from "react"
import { useMutation } from "@tanstack/react-query"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { register, signIn, type User } from "@/lib/api"

export function AuthForm({ onSuccess }: { onSuccess: (user: User) => void }) {
  const [creating, setCreating] = useState(false)
  const auth = useMutation({
    mutationFn: (data: FormData) => {
      const password = String(data.get("password"))
      return creating
        ? register({
            name: String(data.get("name")),
            username: String(data.get("username")),
            email: String(data.get("email")),
            password,
          })
        : signIn({ identifier: String(data.get("identifier")), password })
    },
    onSuccess,
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    auth.mutate(new FormData(event.currentTarget))
  }

  return (
    <Card className="py-7 sm:py-8">
      <CardContent className="px-6 sm:px-8">
        <h1 className="font-serif text-3xl tracking-tight">
          {creating ? "Create your profile" : "Sign in"}
        </h1>
        <form key={String(creating)} className="mt-6" onSubmit={submit}>
          <fieldset className="grid gap-4" disabled={auth.isPending}>
            {creating ? (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="name">Name</Label>
                  <Input id="name" name="name" autoComplete="name" required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="username">Username</Label>
                  <Input
                    id="username"
                    name="username"
                    autoComplete="username"
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                  />
                </div>
              </>
            ) : (
              <div className="grid gap-2">
                <Label htmlFor="identifier">Email or username</Label>
                <Input
                  id="identifier"
                  name="identifier"
                  autoComplete="username"
                  required
                />
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={creating ? "new-password" : "current-password"}
                minLength={creating ? 8 : undefined}
                required
              />
            </div>
            {auth.error && (
              <Alert variant="destructive">
                <AlertDescription>{auth.error.message}</AlertDescription>
              </Alert>
            )}
            <Button className="h-10 w-full" type="submit">
              {auth.isPending
                ? "Please wait…"
                : creating
                  ? "Create profile"
                  : "Sign in"}
            </Button>
          </fieldset>
        </form>
        <div className="mt-5 flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          {creating ? "Already registered?" : "New here?"}
          <Button
            variant="link"
            className="h-auto px-1"
            disabled={auth.isPending}
            onClick={() => {
              auth.reset()
              setCreating(!creating)
            }}
          >
            {creating ? "Sign in" : "Create a profile"}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
