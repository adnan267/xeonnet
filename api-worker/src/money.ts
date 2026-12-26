// Totals, statuses and amount-in-words for proposals and invoices (port of backend/office/money.py).
// All money is handled as BigInt hundredths so rounding matches Python's Decimal (half up).

export const CURRENCIES: Record<string, [string, string]> = {
  PKR: ['Rupees', 'Paisa'], GBP: ['Pounds', 'Pence'], USD: ['US Dollars', 'Cents'],
  EUR: ['Euros', 'Cents'], AED: ['UAE Dirhams', 'Fils'], SAR: ['Saudi Riyals', 'Halalas'],
}

/** "1000.5" -> 100050n. Returns null when it is not a number with at most 2 decimals. */
export function toHundredths(v: unknown): bigint | null {
  const s = String(v ?? '').trim()
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) return null
  const neg = s.startsWith('-')
  const [w, f = ''] = s.replace('-', '').split('.')
  const n = BigInt(w) * 100n + BigInt((f + '00').slice(0, 2))
  return neg ? -n : n
}

export function dec2(h: bigint): string {
  const neg = h < 0n
  const a = neg ? -h : h
  return `${neg ? '-' : ''}${a / 100n}.${String(a % 100n).padStart(2, '0')}`
}

const divRound = (n: bigint, d: bigint) => (n * 2n + d) / (2n * d) // half up, n >= 0
const max0 = (n: bigint) => (n < 0n ? 0n : n)
const min = (a: bigint, b: bigint) => (a < b ? a : b)

export interface Totals { subtotal: bigint; discount: bigint; tax: bigint; total: bigint; paid: bigint; balance: bigint }

export function totals(
  doc: { discount_type: string; discount_value: string; tax_percent: string },
  items: { qty: string; unit_price: string }[],
  payments: { amount: string }[],
): Totals {
  const sum4 = items.reduce((a, i) => a + (toHundredths(i.qty) ?? 0n) * (toHundredths(i.unit_price) ?? 0n), 0n)
  const subtotal = divRound(max0(sum4), 100n)
  const dv = max0(toHundredths(doc.discount_value) ?? 0n)
  const discount = doc.discount_type === 'percent' ? divRound(subtotal * min(dv, 10000n), 10000n) : min(dv, subtotal)
  const taxable = subtotal - discount
  const tax = divRound(taxable * max0(toHundredths(doc.tax_percent) ?? 0n), 10000n)
  const total = taxable + tax
  const paid = payments.reduce((a, p) => a + (toHundredths(p.amount) ?? 0n), 0n)
  return { subtotal, discount, tax, total, paid, balance: max0(total - paid) }
}

export const totalsOut = (t: Totals) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, dec2(v)]))

export function effectiveStatus(
  doc: { doc_type: string; status: string; due_date: string | null }, t: Totals, today: string,
): string {
  if (doc.doc_type !== 'invoice' || doc.status === 'draft' || doc.status === 'cancelled') return doc.status
  if (t.total > 0n && t.paid >= t.total) return 'paid'
  const overdue = !!doc.due_date && doc.due_date < today
  if (t.paid > 0n) return overdue ? 'overdue' : 'partial'
  return overdue ? 'overdue' : 'sent'
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function small(n: number): string {
  const out: string[] = []
  if (n >= 100) { out.push(`${ONES[Math.floor(n / 100)]} Hundred`); n %= 100 }
  if (n >= 20) out.push(TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ''))
  else if (n) out.push(ONES[n])
  return out.join(' ')
}

export function words(n: number, southAsian = true): string {
  if (n === 0) return 'Zero'
  const scale: [number, string][] = southAsian
    ? [[10_000_000, 'Crore'], [100_000, 'Lakh'], [1000, 'Thousand']]
    : [[1_000_000_000, 'Billion'], [1_000_000, 'Million'], [1000, 'Thousand']]
  const parts: string[] = []
  for (const [size, name] of scale) {
    if (n >= size) {
      const q = Math.floor(n / size)
      parts.push(`${q >= 1000 ? words(q, southAsian) : small(q)} ${name}`)
      n %= size
    }
  }
  if (n) parts.push(small(n))
  return parts.join(' ')
}

export function amountInWords(h: bigint, currency = 'PKR'): string {
  const [major, minor] = CURRENCIES[currency] ?? [currency, 'Cents']
  const whole = Number(h / 100n)
  const cents = Number(h % 100n)
  let text = `${major} ${words(whole, currency === 'PKR')}`
  if (cents) text += ` and ${words(cents)} ${minor}`
  return `${text} Only`
}

export function fmt(h: bigint, currency = 'PKR'): string {
  const whole = (h / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return h % 100n === 0n ? `${currency} ${whole}` : `${currency} ${whole}.${String(h % 100n).padStart(2, '0')}`
}

// ---- dates (Pakistan time, like TIME_ZONE in the Django settings)
export const todayPk = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const isDate = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) &&
  new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s
