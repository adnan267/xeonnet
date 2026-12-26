// Turns keep.json (from `manage.py export_keep`) into keep.sql for the new D1 database.
//   node scripts/import-keep.mjs keep.json keep.sql
//   npx wrangler d1 execute xeonnet --remote --file=keep.sql
// Run it once, on an EMPTY database (right after the migrations). Ids are kept, so invoice links,
// certificate codes and verify pages keep working. Staff get no password: use "Forgot password" once.
import { readFileSync, writeFileSync } from 'node:fs'

const [, , inPath = 'keep.json', outPath = 'keep.sql'] = process.argv
const data = JSON.parse(readFileSync(inPath, 'utf8'))

const q = (v) => {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'boolean') return v ? '1' : '0'
  if (typeof v === 'number') return String(v)
  return `'${String(v).replace(/'/g, "''")}'`
}
const out = ['-- generated from ' + inPath, 'PRAGMA defer_foreign_keys = on;']
const insert = (table, cols, rows, map = (r) => r) => {
  for (const raw of rows) {
    const r = map(raw)
    out.push(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => q(r[c])).join(', ')});`)
  }
}
const money = (v) => (v === null || v === undefined || v === '' ? v : Number(v).toFixed(2))

// company settings: the migration already inserted row id=1, so update it
const s = data.company_settings ?? {}
const sCols = ['bank_name', 'account_title', 'account_number', 'iban', 'other_payment', 'invoice_start', 'proposal_start',
  'certificate_start', 'certificate_start_year', 'ceo_signature', 'hr_signature', 'email_enabled', 'sms_enabled',
  'remind_days_before', 'overdue_repeat_days', 'proposal_terms', 'invoice_terms'].filter((c) => c in s)
if (sCols.length) out.push(`UPDATE company_settings SET ${sCols.map((c) => `${c} = ${q(s[c])}`).join(', ')} WHERE id = 1;`)

insert('users', ['id', 'email', 'password_hash', 'first_name', 'last_name', 'role', 'phone', 'job_title', 'is_active', 'created_at'],
  data.staff_users ?? [], (u) => ({ ...u, email: String(u.email).toLowerCase(), password_hash: '', created_at: u.date_joined ?? new Date().toISOString() }))
insert('clients', ['id', 'name', 'company', 'email', 'phone', 'country', 'address', 'notes', 'notify_email', 'notify_sms', 'created_at'], data.clients ?? [])
insert('documents', ['id', 'doc_type', 'number', 'client_id', 'title', 'issue_date', 'due_date', 'currency', 'discount_type', 'discount_value',
  'tax_percent', 'status', 'intro', 'scope', 'timeline', 'terms', 'notes', 'token', 'sent_at', 'accepted_at', 'created_at', 'updated_at'],
  data.documents ?? [], (d) => ({ ...d, discount_value: money(d.discount_value) ?? '0.00', tax_percent: money(d.tax_percent) ?? '0.00' }))
for (const d of data.documents ?? []) if (d.source_id) out.push(`UPDATE documents SET source_id = ${Number(d.source_id)} WHERE id = ${Number(d.id)};`)
insert('document_items', ['id', 'document_id', 'position', 'description', 'qty', 'unit_price'], data.document_items ?? [],
  (i) => ({ ...i, qty: money(i.qty), unit_price: money(i.unit_price) }))
insert('payments', ['id', 'document_id', 'amount', 'paid_on', 'method', 'note', 'created_at'], data.payments ?? [], (p) => ({ ...p, amount: money(p.amount) }))
insert('credentials', ['id', 'code', 'holder_name', 'doc_type', 'title', 'period', 'duration', 'start_date', 'end_date', 'issued_on', 'status', 'note', 'created_at'],
  data.credentials ?? [])

// keep AUTOINCREMENT counters ahead of the imported ids
for (const t of ['users', 'clients', 'documents', 'document_items', 'payments', 'credentials'])
  out.push(`INSERT OR REPLACE INTO sqlite_sequence (name, seq) SELECT '${t}', COALESCE(MAX(id), 0) FROM ${t};`)

writeFileSync(outPath, out.join('\n') + '\n')
console.log(`Wrote ${outPath}: ` + ['staff_users', 'clients', 'documents', 'document_items', 'payments', 'credentials']
  .map((k) => `${k} ${(data[k] ?? []).length}`).join(', '))
