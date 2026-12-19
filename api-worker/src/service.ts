// Emails and the daily reminders (port of backend/notify/service.py). Nothing here may break saving an invoice.
import { addDays, fmt, effectiveStatus, todayPk, totals } from './money'
import { sendEmail } from './notify'
import type { Env } from './types'

const COMPANY = 'Xeon Net'

export interface ClientRow {
  id: number; name: string; email: string; phone: string; country: string; notify_email: number; notify_sms: number
}
export interface Cta { label: string; url: string }
export interface LogRow { id: number; kind: string; channel: string; to: string; status: string; error: string }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function emailHtml(subject: string, text: string, cta: Cta | undefined, site: string): string {
  const paras = text.split('\n\n').map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
  const button = cta
    ? `<tr><td style="padding:4px 32px 28px"><a href="${esc(cta.url)}" style="display:inline-block;background:#E5701A;color:#140802;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:999px">${esc(cta.label)}</a></td></tr>`
    : ''
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#f4f2ee;font-family:Arial,Helvetica,sans-serif;color:#1b1b1b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2ee;padding:24px 12px">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:10px;overflow:hidden;border-top:5px solid #E5701A">
<tr><td style="padding:28px 32px 8px;font-family:Georgia,serif;font-size:22px;letter-spacing:2px;font-weight:bold">XEON <span style="color:#E5701A">NET</span>
<div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:0;color:#888;font-weight:normal">Full Stack Development &amp; Digital Solution</div></td></tr>
<tr><td style="padding:16px 32px 8px;font-size:15px;line-height:1.6">${paras}</td></tr>
${button}
<tr><td style="padding:18px 32px;background:#faf8f5;font-size:12px;color:#777;line-height:1.6">
Xeon Net · Business Hub Workspace, Faisalabad · +92 300 6666190 · <a href="${esc(site)}" style="color:#B4500C">xeonnet.site</a></td></tr>
</table></td></tr></table>
</body></html>`
}

async function logEntry(env: Env, e: { kind: string; channel: string; to: string; subject: string; body: string; status: string; error: string; documentId: number | null; clientId: number | null }) {
  const r = await env.DB.prepare(
    'INSERT INTO notification_log (kind, channel, recipient, subject, body, status, error, document_id, client_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id',
  ).bind(e.kind, e.channel, e.to, e.subject, e.body, e.status, e.error.slice(0, 1000), e.documentId, e.clientId).first<{ id: number }>()
  return { id: r?.id ?? 0, kind: e.kind, channel: e.channel, to: e.to, status: e.status, error: e.error }
}

/** Sends the email (and notes that SMS is not set up yet) and writes a log row for each. Never throws. */
export async function deliver(env: Env, a: { kind: string; client: ClientRow; subject: string; text: string; sms?: string; documentId?: number; cta?: Cta }): Promise<LogRow[]> {
  const out: LogRow[] = []
  const cfg = await env.DB.prepare('SELECT email_enabled, sms_enabled FROM company_settings WHERE id = 1').first<{ email_enabled: number; sms_enabled: number }>()
  const base = { kind: a.kind, documentId: a.documentId ?? null, clientId: a.client.id }
  if (a.client.email && a.client.notify_email && cfg?.email_enabled) {
    let status = 'sent', error = ''
    try { await sendEmail(env, a.client.email, a.subject, a.text, emailHtml(a.subject, a.text, a.cta, env.SITE_URL)) }
    catch (e) { status = 'failed'; error = String((e as Error).message ?? e) }
    out.push(await logEntry(env, { ...base, channel: 'email', to: a.client.email, subject: a.subject, body: a.text, status, error }))
  }
  if (a.client.phone && a.client.notify_sms && cfg?.sms_enabled && a.sms) {
    out.push(await logEntry(env, { ...base, channel: 'sms', to: a.client.phone, subject: '', body: a.sms, status: 'skipped', error: 'SMS sending is not set up on the new website yet.' }))
  }
  return out
}

export interface DocForMail {
  id: number; doc_type: string; number: string; title: string; token: string; currency: string; due_date: string | null
  client: ClientRow
  items: { qty: string; unit_price: string }[]; payments: { amount: string }[]
  discount_type: string; discount_value: string; tax_percent: string
}

const docLink = (env: Env, d: { token: string }) => `${env.SITE_URL}/d/${d.token}`
const greeting = (c: ClientRow) => `Dear ${c.name},`
const longDate = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

export async function notifyDocumentSent(env: Env, doc: DocForMail) {
  const t = totals(doc, doc.items, doc.payments)
  const link = docLink(env, doc)
  let subject: string, text: string, sms: string
  if (doc.doc_type === 'invoice') {
    const due = doc.due_date ? ` and is due on ${longDate(doc.due_date)}` : ''
    subject = `Invoice ${doc.number} from ${COMPANY}`
    text = `${greeting(doc.client)}\n\nPlease find your invoice ${doc.number}${doc.title ? ' for ' + doc.title : ''}. The amount is ${fmt(t.total, doc.currency)}${due}.\n\n` +
      `You can view, download and print it here:\n${link}\n\nThank you for your business.\n${COMPANY}`
    sms = `${COMPANY}: Invoice ${doc.number} of ${fmt(t.total, doc.currency)}${due}. View: ${link}`
  } else {
    subject = `Proposal ${doc.number} from ${COMPANY}`
    text = `${greeting(doc.client)}\n\nThank you for considering ${COMPANY}. Your proposal ${doc.number}${doc.title ? ' for ' + doc.title : ''} is ready.\n\n` +
      `You can review and accept it online here:\n${link}\n\nWe look forward to working with you.\n${COMPANY}`
    sms = `${COMPANY}: Your proposal ${doc.number} is ready. Review & accept: ${link}`
  }
  return deliver(env, { kind: `${doc.doc_type}_sent`, client: doc.client, subject, text, sms, documentId: doc.id, cta: { label: `View ${doc.doc_type}`, url: link } })
}

export async function notifyPayment(env: Env, doc: DocForMail, payment: { amount: string; paid_on: string }) {
  const t = totals(doc, doc.items, doc.payments)
  const left = t.balance > 0n ? `Remaining balance: ${fmt(t.balance, doc.currency)}.` : 'This invoice is now fully paid.'
  const amt = fmt(BigInt(Math.round(Number(payment.amount) * 100)), doc.currency)
  const subject = `Payment received for ${doc.number} — thank you`
  const text = `${greeting(doc.client)}\n\nWe have received your payment of ${amt} on ${longDate(payment.paid_on)} for invoice ${doc.number}. ${left}\n\n` +
    `Receipt and invoice: ${docLink(env, doc)}\n\nThank you!\n${COMPANY}`
  const sms = `${COMPANY}: Payment of ${amt} received for ${doc.number}. ${left} Thank you!`
  return deliver(env, { kind: 'payment_received', client: doc.client, subject, text, sms, documentId: doc.id, cta: { label: 'View receipt', url: docLink(env, doc) } })
}

/** Called once a day by the cron trigger: "due soon" and "overdue" reminders. */
export async function runReminders(env: Env, loadInvoices: () => Promise<DocForMail[]>, today = todayPk()) {
  const cfg = await env.DB.prepare('SELECT remind_days_before AS before, overdue_repeat_days AS repeat FROM company_settings WHERE id = 1')
    .first<{ before: number; repeat: number }>() ?? { before: 3, repeat: 7 }
  const sent = { due_soon: 0, overdue: 0 }
  const already = async (kind: string, docId: number, since: string) =>
    !!(await env.DB.prepare("SELECT 1 FROM notification_log WHERE kind = ? AND document_id = ? AND status = 'sent' AND substr(created_at, 1, 10) >= ?")
      .bind(kind, docId, since).first())
  for (const doc of await loadInvoices()) {
    const t = totals(doc, doc.items, doc.payments)
    if (effectiveStatus({ doc_type: 'invoice', status: 'sent', due_date: doc.due_date }, t, today) === 'paid' || t.balance <= 0n || !doc.due_date) continue
    const link = docLink(env, doc)
    const amount = fmt(t.balance, doc.currency)
    const daysLeft = Math.round((Date.parse(`${doc.due_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)
    if (daysLeft >= 0 && daysLeft <= cfg.before && !(await already('due_soon', doc.id, addDays(today, -(cfg.before + 1))))) {
      const when = daysLeft === 0 ? 'today' : `in ${daysLeft} day${daysLeft > 1 ? 's' : ''}`
      const subject = `Reminder: invoice ${doc.number} is due ${when}`
      const text = `${greeting(doc.client)}\n\nThis is a friendly reminder that invoice ${doc.number} (${amount} outstanding) is due ${when}, on ${longDate(doc.due_date)}.\n\n` +
        `View and pay: ${link}\n\nIf you have already paid, thank you and please ignore this message.\n${COMPANY}`
      await deliver(env, { kind: 'due_soon', client: doc.client, subject, text, sms: `${COMPANY}: Reminder, invoice ${doc.number} (${amount}) is due ${when}. ${link}`, documentId: doc.id, cta: { label: 'View invoice', url: link } })
      sent.due_soon++
    } else if (daysLeft < 0 && !(await already('overdue', doc.id, addDays(today, -(Math.max(cfg.repeat, 1) - 1))))) {
      const late = -daysLeft
      const subject = `Overdue: invoice ${doc.number}`
      const text = `${greeting(doc.client)}\n\nOur records show that invoice ${doc.number} is ${late} day${late > 1 ? 's' : ''} overdue, with ${amount} outstanding (due ${longDate(doc.due_date)}).\n\n` +
        `Please arrange payment at your earliest convenience: ${link}\n\nIf you have already paid, please reply with the details so we can update our records.\n${COMPANY}`
      await deliver(env, { kind: 'overdue', client: doc.client, subject, text, sms: `${COMPANY}: Invoice ${doc.number} is overdue (${amount}). Please pay: ${link}`, documentId: doc.id, cta: { label: 'Pay invoice', url: link } })
      sent.overdue++
    }
  }
  return sent
}
