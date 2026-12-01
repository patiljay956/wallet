const paisePerRupee = BigInt(100)

const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
})

export type BalanceUnit = "rupees" | "paise"

const paiseFormatter = new Intl.NumberFormat("en-IN")

export function formatBalance(
  balancePaise: string,
  unit: BalanceUnit = "rupees"
) {
  const paise = BigInt(balancePaise)
  if (unit === "paise") return `${paiseFormatter.format(paise)} paise`

  return `${rupees.format(paise / paisePerRupee)}.${String(paise % paisePerRupee).padStart(2, "0")}`
}

export function toPaise(value: string) {
  const amount = value.trim()
  if (!/^\d{1,14}(?:\.\d{1,2})?$/.test(amount)) {
    throw new Error("Enter an amount in rupees with up to two decimal places.")
  }

  const [whole, fraction = ""] = amount.split(".")
  const paise = BigInt(whole) * paisePerRupee + BigInt(fraction.padEnd(2, "0"))
  if (paise <= BigInt(0) || paise > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("Enter a positive amount within the supported range.")
  }

  return Number(paise)
}
