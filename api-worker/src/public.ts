import { Hono } from 'hono'
import { clientIp } from './auth'
import { qrSvg } from './qr'
import { allow } from './ratelimit'
import { docPayload, loadDoc } from './staff'
import { NON_STAFF_ROLES } from './types'
import type { AppEnv } from './types'

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
export const publicApi = new Hono<AppEnv>()

const tooMany = (c: any) => c.json({ detail: 'Request was throttled. Try again later.' }, 429)
const limited = async (c: any) => !(await allow(c.env.DB, `public:${clientIp(c)}`, 20, 3600))
const body = (c: any) => c.req.json().catch(() => ({})) as Promise<Record<string, unknown>>

publicApi.post('/contact', async (c) => {
  if (await limited(c)) return tooMany(c)
  const d = await body(c)
  if (d.website) return c.json({ ok: true }) // honeypot
  const name = String(d.name ?? '').trim()
  const email = String(d.email ?? '').trim()
  const msg = String(d.message ?? '').trim()
  const errors: Record<string, string> = {}
  if (name.length < 2) errors.name = 'Please enter your name.'
  if (!EMAIL_RE.test(email)) errors.email = 'Please enter a valid email.'
  if (msg.length < 10) errors.message = 'Please write a little more (at least 10 characters).'
  if (Object.keys(errors).length) return c.json(errors, 400)
  await c.env.DB.prepare(
    'INSERT INTO messages (name, email, phone, service, budget, message, ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(name.slice(0, 120), email.slice(0, 160), String(d.phone ?? '').slice(0, 40), String(d.service ?? '').slice(0, 120),
    String(d.budget ?? '').slice(0, 60), msg.slice(0, 5000), clientIp(c)).run()
  return c.json({ ok: true, message: 'Thank you! We will get back to you within one working day.' })
})

const reviewRow = (r: any) => ({ id: r.id, name: r.name, role: r.role, rating: r.rating, text: r.text, approved: !!r.approved, created_at: r.created_at })

publicApi.get('/reviews', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM reviews WHERE approved = 1 ORDER BY id DESC LIMIT 60').all()
  const total = await c.env.DB.prepare('SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE approved = 1').first<{ n: number; avg: number | null }>()
  return c.json({
    reviews: results.map(reviewRow),
    count: total?.n ?? 0,
    average: total?.n ? Math.round((total.avg ?? 0) * 10) / 10 : null,
  })
})

publicApi.post('/reviews', async (c) => {
  if (await limited(c)) return tooMany(c)
  const d = await body(c)
  if (d.website) return c.json({ ok: true })
  const rating = Number.parseInt(String(d.rating ?? ''), 10) || 0
  const name = String(d.name ?? '').trim()
  const text = String(d.text ?? '').trim()
  if (name.length < 2 || rating < 1 || rating > 5 || text.length < 10)
    return c.json({ detail: 'Please add your name, a rating and at least 10 characters.' }, 400)
  await c.env.DB.prepare('INSERT INTO reviews (name, role, rating, text) VALUES (?, ?, ?, ?)')
    .bind(name.slice(0, 120), String(d.role ?? '').slice(0, 120), rating, text.slice(0, 2000)).run()
  return c.json({ ok: true, message: 'Thank you! Your review will appear after approval.' })
})

publicApi.post('/subscribe', async (c) => {
  if (await limited(c)) return tooMany(c)
  const email = String((await body(c)).email ?? '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) return c.json({ detail: 'Please enter a valid email.' }, 400)
  await c.env.DB.prepare('INSERT OR IGNORE INTO subscribers (email) VALUES (?)').bind(email.slice(0, 160)).run()
  return c.json({ ok: true, message: "You're subscribed. Thank you!" })
})

const cleanCode = (raw: string) => (raw || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40)

publicApi.get('/verify/:code', async (c) => {
  const code = cleanCode(c.req.param('code'))
  const r = await c.env.DB.prepare(
    `SELECT code, holder_name, doc_type, title, duration, start_date, end_date, period, issued_on, status, note
       FROM credentials WHERE code = ?`,
  ).bind(code).first()
  if (!r) return c.json({ found: false, code }, 404)
  return c.json({ found: true, ...r })
})

publicApi.get('/qr/:file', (c) => {
  const code = cleanCode(c.req.param('file').replace(/\.svg$/i, ''))
  return new Response(qrSvg(`${c.env.SITE_URL}/verify/${code}`), {
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=86400' },
  })
})

publicApi.get('/documents/:token', async (c) => {
  const d = await loadDoc(c, 'token', c.req.param('token'))
  const u = c.get('user')
  const isStaff = !!u && !NON_STAFF_ROLES.includes(u.role)
  if (!d || (d.status === 'draft' && !isStaff)) return c.json({ detail: 'Not found' }, 404)
  return c.json(await docPayload(c, d, 'public'))
})

publicApi.post('/documents/:token/accept', async (c) => {
  if (await limited(c)) return tooMany(c)
  const d = await loadDoc(c, 'token', c.req.param('token'))
  if (!d || d.doc_type !== 'proposal') return c.json({ detail: 'Not found.' }, 404)
  if (d.status === 'sent') {
    const now = new Date().toISOString()
    await c.env.DB.prepare("UPDATE documents SET status = 'accepted', accepted_at = ?, updated_at = ? WHERE id = ?").bind(now, now, d.id).run()
  }
  return c.json(await docPayload(c, (await loadDoc(c, 'id', d.id))!, 'public'))
})
