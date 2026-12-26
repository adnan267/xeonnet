// Staff panel API (port of backend/office/api.py): dashboard, clients, proposals/invoices, payments, certificates,
// settings, inbox. Same URLs and JSON as the Django version so the website needs no change.
import { Hono } from 'hono'
import type { Context, MiddlewareHandler } from 'hono'
import { can } from './permissions'
import {
  CURRENCIES, addDays, amountInWords, dec2, effectiveStatus, isDate, toHundredths, todayPk, totals, totalsOut,
} from './money'
import { notifyDocumentSent, notifyPayment, type DocForMail } from './service'
import { randomToken } from './crypto'
import { NON_STAFF_ROLES, type AppEnv } from './types'

export const staff = new Hono<AppEnv>()

const METHODS = ['Bank transfer', 'Cash', 'Cheque', 'JazzCash', 'Easypaisa', 'Card / Online', 'Other']
const CERT_TYPES = ['Internship Completion Certificate', 'Experience Letter', 'Appointment Letter', 'Course Certificate',
  'Recommendation Letter', 'Other Document']
const TYPE_CODES: Record<string, string> = {
  'Internship Completion Certificate': 'INT', 'Experience Letter': 'EXP', 'Appointment Letter': 'APT',
  'Course Certificate': 'CRS', 'Recommendation Letter': 'REC', 'Other Document': 'DOC',
}
const PREFIX: Record<string, string> = { proposal: 'PRO', invoice: 'INV' }
const STATUSES: Record<string, string[]> = { proposal: ['draft', 'sent', 'accepted', 'rejected'], invoice: ['draft', 'sent', 'cancelled'] }

type Ctx = Context<AppEnv>
const body = (c: Ctx) => c.req.json().catch(() => ({})) as Promise<Record<string, any>>
const bad = (c: Ctx, errors: Record<string, string | string[]>) =>
  c.json(Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, Array.isArray(v) ? v : [v]])), 400)
const detail = (c: Ctx, msg: string, status: 400 | 404 = 400) => c.json({ detail: msg }, status)
const notFound = (c: Ctx) => c.json({ detail: 'Not found.' }, 404)
const nowIso = () => new Date().toISOString()

/** Logged-in staff (not clients/students/workers) who may read (GET) or write (anything else) the module. */
const module = (name: string): MiddlewareHandler<AppEnv> => async (c, next) => {
  const u = c.get('user')
  if (!u) return c.json({ detail: 'Authentication credentials were not provided.' }, 403)
  if (NON_STAFF_ROLES.includes(u.role) || !can(u, name, !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)))
    return c.json({ detail: 'You do not have permission to perform this action.' }, 403)
  await next()
}
const staffOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  const u = c.get('user')
  if (!u) return c.json({ detail: 'Authentication credentials were not provided.' }, 403)
  if (NON_STAFF_ROLES.includes(u.role)) return c.json({ detail: 'You do not have permission to perform this action.' }, 403)
  await next()
}

const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
const bool = (v: unknown, dflt: boolean) => (v === undefined ? dflt : v === true || v === 1 || v === 'true' || v === '1')
const intId = (s: string | undefined) => (s && /^\d+$/.test(s) ? Number(s) : -1)
const like = (q: string) => `%${q.replace(/[\\%_]/g, (m) => '\\' + m)}%`

// =============================================================== settings
const SETTINGS_TEXT = ['bank_name', 'account_title', 'account_number', 'iban', 'other_payment', 'proposal_terms', 'invoice_terms']
const SETTINGS_INT = ['invoice_start', 'proposal_start', 'certificate_start', 'certificate_start_year', 'remind_days_before', 'overdue_repeat_days']
const SETTINGS_BOOL = ['email_enabled', 'sms_enabled']
const SIGNATURES = ['ceo_signature', 'hr_signature']

async function getSettings(c: Ctx) {
  const r = await c.env.DB.prepare('SELECT * FROM company_settings WHERE id = 1').first<Record<string, any>>() ?? {}
  const { id: _id, ...rest } = r
  return { ...rest, email_enabled: !!r.email_enabled, sms_enabled: !!r.sms_enabled }
}

staff.get('/settings', module('settings'), async (c) =>
  c.json({ ...(await getSettings(c)), providers: { email: c.env.EMAIL_PROVIDER, sms: 'none' } }))

staff.put('/settings', module('settings'), async (c) => {
  const d = await body(c)
  const sets: string[] = [], vals: unknown[] = [], errors: Record<string, string> = {}
  for (const k of SETTINGS_TEXT) if (k in d) { sets.push(`${k} = ?`); vals.push(String(d[k] ?? '')) }
  for (const k of SETTINGS_INT) if (k in d) {
    const n = Number(d[k])
    if (!Number.isInteger(n) || n < 0) errors[k] = 'A valid integer is required.'
    else { sets.push(`${k} = ?`); vals.push(n) }
  }
  for (const k of SETTINGS_BOOL) if (k in d) { sets.push(`${k} = ?`); vals.push(bool(d[k], true) ? 1 : 0) }
  for (const k of SIGNATURES) if (k in d) {
    const v = String(d[k] ?? '')
    if (v && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || v.length > 900_000))
      errors[k] = 'Upload a PNG, JPG or WebP image under 600 KB.'
    else { sets.push(`${k} = ?`); vals.push(v) }
  }
  if (Object.keys(errors).length) return bad(c, errors)
  if (sets.length) await c.env.DB.prepare(`UPDATE company_settings SET ${sets.join(', ')} WHERE id = 1`).bind(...vals).run()
  return c.json({ ...(await getSettings(c)), providers: { email: c.env.EMAIL_PROVIDER, sms: 'none' } })
})

const bankLines = async (c: Ctx) => {
  const s = await getSettings(c) as unknown as Record<string, string>
  return ([['Bank', s.bank_name], ['Account title', s.account_title], ['Account no.', s.account_number], ['IBAN', s.iban], ['Other', s.other_payment]] as const)
    .filter(([, v]) => v).map(([label, value]) => ({ label, value }))
}

// =============================================================== clients
const clientOut = (r: any, withCount = true) => ({
  id: r.id, name: r.name, company: r.company, email: r.email, phone: r.phone, country: r.country, address: r.address,
  notes: r.notes, notify_email: !!r.notify_email, notify_sms: !!r.notify_sms, has_portal: false,
  ...(withCount && r.doc_count !== undefined ? { doc_count: r.doc_count } : {}), created_at: r.created_at,
})

function clientFields(d: Record<string, any>, partial: boolean) {
  const errors: Record<string, string> = {}, f: Record<string, unknown> = {}
  const text = (k: string, max: number, required = false) => {
    if (!(k in d)) { if (required && !partial) errors[k] = 'This field is required.'; return }
    const v = str(d[k], max + 1)
    if (required && !v) errors[k] = 'This field may not be blank.'
    else if (v.length > max) errors[k] = `Ensure this field has no more than ${max} characters.`
    else f[k] = v
  }
  text('name', 150, true); text('company', 150); text('phone', 40); text('address', 5000); text('notes', 5000)
  if ('email' in d) {
    const e = str(d.email, 255)
    if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) errors.email = 'Enter a valid email address.'
    else f.email = e
  }
  if ('country' in d) {
    const k = str(d.country, 10).toUpperCase()
    if (!/^[A-Z]{2}$/.test(k)) errors.country = 'Use a 2-letter country code, e.g. PK.'
    else f.country = k
  }
  if ('notify_email' in d) f.notify_email = bool(d.notify_email, true) ? 1 : 0
  if ('notify_sms' in d) f.notify_sms = bool(d.notify_sms, true) ? 1 : 0
  return { errors, f }
}

const CLIENT_SELECT = 'SELECT c.*, (SELECT COUNT(*) FROM documents d WHERE d.client_id = c.id) AS doc_count FROM clients c'

staff.get('/clients', module('clients'), async (c) => {
  const q = (c.req.query('q') ?? '').trim()
  const stmt = q
    ? c.env.DB.prepare(`${CLIENT_SELECT} WHERE c.name LIKE ?1 ESCAPE '\\' OR c.company LIKE ?1 ESCAPE '\\' OR c.email LIKE ?1 ESCAPE '\\' OR c.phone LIKE ?1 ESCAPE '\\' ORDER BY c.name`).bind(like(q))
    : c.env.DB.prepare(`${CLIENT_SELECT} ORDER BY c.name`)
  return c.json((await stmt.all()).results.map((r) => clientOut(r)))
})

staff.post('/clients', module('clients'), async (c) => {
  const { errors, f } = clientFields(await body(c), false)
  if (Object.keys(errors).length) return bad(c, errors)
  const cols = Object.keys(f)
  const row = await c.env.DB.prepare(`INSERT INTO clients (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING id`)
    .bind(...Object.values(f)).first<{ id: number }>()
  const r = await c.env.DB.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).bind(row!.id).first()
  return c.json(clientOut(r), 201)
})

staff.get('/clients/:id', module('clients'), async (c) => {
  const r = await c.env.DB.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).bind(intId(c.req.param('id'))).first()
  return r ? c.json(clientOut(r)) : notFound(c)
})

async function updateClient(c: Ctx, partial: boolean) {
  const id = intId(c.req.param('id'))
  if (!(await c.env.DB.prepare('SELECT 1 FROM clients WHERE id = ?').bind(id).first())) return notFound(c)
  const { errors, f } = clientFields(await body(c), partial)
  if (Object.keys(errors).length) return bad(c, errors)
  const cols = Object.keys(f)
  if (cols.length) await c.env.DB.prepare(`UPDATE clients SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(f), id).run()
  return c.json(clientOut(await c.env.DB.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).bind(id).first()))
}
staff.put('/clients/:id', module('clients'), (c) => updateClient(c, false))
staff.patch('/clients/:id', module('clients'), (c) => updateClient(c, true))

staff.delete('/clients/:id', module('clients'), async (c) => {
  const id = intId(c.req.param('id'))
  if (!(await c.env.DB.prepare('SELECT 1 FROM clients WHERE id = ?').bind(id).first())) return notFound(c)
  if (await c.env.DB.prepare('SELECT 1 FROM documents WHERE client_id = ?').bind(id).first())
    return detail(c, 'This client has proposals, invoices or projects, so it cannot be deleted.')
  await c.env.DB.prepare('DELETE FROM clients WHERE id = ?').bind(id).run()
  return c.body(null, 204)
})

const portalLater = (c: Ctx) => detail(c, 'The client portal is being rebuilt and is not available yet.')
staff.post('/clients/:id/invite', module('clients'), portalLater)
staff.post('/clients/:id/revoke_portal', module('clients'), portalLater)

// =============================================================== documents
interface DocRow {
  id: number; doc_type: string; number: string; client_id: number; title: string; issue_date: string; due_date: string | null
  currency: string; discount_type: string; discount_value: string; tax_percent: string; status: string; intro: string
  scope: string; timeline: string; terms: string; notes: string; token: string; source_id: number | null
  sent_at: string | null; accepted_at: string | null; created_at: string; updated_at: string
}
interface FullDoc extends DocRow { client: any; items: any[]; payments: any[] }

async function loadDoc(c: Ctx, where: string, value: unknown): Promise<FullDoc | null> {
  const db = c.env.DB
  const d = await db.prepare(`SELECT * FROM documents WHERE ${where} = ?`).bind(value).first<DocRow>()
  if (!d) return null
  const [client, items, payments] = await Promise.all([
    db.prepare(`${CLIENT_SELECT} WHERE c.id = ?`).bind(d.client_id).first(),
    db.prepare('SELECT description, qty, unit_price FROM document_items WHERE document_id = ? ORDER BY position, id').bind(d.id).all(),
    db.prepare('SELECT id, amount, paid_on, method, note, created_at FROM payments WHERE document_id = ? ORDER BY paid_on, id').bind(d.id).all(),
  ])
  return { ...d, client, items: items.results, payments: payments.results }
}

async function docPayload(c: Ctx, d: FullDoc, mode: 'staff' | 'public' = 'staff') {
  const t = totals(d, d.items, d.payments)
  const out: Record<string, unknown> = {
    id: d.id, doc_type: d.doc_type, number: d.number,
    ...(mode === 'staff' ? { client: d.client_id } : {}),
    client_detail: clientOut(d.client, false), title: d.title, issue_date: d.issue_date, due_date: d.due_date,
    currency: d.currency, discount_type: d.discount_type, discount_value: d.discount_value, tax_percent: d.tax_percent,
    status: d.status, display_status: effectiveStatus(d, t, todayPk()), intro: d.intro, scope: d.scope, timeline: d.timeline,
    terms: d.terms, notes: d.notes,
    ...(mode === 'staff' ? { token: d.token, source: d.source_id, project: null } : {}),
    sent_at: d.sent_at, accepted_at: d.accepted_at, items: d.items, payments: d.payments,
    totals: totalsOut(t), words: amountInWords(t.total, d.currency),
    bank: d.doc_type === 'invoice' ? await bankLines(c) : [], created_at: d.created_at, updated_at: d.updated_at,
  }
  return out
}

const forMail = (d: FullDoc): DocForMail => ({
  id: d.id, doc_type: d.doc_type, number: d.number, title: d.title, token: d.token, currency: d.currency, due_date: d.due_date,
  client: d.client, items: d.items, payments: d.payments, discount_type: d.discount_type, discount_value: d.discount_value,
  tax_percent: d.tax_percent,
})

async function nextNumber(c: Ctx, docType: string) {
  const s = await c.env.DB.prepare('SELECT invoice_start, proposal_start FROM company_settings WHERE id = 1').first<any>()
  const start = docType === 'invoice' ? s.invoice_start : s.proposal_start
  const prefix = `XN-${PREFIX[docType]}-${todayPk().slice(0, 4)}-`
  const { results } = await c.env.DB.prepare('SELECT number FROM documents WHERE substr(number, 1, ?) = ?').bind(prefix.length, prefix).all<{ number: string }>()
  let highest = start - 1
  for (const r of results) { const n = parseInt(r.number.split('-').pop() ?? '', 10); if (!Number.isNaN(n)) highest = Math.max(highest, n) }
  return `${prefix}${String(highest + 1).padStart(4, '0')}`
}

function dec(errors: Record<string, string>, k: string, v: unknown, dflt: string, opts: { min?: bigint } = {}) {
  if (v === undefined || v === null || v === '') return dflt
  const h = toHundredths(v)
  if (h === null) { errors[k] = 'A valid number with at most 2 decimal places is required.'; return dflt }
  if (opts.min !== undefined && h < opts.min) { errors[k] = 'Ensure this value is not negative.'; return dflt }
  return dec2(h)
}

function docFields(d: Record<string, any>, partial: boolean, base?: DocRow) {
  const errors: Record<string, string> = {}, f: Record<string, unknown> = {}
  const has = (k: string) => k in d
  if (has('client')) { const n = Number(d.client); if (!Number.isInteger(n) || n <= 0) errors.client = 'Select a client.'; else f.client_id = n }
  else if (!partial) errors.client = 'This field is required.'
  if (!partial && !['proposal', 'invoice'].includes(d.doc_type)) errors.doc_type = 'Choose proposal or invoice.'
  for (const [k, max] of [['title', 200], ['intro', 20000], ['scope', 20000], ['timeline', 20000], ['terms', 20000], ['notes', 20000]] as const)
    if (has(k)) f[k] = str(d[k], max)
  if (has('issue_date')) { if (isDate(d.issue_date)) f.issue_date = d.issue_date; else errors.issue_date = 'Date has wrong format. Use YYYY-MM-DD.' }
  if (has('due_date')) { if (d.due_date === null || d.due_date === '') f.due_date = null; else if (isDate(d.due_date)) f.due_date = d.due_date; else errors.due_date = 'Date has wrong format. Use YYYY-MM-DD.' }
  if (has('currency')) { if (d.currency in CURRENCIES) f.currency = d.currency; else errors.currency = 'Unsupported currency' }
  if (has('discount_type')) { if (['amount', 'percent'].includes(d.discount_type)) f.discount_type = d.discount_type; else errors.discount_type = 'Choose amount or percent.' }
  if (has('discount_value')) f.discount_value = dec(errors, 'discount_value', d.discount_value, '0.00', { min: 0n })
  if (has('tax_percent')) f.tax_percent = dec(errors, 'tax_percent', d.tax_percent, '0.00', { min: 0n })
  let items: { description: string; qty: string; unit_price: string }[] | undefined
  if (has('items') || !partial) {
    if (!Array.isArray(d.items)) errors.items = 'Add at least one item.'
    else {
      items = d.items.filter((i) => str(i?.description, 500)).map((i) => ({
        description: str(i.description, 500), qty: dec(errors, 'items', i.qty, '1.00'), unit_price: dec(errors, 'items', i.unit_price, '0.00'),
      }))
      if (!items.length) errors.items = 'Add at least one item.'
    }
  }
  void base
  return { errors, f, items }
}

async function saveItems(c: Ctx, docId: number, items: { description: string; qty: string; unit_price: string }[]) {
  const db = c.env.DB
  await db.batch([
    db.prepare('DELETE FROM document_items WHERE document_id = ?').bind(docId),
    ...items.map((it, i) => db.prepare('INSERT INTO document_items (document_id, position, description, qty, unit_price) VALUES (?, ?, ?, ?, ?)')
      .bind(docId, i, it.description, it.qty, it.unit_price)),
  ])
}

staff.get('/documents/defaults', module('documents'), async (c) => {
  const s = await getSettings(c) as unknown as Record<string, string>
  return c.json({ proposal_terms: s.proposal_terms, invoice_terms: s.invoice_terms, next_invoice: await nextNumber(c, 'invoice'),
    next_proposal: await nextNumber(c, 'proposal'), payment_methods: METHODS })
})

staff.get('/documents', module('documents'), async (c) => {
  const { type, client, q, status } = c.req.query()
  const where: string[] = [], vals: unknown[] = []
  if (type === 'proposal' || type === 'invoice') { where.push('d.doc_type = ?'); vals.push(type) }
  if (client && /^\d+$/.test(client)) { where.push('d.client_id = ?'); vals.push(Number(client)) }
  if (q?.trim()) {
    where.push(`(d.number LIKE ?1 ESCAPE '\\' OR d.title LIKE ?1 ESCAPE '\\' OR c.name LIKE ?1 ESCAPE '\\' OR c.company LIKE ?1 ESCAPE '\\')`.replace(/\?1/g, '?'))
    vals.push(...Array(4).fill(like(q.trim())))
  }
  const docs = (await c.env.DB.prepare(
    `SELECT d.*, c.name AS client_name, c.company AS client_company FROM documents d JOIN clients c ON c.id = d.client_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY d.id DESC`).bind(...vals).all<any>()).results
  const ids = docs.map((d) => d.id)
  const [items, pays] = ids.length
    ? await Promise.all([
      c.env.DB.prepare('SELECT document_id, qty, unit_price FROM document_items').all<any>(),
      c.env.DB.prepare('SELECT document_id, amount FROM payments').all<any>(),
    ])
    : [{ results: [] as any[] }, { results: [] as any[] }]
  const by = (rows: any[]) => { const m = new Map<number, any[]>(); for (const r of rows) (m.get(r.document_id) ?? m.set(r.document_id, []).get(r.document_id)!).push(r); return m }
  const im = by(items.results), pm = by(pays.results), today = todayPk()
  let out = docs.map((d) => {
    const t = totals(d, im.get(d.id) ?? [], pm.get(d.id) ?? [])
    return {
      id: d.id, doc_type: d.doc_type, number: d.number, client: d.client_id, client_name: d.client_name, client_company: d.client_company,
      title: d.title, issue_date: d.issue_date, due_date: d.due_date, currency: d.currency, status: d.status,
      display_status: effectiveStatus(d, t, today), totals: totalsOut(t),
    }
  })
  if (status && status !== 'all') out = out.filter((d) => d.display_status === status)
  return c.json(out)
})

staff.post('/documents', module('documents'), async (c) => {
  const d = await body(c)
  const { errors, f, items } = docFields(d, false)
  if (Object.keys(errors).length) return bad(c, errors)
  if (!(await c.env.DB.prepare('SELECT 1 FROM clients WHERE id = ?').bind(f.client_id).first())) return bad(c, { client: 'Invalid client.' })
  const s = await getSettings(c) as unknown as Record<string, string>
  const type = d.doc_type as string
  const row: Record<string, unknown> = {
    doc_type: type, issue_date: todayPk(), terms: type === 'invoice' ? s.invoice_terms : s.proposal_terms, ...f, token: randomToken(18),
  }
  let id = 0
  for (let attempt = 0; attempt < 3 && !id; attempt++) {
    row.number = await nextNumber(c, type)
    const cols = Object.keys(row)
    try {
      id = (await c.env.DB.prepare(`INSERT INTO documents (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING id`)
        .bind(...Object.values(row)).first<{ id: number }>())!.id
    } catch (e) { if (!String(e).includes('UNIQUE') || attempt === 2) throw e }
  }
  await saveItems(c, id, items!)
  return c.json(await docPayload(c, (await loadDoc(c, 'id', id))!), 201)
})

staff.get('/documents/:id', module('documents'), async (c) => {
  const d = await loadDoc(c, 'id', intId(c.req.param('id')))
  return d ? c.json(await docPayload(c, d)) : notFound(c)
})

async function updateDoc(c: Ctx, partial: boolean) {
  const id = intId(c.req.param('id'))
  const cur = await c.env.DB.prepare('SELECT * FROM documents WHERE id = ?').bind(id).first<DocRow>()
  if (!cur) return notFound(c)
  const d = await body(c)
  const { errors, f, items } = docFields({ doc_type: cur.doc_type, ...d }, partial, cur)
  if (Object.keys(errors).length) return bad(c, errors)
  if (f.client_id && !(await c.env.DB.prepare('SELECT 1 FROM clients WHERE id = ?').bind(f.client_id).first())) return bad(c, { client: 'Invalid client.' })
  const cols = Object.keys(f)
  await c.env.DB.prepare(`UPDATE documents SET ${[...cols.map((k) => `${k} = ?`), "updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')"].join(', ')} WHERE id = ?`)
    .bind(...Object.values(f), id).run()
  if (items) await saveItems(c, id, items)
  return c.json(await docPayload(c, (await loadDoc(c, 'id', id))!))
}
staff.put('/documents/:id', module('documents'), (c) => updateDoc(c, false))
staff.patch('/documents/:id', module('documents'), (c) => updateDoc(c, true))

staff.delete('/documents/:id', module('documents'), async (c) => {
  const id = intId(c.req.param('id'))
  if (!(await c.env.DB.prepare('SELECT 1 FROM documents WHERE id = ?').bind(id).first())) return notFound(c)
  await c.env.DB.prepare('DELETE FROM documents WHERE id = ?').bind(id).run()
  return c.body(null, 204)
})

const sentRows = (logs: any[]) => logs.map((l) => ({ channel: l.channel, status: l.status, to: l.to, error: l.error }))

staff.post('/documents/:id/send', module('documents'), async (c) => {
  const d = await loadDoc(c, 'id', intId(c.req.param('id')))
  if (!d) return notFound(c)
  const b = await body(c)
  await c.env.DB.prepare("UPDATE documents SET status = CASE WHEN status = 'draft' THEN 'sent' ELSE status END, sent_at = ?, updated_at = ? WHERE id = ?")
    .bind(nowIso(), nowIso(), d.id).run()
  const fresh = (await loadDoc(c, 'id', d.id))!
  const logs = bool(b.notify, true) ? await notifyDocumentSent(c.env, forMail(fresh)) : []
  return c.json({ document: await docPayload(c, fresh), sent: sentRows(logs) })
})

staff.post('/documents/:id/set_status', module('documents'), async (c) => {
  const d = await loadDoc(c, 'id', intId(c.req.param('id')))
  if (!d) return notFound(c)
  const next = (await body(c)).status
  if (!STATUSES[d.doc_type].includes(next)) return detail(c, 'Invalid status')
  await c.env.DB.prepare('UPDATE documents SET status = ?, accepted_at = ?, updated_at = ? WHERE id = ?')
    .bind(next, next === 'accepted' ? nowIso() : null, nowIso(), d.id).run()
  return c.json(await docPayload(c, (await loadDoc(c, 'id', d.id))!))
})

async function cloneDoc(c: Ctx, doc: FullDoc, newType: string, sourceId: number | null) {
  const s = await getSettings(c) as unknown as Record<string, string>
  const same = newType === doc.doc_type
  const number = await nextNumber(c, newType)
  const row = await c.env.DB.prepare(
    `INSERT INTO documents (doc_type, number, client_id, title, issue_date, due_date, currency, discount_type, discount_value, tax_percent,
       intro, scope, timeline, terms, notes, token, source_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(newType, number, doc.client_id, doc.title, todayPk(), addDays(todayPk(), newType === 'invoice' ? 14 : 30), doc.currency,
      doc.discount_type, doc.discount_value, doc.tax_percent, same ? doc.intro : '', doc.scope, doc.timeline,
      same ? doc.terms : newType === 'invoice' ? s.invoice_terms : s.proposal_terms, doc.notes, randomToken(18), sourceId)
    .first<{ id: number }>()
  await saveItems(c, row!.id, doc.items)
  return docPayload(c, (await loadDoc(c, 'id', row!.id))!)
}

staff.post('/documents/:id/duplicate', module('documents'), async (c) => {
  const d = await loadDoc(c, 'id', intId(c.req.param('id')))
  return d ? c.json(await cloneDoc(c, d, d.doc_type, null), 201) : notFound(c)
})

staff.post('/documents/:id/convert', module('documents'), async (c) => {
  const d = await loadDoc(c, 'id', intId(c.req.param('id')))
  if (!d) return notFound(c)
  if (d.doc_type !== 'proposal') return detail(c, 'Only proposals can be converted.')
  return c.json(await cloneDoc(c, d, 'invoice', d.id), 201)
})

staff.post('/documents/:id/payments', module('payments'), async (c) => {
  const d = await loadDoc(c, 'id', intId(c.req.param('id')))
  if (!d) return notFound(c)
  if (d.doc_type !== 'invoice') return detail(c, 'Payments can only be added to invoices.')
  const b = await body(c)
  const errors: Record<string, string> = {}
  const amount = toHundredths(b.amount)
  if (amount === null) errors.amount = 'A valid number with at most 2 decimal places is required.'
  else if (amount <= 0n) errors.amount = 'Must be greater than zero.'
  const paidOn = b.paid_on === undefined || b.paid_on === '' ? todayPk() : b.paid_on
  if (!isDate(paidOn)) errors.paid_on = 'Date has wrong format. Use YYYY-MM-DD.'
  if (Object.keys(errors).length) return bad(c, errors)
  const pay = await c.env.DB.prepare('INSERT INTO payments (document_id, amount, paid_on, method, note) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .bind(d.id, dec2(amount!), paidOn, str(b.method, 40), str(b.note, 200)).first<{ id: number }>()
  if (d.status === 'draft') await c.env.DB.prepare("UPDATE documents SET status = 'sent' WHERE id = ?").bind(d.id).run()
  const fresh = (await loadDoc(c, 'id', d.id))!
  const logs = bool(b.notify, true) ? await notifyPayment(c.env, forMail(fresh), { amount: dec2(amount!), paid_on: paidOn }) : []
  void pay
  return c.json({ document: await docPayload(c, fresh), sent: sentRows(logs).map(({ to: _to, ...r }) => r) }, 201)
})

staff.get('/documents/:id/notifications', module('documents'), async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, kind, channel, recipient, status, error, created_at FROM notification_log WHERE document_id = ? ORDER BY id DESC LIMIT 50')
    .bind(intId(c.req.param('id'))).all<any>()
  return c.json(results.map(({ recipient, ...r }) => ({ ...r, to: recipient })))
})

staff.delete('/payments/:id', module('payments'), async (c) => {
  const id = intId(c.req.param('id'))
  if (!(await c.env.DB.prepare('SELECT 1 FROM payments WHERE id = ?').bind(id).first())) return notFound(c)
  await c.env.DB.prepare('DELETE FROM payments WHERE id = ?').bind(id).run()
  return c.body(null, 204)
})

// =============================================================== certificates
const credOut = (r: any) => ({
  id: r.id, code: r.code, holder_name: r.holder_name, doc_type: r.doc_type, title: r.title, duration: r.duration,
  start_date: r.start_date, end_date: r.end_date, period: r.period, issued_on: r.issued_on, status: r.status, note: r.note,
  created_at: r.created_at,
})

async function nextCode(c: Ctx, docType: string, year: number) {
  const t = TYPE_CODES[docType] ?? 'DOC'
  const prefix = `XN-${t}-${year}-`
  let highest = 0
  if (t === 'INT') {
    const s = await c.env.DB.prepare('SELECT certificate_start, certificate_start_year FROM company_settings WHERE id = 1').first<any>()
    if (year === s.certificate_start_year) highest = s.certificate_start - 1
  }
  const { results } = await c.env.DB.prepare('SELECT code FROM credentials WHERE substr(code, 1, ?) = ?').bind(prefix.length, prefix).all<{ code: string }>()
  for (const r of results) { const n = parseInt(r.code.split('-').pop() ?? '', 10); if (!Number.isNaN(n)) highest = Math.max(highest, n) }
  return `${prefix}${String(highest + 1).padStart(4, '0')}`
}

/** "3 months" style text from two dates (same rule as Credential.work_out_duration). */
function workOutDuration(start: string, end: string) {
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1
  if (days <= 0) return ''
  if (days >= 28) { const n = Math.max(1, Math.round(days / 30.44)); return `${n} month${n > 1 ? 's' : ''}` }
  const w = Math.max(1, Math.round(days / 7))
  return days < 7 ? `${days} day${days > 1 ? 's' : ''}` : `${w} week${w > 1 ? 's' : ''}`
}

function credFields(d: Record<string, any>, partial: boolean, cur?: any) {
  const errors: Record<string, string> = {}, f: Record<string, unknown> = {}
  if ('holder_name' in d || !partial) { const v = str(d.holder_name, 150); if (!v) errors.holder_name = 'This field may not be blank.'; else f.holder_name = v }
  if ('doc_type' in d) { const v = str(d.doc_type, 80); if (!v) errors.doc_type = 'This field may not be blank.'; else f.doc_type = v }
  for (const [k, max] of [['title', 200], ['duration', 60], ['period', 120], ['note', 500]] as const) if (k in d) f[k] = str(d[k], max)
  for (const k of ['start_date', 'end_date']) if (k in d) {
    if (d[k] === null || d[k] === '') f[k] = null
    else if (isDate(d[k])) f[k] = d[k]
    else errors[k] = 'Date has wrong format. Use YYYY-MM-DD.'
  }
  if ('issued_on' in d) { if (isDate(d.issued_on)) f.issued_on = d.issued_on; else errors.issued_on = 'Date has wrong format. Use YYYY-MM-DD.' }
  else if (!partial) f.issued_on = todayPk()
  if ('status' in d) { if (['valid', 'revoked'].includes(d.status)) f.status = d.status; else errors.status = 'Invalid status.' }
  const start = (f.start_date ?? cur?.start_date) as string | null, end = (f.end_date ?? cur?.end_date) as string | null
  if (start && end && end < start) errors.end_date = 'End date is before the start date.'
  if (start && end && !errors.end_date && !f.duration && !(cur?.duration) && !('duration' in d)) f.duration = workOutDuration(start, end)
  return { errors, f }
}

staff.get('/certificates/types', module('certificates'), (c) => c.json(CERT_TYPES))

staff.get('/certificates/blank', module('certificates'), async (c) => {
  const s = await getSettings(c) as unknown as Record<string, string>
  const today = todayPk()
  return c.json({ next_code: await nextCode(c, c.req.query('doc_type') || CERT_TYPES[0], Number(today.slice(0, 4))), issued_on: today,
    ceo_signature: s.ceo_signature, hr_signature: s.hr_signature })
})

staff.get('/certificates', module('certificates'), async (c) => {
  const q = (c.req.query('q') ?? '').trim()
  const stmt = q
    ? c.env.DB.prepare(`SELECT * FROM credentials WHERE holder_name LIKE ?1 ESCAPE '\\' OR code LIKE ?1 ESCAPE '\\' OR title LIKE ?1 ESCAPE '\\' ORDER BY id DESC`).bind(like(q))
    : c.env.DB.prepare('SELECT * FROM credentials ORDER BY id DESC')
  return c.json((await stmt.all()).results.map(credOut))
})

staff.post('/certificates', module('certificates'), async (c) => {
  const { errors, f } = credFields(await body(c), false)
  if (Object.keys(errors).length) return bad(c, errors)
  if (!f.doc_type) f.doc_type = CERT_TYPES[0]
  const year = Number(String(f.issued_on).slice(0, 4))
  let row: any
  for (let attempt = 0; attempt < 3 && !row; attempt++) {
    const all = { ...f, code: await nextCode(c, String(f.doc_type), year) }
    const cols = Object.keys(all)
    try {
      row = await c.env.DB.prepare(`INSERT INTO credentials (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')}) RETURNING *`).bind(...Object.values(all)).first()
    } catch (e) { if (!String(e).includes('UNIQUE') || attempt === 2) throw e }
  }
  return c.json(credOut(row), 201)
})

const getCred = (c: Ctx) => c.env.DB.prepare('SELECT * FROM credentials WHERE id = ?').bind(intId(c.req.param('id'))).first<any>()

staff.get('/certificates/:id', module('certificates'), async (c) => {
  const r = await getCred(c)
  return r ? c.json(credOut(r)) : notFound(c)
})

async function updateCred(c: Ctx, partial: boolean) {
  const cur = await getCred(c)
  if (!cur) return notFound(c)
  const { errors, f } = credFields(await body(c), partial, cur)
  if (Object.keys(errors).length) return bad(c, errors)
  const cols = Object.keys(f)
  if (cols.length) await c.env.DB.prepare(`UPDATE credentials SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(f), cur.id).run()
  return c.json(credOut(await getCred(c)))
}
staff.put('/certificates/:id', module('certificates'), (c) => updateCred(c, false))
staff.patch('/certificates/:id', module('certificates'), (c) => updateCred(c, true))

staff.delete('/certificates/:id', module('certificates'), async (c) => {
  const r = await getCred(c)
  if (!r) return notFound(c)
  await c.env.DB.prepare('DELETE FROM credentials WHERE id = ?').bind(r.id).run()
  return c.body(null, 204)
})

staff.post('/certificates/:id/toggle', module('certificates'), async (c) => {
  const r = await getCred(c)
  if (!r) return notFound(c)
  await c.env.DB.prepare('UPDATE credentials SET status = ? WHERE id = ?').bind(r.status === 'revoked' ? 'valid' : 'revoked', r.id).run()
  return c.json(credOut(await getCred(c)))
})

staff.get('/certificates/:id/printable', module('certificates'), async (c) => {
  const r = await getCred(c)
  if (!r) return notFound(c)
  const s = await getSettings(c) as unknown as Record<string, string>
  return c.json({ ...credOut(r), ceo_signature: s.ceo_signature, hr_signature: s.hr_signature })
})

// =============================================================== inbox (messages, reviews, subscribers)
const msgOut = (r: any) => ({ id: r.id, name: r.name, email: r.email, phone: r.phone, service: r.service, budget: r.budget, message: r.message, is_read: !!r.is_read, created_at: r.created_at })
const reviewOut = (r: any) => ({ id: r.id, name: r.name, role: r.role, rating: r.rating, text: r.text, approved: !!r.approved, created_at: r.created_at })

staff.get('/messages', module('inbox'), async (c) => {
  const unread = c.req.query('show') === 'unread'
  const { results } = await c.env.DB.prepare(`SELECT * FROM messages ${unread ? 'WHERE is_read = 0' : ''} ORDER BY id DESC`).all()
  return c.json(results.map(msgOut))
})
async function patchMessage(c: Ctx) {
  const id = intId(c.req.param('id'))
  const r = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first<any>()
  if (!r) return notFound(c)
  const d = await body(c)
  if ('is_read' in d) await c.env.DB.prepare('UPDATE messages SET is_read = ? WHERE id = ?').bind(bool(d.is_read, false) ? 1 : 0, id).run()
  return c.json(msgOut(await c.env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first()))
}
staff.patch('/messages/:id', module('inbox'), patchMessage)
staff.put('/messages/:id', module('inbox'), patchMessage)
staff.delete('/messages/:id', module('inbox'), async (c) => {
  const id = intId(c.req.param('id'))
  if (!(await c.env.DB.prepare('SELECT 1 FROM messages WHERE id = ?').bind(id).first())) return notFound(c)
  await c.env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(id).run()
  return c.body(null, 204)
})

staff.get('/reviews', module('inbox'), async (c) =>
  c.json((await c.env.DB.prepare('SELECT * FROM reviews ORDER BY approved, id DESC').all()).results.map(reviewOut)))
async function patchReview(c: Ctx, partial: boolean) {
  const id = intId(c.req.param('id'))
  const r = await c.env.DB.prepare('SELECT * FROM reviews WHERE id = ?').bind(id).first<any>()
  if (!r) return notFound(c)
  const d = await body(c), f: Record<string, unknown> = {}, errors: Record<string, string> = {}
  for (const [k, max] of [['name', 100], ['role', 100], ['text', 2000]] as const) if (k in d) {
    const v = str(d[k], max); if (k !== 'role' && !v) errors[k] = 'This field may not be blank.'; else f[k] = v
  }
  if ('rating' in d) { const n = Number(d.rating); if (!Number.isInteger(n) || n < 1 || n > 5) errors.rating = 'Rating must be 1 to 5.'; else f.rating = n }
  if ('approved' in d) f.approved = bool(d.approved, false) ? 1 : 0
  if (!partial) for (const k of ['name', 'text']) if (!(k in d)) errors[k] = 'This field is required.'
  if (Object.keys(errors).length) return bad(c, errors)
  const cols = Object.keys(f)
  if (cols.length) await c.env.DB.prepare(`UPDATE reviews SET ${cols.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...Object.values(f), id).run()
  return c.json(reviewOut(await c.env.DB.prepare('SELECT * FROM reviews WHERE id = ?').bind(id).first()))
}
staff.patch('/reviews/:id', module('inbox'), (c) => patchReview(c, true))
staff.put('/reviews/:id', module('inbox'), (c) => patchReview(c, false))
staff.delete('/reviews/:id', module('inbox'), async (c) => {
  const id = intId(c.req.param('id'))
  if (!(await c.env.DB.prepare('SELECT 1 FROM reviews WHERE id = ?').bind(id).first())) return notFound(c)
  await c.env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(id).run()
  return c.body(null, 204)
})

staff.get('/subscribers', module('inbox'), async (c) =>
  c.json((await c.env.DB.prepare('SELECT id, email, created_at FROM subscribers ORDER BY id DESC').all()).results))
staff.delete('/subscribers/:id', module('inbox'), async (c) => {
  const id = intId(c.req.param('id'))
  if (!(await c.env.DB.prepare('SELECT 1 FROM subscribers WHERE id = ?').bind(id).first())) return notFound(c)
  await c.env.DB.prepare('DELETE FROM subscribers WHERE id = ?').bind(id).run()
  return c.body(null, 204)
})

// =============================================================== dashboard, people, notification log
staff.get('/dashboard', module('dashboard'), async (c) => {
  const u = c.get('user')!
  const db = c.env.DB
  const data: Record<string, unknown> = { modules: {} }
  if (can(u, 'documents')) {
    const docs = (await db.prepare("SELECT * FROM documents WHERE doc_type = 'invoice' AND status NOT IN ('draft','cancelled')").all<any>()).results
    const items = (await db.prepare('SELECT document_id, qty, unit_price FROM document_items').all<any>()).results
    const pays = (await db.prepare('SELECT document_id, amount FROM payments').all<any>()).results
    const today = todayPk()
    let inv = 0n, paid = 0n, out = 0n, overdue = 0
    for (const d of docs) {
      const t = totals(d, items.filter((i) => i.document_id === d.id), pays.filter((p) => p.document_id === d.id))
      inv += t.total; paid += t.paid; out += t.balance
      if (effectiveStatus(d, t, today) === 'overdue') overdue++
    }
    const count = async (type: string, status: string) =>
      (await db.prepare('SELECT COUNT(*) AS n FROM documents WHERE doc_type = ? AND status = ?').bind(type, status).first<{ n: number }>())!.n
    data.billing = { invoiced: dec2(inv), received: dec2(paid), outstanding: dec2(out), overdue,
      proposals_open: await count('proposal', 'sent'), proposals_won: await count('proposal', 'accepted') }
    const recent = (await db.prepare('SELECT d.*, c.name AS client_name, c.company AS client_company FROM documents d JOIN clients c ON c.id = d.client_id ORDER BY d.id DESC LIMIT 6').all<any>()).results
    data.recent_documents = recent.map((d) => {
      const t = totals(d, items.filter((i) => i.document_id === d.id), pays.filter((p) => p.document_id === d.id))
      return { id: d.id, doc_type: d.doc_type, number: d.number, client: d.client_id, client_name: d.client_name, client_company: d.client_company,
        title: d.title, issue_date: d.issue_date, due_date: d.due_date, currency: d.currency, status: d.status,
        display_status: effectiveStatus(d, t, today), totals: totalsOut(t) }
    })
  }
  const n = async (sql: string) => (await db.prepare(sql).first<{ n: number }>())!.n
  if (can(u, 'inbox')) data.inbox = {
    unread: await n('SELECT COUNT(*) AS n FROM messages WHERE is_read = 0'),
    pending_reviews: await n('SELECT COUNT(*) AS n FROM reviews WHERE approved = 0'),
    subscribers: await n('SELECT COUNT(*) AS n FROM subscribers'),
  }
  if (can(u, 'projects')) data.projects = { active: 0 }
  data.my_tasks = []
  if (can(u, 'certificates')) data.certificates = await n("SELECT COUNT(*) AS n FROM credentials WHERE status = 'valid'")
  return c.json(data)
})

staff.get('/people', staffOnly, async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, first_name, last_name, email, role, job_title FROM users WHERE is_active = 1 AND role NOT IN ('client','remote','student')
      ORDER BY first_name, email`).all<any>()
  return c.json(results.map((r) => ({ id: r.id, name: `${r.first_name} ${r.last_name}`.trim() || r.email, email: r.email, role: r.role, job_title: r.job_title })))
})

staff.get('/notifications', module('notifications'), async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT l.*, d.number AS doc_number, c.name AS client_name FROM notification_log l
       LEFT JOIN documents d ON d.id = l.document_id LEFT JOIN clients c ON c.id = l.client_id ORDER BY l.id DESC LIMIT 200`).all<any>()
  return c.json(results.map((l) => ({ id: l.id, kind: l.kind, channel: l.channel, to: l.recipient, subject: l.subject, status: l.status,
    error: l.error, created_at: l.created_at, document: l.doc_number ?? '', client: l.client_name ?? '' })))
})

// Internal helper for the public routes and the cron job.
export { loadDoc, docPayload, forMail }
export type { FullDoc }
