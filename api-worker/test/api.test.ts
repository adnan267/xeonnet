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
