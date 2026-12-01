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

const smallNumbers = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
]
const tens = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
]
const groups = [
  "thousand",
  "lakh",
  "crore",
  "arab",
  "kharab",
  "neel",
  "padma",
  "shankh",
]
const hundred = BigInt(100)
const thousand = BigInt(1000)

function smallNumberInWords(value: number): string {
  if (value < 20) return smallNumbers[value]
  if (value < 100) {
    const units = value % 10
    return (
      tens[Math.floor(value / 10)] + (units ? "-" + smallNumbers[units] : "")
    )
  }
  const remainder = value % 100
  return (
    smallNumbers[Math.floor(value / 100)] +
    " hundred" +
    (remainder ? " " + smallNumberInWords(remainder) : "")
  )
}

export function balanceInWords(balancePaise: string) {
  const amount = BigInt(balancePaise)
  const rupees = amount / hundred
  const paise = Number(amount % hundred)
  let remaining = rupees / thousand
  const units = Number(rupees % thousand)
  const words = units ? [smallNumberInWords(units)] : []

  for (const group of groups) {
    if (!remaining) break
    const count = Number(remaining % hundred)
    if (count) words.unshift(`${smallNumberInWords(count)} ${group}`)
    remaining /= hundred
  }

  const rupeeWords = `${words.join(" ") || "zero"} ${rupees === BigInt(1) ? "rupee" : "rupees"}`
  const paisaWords = paise
    ? ` and ${smallNumberInWords(paise)} ${paise === 1 ? "paisa" : "paise"}`
    : ""
  return rupeeWords + paisaWords
}
