import { beforeEach, describe, expect, it } from 'vitest'
import { app } from '../src/index'
import { hashPassword } from '../src/crypto'
import { makeDb } from './d1shim'

let env: any
let raw: ReturnType<typeof makeDb>['db']

beforeEach(async () => {
  const m = makeDb()
  raw = m.db
  env = { DB: m.d1, SITE_URL: 'https://xeonnet.site', EMAIL_PROVIDER: 'console', EMAIL_FROM: 'Xeon Net <info@xeonnet.site>', EMAIL_REPLY_TO: 'info@xeonnet.site' }
  raw.prepare("INSERT INTO users (email, password_hash, first_name, role) VALUES (?, ?, 'Adnan', 'admin')")
    .run('admin@xeonnet.site', await hashPassword('correct horse 9'))
  raw.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'hr')").run('hr@xeonnet.site', await hashPassword('another pass 7'))
})

const call = (path: string, init: RequestInit & { cookies?: string } = {}) => {
  const headers = new Headers(init.headers)
  if (init.cookies) headers.set('cookie', init.cookies)
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
  return app.request(path, { ...init, headers }, env)
}
const post = (path: string, data: unknown, extra: { cookies?: string; csrf?: string } = {}) =>
  call(path, { method: 'POST', body: JSON.stringify(data), cookies: extra.cookies, headers: extra.csrf ? { 'x-csrftoken': extra.csrf } : {} })

function jar(res: Response) {
  const map: Record<string, string> = {}
  for (const line of (res.headers as any).getSetCookie() as string[]) { const [kv] = line.split(';'); const i = kv.indexOf('='); map[kv.slice(0, i)] = kv.slice(i + 1) }
  return { map, header: Object.entries(map).map(([k, v]) => `${k}=${v}`).join('; ') }
}

async function login(email = 'admin@xeonnet.site', password = 'correct horse 9') {
  const res = await post('/api/auth/login', { email, password })
  return { res, ...jar(res) }
}

describe('health and unported routes', () => {
  it('reports the database', async () => {
    const r = await call('/api/health')
    expect(r.status).toBe(200)
    expect((await r.json() as any).ok).toBe(true)
  })
  it('answers 503 for parts not rebuilt yet', async () => {
    const r = await call('/api/learn/home')
    expect(r.status).toBe(503)
  })
})

describe('auth', () => {
  it('sets a csrf cookie', async () => {
    const r = await call('/api/auth/csrf')
    expect(jar(r).map.csrftoken).toBeTruthy()
  })
  it('rejects a wrong password with the same message as Django', async () => {
    const r = await post('/api/auth/login', { email: 'admin@xeonnet.site', password: 'nope' })
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ detail: 'Incorrect email or password.' })
  })
  it('logs in, sets cookies and returns the me payload with modules', async () => {
    const { res, map } = await login()
    expect(res.status).toBe(200)
    expect(map.sessionid && map.csrftoken).toBeTruthy()
    const me: any = await res.json()
    expect(me).toMatchObject({ email: 'admin@xeonnet.site', name: 'Adnan', role: 'admin', is_client: false })
    expect(me.modules.settings).toEqual({ read: true, write: true })
  })
  it('limits modules by role', async () => {
    const { res } = await login('hr@xeonnet.site', 'another pass 7')
    const me: any = await res.json()
    expect(me.modules.certificates).toEqual({ read: true, write: true })
    expect(me.modules.clients).toEqual({ read: false, write: false })
  })
  it('is case-insensitive on email', async () => {
    expect((await login('ADMIN@xeonnet.site')).res.status).toBe(200)
  })
  it('me needs a login', async () => {
    expect((await call('/api/auth/me')).status).toBe(403)
    const { header } = await login()
    const r = await call('/api/auth/me', { cookies: header })
    expect(((await r.json()) as any).email).toBe('admin@xeonnet.site')
  })
  it('enforces csrf on logged-in writes', async () => {
    const { header, map } = await login()
    expect((await post('/api/auth/logout', {}, { cookies: header })).status).toBe(403)
    expect((await post('/api/auth/logout', {}, { cookies: header, csrf: map.csrftoken })).status).toBe(200)
    expect((await call('/api/auth/me', { cookies: header })).status).toBe(403) // session is gone
  })
  it('updates the profile', async () => {
    const { header, map } = await login()
    const r = await call('/api/auth/me', { method: 'PATCH', body: JSON.stringify({ phone: '0300', last_name: 'Q' }), cookies: header, headers: { 'x-csrftoken': map.csrftoken } })
    expect(await r.json()).toMatchObject({ phone: '0300', last_name: 'Q', name: 'Adnan Q' })
  })
  it('throttles repeated logins', async () => {
    let last = 0
    for (let i = 0; i < 12; i++) last = (await post('/api/auth/login', { email: 'x@y.z', password: 'bad' })).status
    expect(last).toBe(429)
  })
  it('changes the password and keeps only this session', async () => {
    const a = await login(); const b = await login()
    const bad = await post('/api/auth/password/change', { current: 'wrong', new: 'brand new pass 1' }, { cookies: a.header, csrf: a.map.csrftoken })
    expect(bad.status).toBe(400)
    const weak = await post('/api/auth/password/change', { current: 'correct horse 9', new: '12345678' }, { cookies: a.header, csrf: a.map.csrftoken })
    expect(((await weak.json()) as any).detail).toMatch(/numeric/)
    const ok = await post('/api/auth/password/change', { current: 'correct horse 9', new: 'brand new pass 1' }, { cookies: a.header, csrf: a.map.csrftoken })
    expect(ok.status).toBe(200)
    expect((await call('/api/auth/me', { cookies: a.header })).status).toBe(200)
    expect((await call('/api/auth/me', { cookies: b.header })).status).toBe(403)
    expect((await login('admin@xeonnet.site', 'brand new pass 1')).res.status).toBe(200)
  })
  it('forgot then set password with a single-use link', async () => {
    const logs: string[] = []; const orig = console.log; console.log = (...a: unknown[]) => { logs.push(a.join(' ')) }
    const r = await post('/api/auth/password/forgot', { email: 'admin@xeonnet.site' })
    console.log = orig
    expect(await r.json()).toEqual({ ok: true })
    const m = logs.join('\n').match(/set-password\?uid=(\d+)&token=([\w-]+)/)!
    expect(m).toBeTruthy()
    const set = await post('/api/auth/password/set', { uid: m[1], token: m[2], password: 'fresh start pass 3' })
    expect(set.status).toBe(200)
    expect(jar(set).map.sessionid).toBeTruthy()
    expect((await post('/api/auth/password/set', { uid: m[1], token: m[2], password: 'fresh start pass 4' })).status).toBe(400)
    expect((await login('admin@xeonnet.site', 'fresh start pass 3')).res.status).toBe(200)
  })
  it('gives the same answer for unknown emails', async () => {
    const r = await post('/api/auth/password/forgot', { email: 'nobody@xeonnet.site' })
    expect(await r.json()).toEqual({ ok: true })
    expect(raw.prepare('SELECT COUNT(*) n FROM password_tokens').get()).toEqual({ n: 0 })
  })
})

describe('public website', () => {
  it('validates and stores contact messages', async () => {
    const bad = await post('/api/public/contact', { name: 'A', email: 'nope', message: 'short' })
    expect(bad.status).toBe(400)
    expect(Object.keys((await bad.json()) as object)).toEqual(['name', 'email', 'message'])
    const ok = await post('/api/public/contact', { name: 'Sara', email: 's@x.com', message: 'I need a website please', service: 'Web' })
    expect(ok.status).toBe(200)
    expect(raw.prepare('SELECT name, service FROM messages').get()).toEqual({ name: 'Sara', service: 'Web' })
  })
  it('ignores the honeypot', async () => {
    await post('/api/public/contact', { name: 'Bot', email: 'b@x.com', message: 'buy now buy now', website: 'x' })
    expect(raw.prepare('SELECT COUNT(*) n FROM messages').get()).toEqual({ n: 0 })
  })
  it('shows only approved reviews with count and average', async () => {
    raw.prepare("INSERT INTO reviews (name, rating, text, approved) VALUES ('A',5,'great work here',1),('B',4,'good work here too',1),('C',1,'hidden review text',0)").run()
    const j: any = await (await call('/api/public/reviews')).json()
    expect(j.count).toBe(2); expect(j.average).toBe(4.5)
    expect(j.reviews.map((r: any) => r.name).sort()).toEqual(['A', 'B'])
    expect(j.reviews[0].approved).toBe(true)
    expect(((await (await call('/api/public/reviews')).json()) as any).reviews).toHaveLength(2)
  })
  it('stores a new review as not approved', async () => {
    const bad = await post('/api/public/reviews', { name: 'Z', rating: 9, text: 'x' })
    expect(bad.status).toBe(400)
    const ok = await post('/api/public/reviews', { name: 'Zed', rating: 5, text: 'Really happy with the work' })
    expect(ok.status).toBe(200)
    expect(raw.prepare('SELECT approved FROM reviews').get()).toEqual({ approved: 0 })
  })
  it('subscribes once per email', async () => {
    expect((await post('/api/public/subscribe', { email: 'bad' })).status).toBe(400)
    await post('/api/public/subscribe', { email: 'A@X.com' }); await post('/api/public/subscribe', { email: 'a@x.com' })
    expect(raw.prepare('SELECT COUNT(*) n FROM subscribers').get()).toEqual({ n: 1 })
  })
  it('throttles public posts', async () => {
    let last = 0
    for (let i = 0; i < 22; i++) last = (await post('/api/public/subscribe', { email: `u${i}@x.com` })).status
    expect(last).toBe(429)
  })
  it('verifies certificates, cleaning the code', async () => {
    raw.prepare("INSERT INTO credentials (code, holder_name, doc_type, issued_on, duration, period) VALUES ('XN-INT-2026-0101','Ali Khan','Internship Completion Certificate','2026-03-01','3 Months','1 Dec 2025 – 28 Feb 2026')").run()
    const r = await call('/api/public/verify/xn-int-2026-0101%20')
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ found: true, code: 'XN-INT-2026-0101', holder_name: 'Ali Khan', status: 'valid', duration: '3 Months' })
    const miss = await call('/api/public/verify/xn-int-2026-9999')
    expect(miss.status).toBe(404)
    expect(await miss.json()).toEqual({ found: false, code: 'XN-INT-2026-9999' })
  })
  it('draws a QR svg', async () => {
    const r = await call('/api/public/qr/XN-INT-2026-0101.svg')
    expect(r.headers.get('content-type')).toBe('image/svg+xml')
    const svg = await r.text()
    expect(svg).toContain('<svg'); expect(svg).toContain('#111111')
  })
})

describe('staff: clients, documents, payments', () => {
  async function admin() {
    const l = await login()
    const csrf = l.map.csrftoken
    return {
      get: (p: string) => call(p, { cookies: l.header }),
      send: (m: string, p: string, d?: unknown) => call(p, { method: m, body: d === undefined ? undefined : JSON.stringify(d), cookies: l.header, headers: { 'x-csrftoken': csrf } }),
    }
  }
  const json = async (r: Response) => r.json() as Promise<any>

  it('needs a login and the right role', async () => {
    expect((await call('/api/staff/clients')).status).toBe(403)
    const l = await login('hr@xeonnet.site', 'another pass 7')
    expect((await call('/api/staff/clients', { cookies: l.header })).status).toBe(403)
    expect((await call('/api/staff/certificates', { cookies: l.header })).status).toBe(200)
  })

  it('creates a client, an invoice with totals and number, and takes a payment', async () => {
    const a = await admin()
    const cl = await json(await a.send('POST', '/api/staff/clients', { name: 'Ali Traders', email: 'ali@example.com', country: 'pk' }))
    expect(cl.country).toBe('PK')
    expect((await a.send('POST', '/api/staff/clients', { email: 'x@y.com' })).status).toBe(400)

    const res = await a.send('POST', '/api/staff/documents', {
      doc_type: 'invoice', client: cl.id, title: 'Website', currency: 'PKR', discount_type: 'percent', discount_value: '10',
      tax_percent: '5', due_date: '2020-01-01', items: [{ description: 'Design', qty: '2', unit_price: '1000.50' }, { description: ' ', qty: '1', unit_price: '5' }],
    })
    expect(res.status).toBe(201)
    const doc = await json(res)
    expect(doc.number).toBe(`XN-INV-${new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }).slice(0, 4)}-0335`)
    expect(doc.items).toHaveLength(1)
    // 2 * 1000.50 = 2001.00; 10% off = 1800.90; 5% tax = 90.045 -> 90.05 (half up); total 1890.95
    expect(doc.totals).toMatchObject({ subtotal: '2001.00', discount: '200.10', tax: '90.05', total: '1890.95', balance: '1890.95' })
    expect(doc.status).toBe('draft')
    expect(doc.words).toBe('Rupees One Thousand Eight Hundred Ninety and Ninety Five Paisa Only')

    const sent = await json(await a.send('POST', `/api/staff/documents/${doc.id}/send`, { notify: false }))
    expect(sent.document.status).toBe('sent')
    expect(sent.document.display_status).toBe('overdue')

    const pay = await a.send('POST', `/api/staff/documents/${doc.id}/payments`, { amount: '900', method: 'Cash', notify: false })
    expect(pay.status).toBe(201)
    const afterPay = (await json(pay)).document
    expect(afterPay.totals.paid).toBe('900.00')
    expect(afterPay.totals.balance).toBe('990.95')
    expect((await a.send('POST', `/api/staff/documents/${doc.id}/payments`, { amount: '0' })).status).toBe(400)

    const full = await json(await a.send('POST', `/api/staff/documents/${doc.id}/payments`, { amount: '990.95', notify: false }))
    expect(full.document.display_status).toBe('paid')
    await a.send('DELETE', `/api/staff/payments/${full.document.payments[1].id}`)
    expect((await json(await a.get(`/api/staff/documents/${doc.id}`))).display_status).toBe('overdue')

    const list = await json(await a.get('/api/staff/documents?status=overdue&q=ali'))
    expect(list).toHaveLength(1)
    expect(list[0].client_name).toBe('Ali Traders')
    expect(await json(await a.get('/api/staff/documents?status=paid'))).toHaveLength(0)

    const dash = await json(await a.get('/api/staff/dashboard'))
    expect(dash.billing).toMatchObject({ invoiced: '1890.95', received: '900.00', outstanding: '990.95', overdue: 1 })

    // a client with documents cannot be deleted
    expect((await a.send('DELETE', `/api/staff/clients/${cl.id}`)).status).toBe(400)
    const dup = await json(await a.send('POST', `/api/staff/documents/${doc.id}/duplicate`))
    expect(dup.number.endsWith('-0336')).toBe(true)
  })

  it('converts a proposal and lets the client accept it by the public link', async () => {
    const a = await admin()
    const cl = await json(await a.send('POST', '/api/staff/clients', { name: 'Sara' }))
    const prop = await json(await a.send('POST', '/api/staff/documents', { doc_type: 'proposal', client: cl.id, items: [{ description: 'App', qty: '1', unit_price: '5000' }] }))
    expect(prop.number).toMatch(/^XN-PRO-\d{4}-0335$/)
    expect((await call(`/api/public/documents/${prop.token}`)).status).toBe(404) // draft is hidden
    await a.send('POST', `/api/staff/documents/${prop.id}/send`, { notify: false })
    const pub = await json(await call(`/api/public/documents/${prop.token}`))
    expect(pub.token).toBeUndefined()
    expect(pub.number).toBe(prop.number)
    const acc = await json(await post(`/api/public/documents/${prop.token}/accept`, {}))
    expect(acc.status).toBe('accepted')
    const inv = await json(await a.send('POST', `/api/staff/documents/${prop.id}/convert`))
    expect(inv.doc_type).toBe('invoice')
    expect(inv.source).toBe(prop.id)
    expect((await a.send('POST', `/api/staff/documents/${inv.id}/convert`)).status).toBe(400)
  })

  it('sends the email, logs it and runs reminders once a day', async () => {
    const a = await admin()
    const cl = await json(await a.send('POST', '/api/staff/clients', { name: 'Bilal', email: 'bilal@example.com' }))
    const inv = await json(await a.send('POST', '/api/staff/documents', { doc_type: 'invoice', client: cl.id, due_date: '2020-01-01', items: [{ description: 'Hosting', qty: '1', unit_price: '100' }] }))
    const sent = await json(await a.send('POST', `/api/staff/documents/${inv.id}/send`, {}))
    expect(sent.sent).toEqual([{ channel: 'email', status: 'sent', to: 'bilal@example.com', error: '' }])
    env.CRON_SECRET = 'secret1'
    expect((await call('/api/cron/daily')).status).toBe(401)
    const run = async () => json(await call('/api/cron/daily', { headers: { authorization: 'Bearer secret1' } }))
    expect((await run()).sent).toEqual({ due_soon: 0, overdue: 1 })
    expect((await run()).sent).toEqual({ due_soon: 0, overdue: 0 }) // not again on the same day
    const log = await json(await a.get('/api/staff/notifications'))
    expect(log.map((l: any) => l.kind)).toEqual(['overdue', 'invoice_sent'])
    expect(log[0].document).toBe(inv.number)
  })
})

describe('staff: certificates, settings, inbox', () => {
  it('issues certificate codes in order and toggles status', async () => {
    const l = await login()
    const h = { cookies: l.header, headers: { 'x-csrftoken': l.map.csrftoken } }
    const mk = (d: unknown) => call('/api/staff/certificates', { method: 'POST', body: JSON.stringify(d), ...h })
    const year = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' }).slice(0, 4)
    raw.prepare('UPDATE company_settings SET certificate_start_year = ?, certificate_start = 101').run(Number(year))
    const c1 = await (await mk({ holder_name: 'Hina', start_date: '2026-01-01', end_date: '2026-03-31' })).json() as any
    expect(c1.code).toBe(`XN-INT-${year}-0101`)
    expect(c1.duration).toBe('3 months')
    const c2 = await (await mk({ holder_name: 'Omar', doc_type: 'Experience Letter' })).json() as any
    expect(c2.code).toBe(`XN-EXP-${year}-0001`)
    expect((await mk({ holder_name: 'X', start_date: '2026-05-01', end_date: '2026-04-01' })).status).toBe(400)
    const t = await (await call(`/api/staff/certificates/${c1.id}/toggle`, { method: 'POST', ...h })).json() as any
    expect(t.status).toBe('revoked')
    const v = await call(`/api/public/verify/${c1.code}`)
    expect(v.status).toBe(200)
    const blank = await (await call('/api/staff/certificates/blank', { cookies: l.header })).json() as any
    expect(blank.next_code).toBe(`XN-INT-${year}-0102`)
  })

  it('reads and updates settings, and rejects a bad signature', async () => {
    const l = await login()
    const h = { cookies: l.header, headers: { 'x-csrftoken': l.map.csrftoken } }
    const put = (d: unknown) => call('/api/staff/settings', { method: 'PUT', body: JSON.stringify(d), ...h })
    expect((await put({ ceo_signature: 'javascript:alert(1)' })).status).toBe(400)
    const s = await (await put({ bank_name: 'HBL', email_enabled: false, invoice_start: 400 })).json() as any
    expect(s).toMatchObject({ bank_name: 'HBL', email_enabled: false, invoice_start: 400, providers: { email: 'console' } })
    expect((await call('/api/staff/settings', { cookies: (await login('hr@xeonnet.site', 'another pass 7')).header })).status).toBe(403)
  })

  it('manages messages, reviews and subscribers', async () => {
    const l = await login()
    const h = { cookies: l.header, headers: { 'x-csrftoken': l.map.csrftoken } }
    await post('/api/public/contact', { name: 'Zed', email: 'z@example.com', message: 'Hello there, I need a website.' })
    await post('/api/public/subscribe', { email: 'sub@example.com' })
    const msgs = await (await call('/api/staff/messages?show=unread', { cookies: l.header })).json() as any[]
    expect(msgs).toHaveLength(1)
    await call(`/api/staff/messages/${msgs[0].id}`, { method: 'PATCH', body: JSON.stringify({ is_read: true }), ...h })
    expect(await (await call('/api/staff/messages?show=unread', { cookies: l.header })).json()).toHaveLength(0)
    const dash = await (await call('/api/staff/dashboard', { cookies: l.header })).json() as any
    expect(dash.inbox).toEqual({ unread: 0, pending_reviews: 0, subscribers: 1 })
    const subs = await (await call('/api/staff/subscribers', { cookies: l.header })).json() as any[]
    expect((await call(`/api/staff/subscribers/${subs[0].id}`, { method: 'DELETE', ...h })).status).toBe(204)
  })
})

describe('keep.json import', () => {
  it('loads the exported data and the site works on it', async () => {
    const { execFileSync } = await import('node:child_process')
    const { readFileSync, existsSync } = await import('node:fs')
    if (!existsSync('test/fixtures/keep.sample.json')) return
    execFileSync('node', ['scripts/import-keep.mjs', 'test/fixtures/keep.sample.json', '/tmp/keep-test.sql'])
    raw.exec(readFileSync('/tmp/keep-test.sql', 'utf8'))
    const pub = await (await call('/api/public/documents/tok2')).json() as any
    expect(pub.totals).toMatchObject({ total: '5000.00', paid: '2000.00', balance: '3000.00' })
    expect(pub.terms).toBe('')
    const v = await call('/api/public/verify/XN-INT-2026-0101')
    expect(v.status).toBe(200)
    // next number continues after the imported ones, ids continue too
    const l = await login()
    const r = await call('/api/staff/documents', { method: 'POST', cookies: l.header, headers: { 'x-csrftoken': l.map.csrftoken },
      body: JSON.stringify({ doc_type: 'invoice', client: 7, items: [{ description: 'x', qty: '1', unit_price: '1' }] }) })
    const d = await r.json() as any
    expect(d.number).toBe('XN-INV-2026-0337')
    expect(d.id).toBe(11)
    expect(raw.prepare("SELECT email, password_hash FROM users WHERE id = 3").get()).toEqual({ email: 'boss@xeonnet.site', password_hash: '' })
    expect(raw.prepare('SELECT bank_name FROM company_settings').get()).toEqual({ bank_name: 'HBL' })
  })
})
