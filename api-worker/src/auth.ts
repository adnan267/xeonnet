import { Hono } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import type { Context, MiddlewareHandler } from 'hono'
import { hashPassword, randomToken, safeEqual, sha256Hex, verifyPassword } from './crypto'
import { sendEmail } from './notify'
import { modulesFor } from './permissions'
import { allow } from './ratelimit'
import { NON_STAFF_ROLES, type AppEnv, type User } from './types'

const SESSION_DAYS = 14
const RESET_DAYS = 3
const SESSION_COOKIE = 'sessionid'
const CSRF_COOKIE = 'csrftoken'

export const clientIp = (c: Context<AppEnv>) =>
  c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'unknown'

const secure = (c: Context<AppEnv>) => c.env.SITE_URL.startsWith('https://')

function setCsrf(c: Context<AppEnv>, value = randomToken(24)) {
  setCookie(c, CSRF_COOKIE, value, { path: '/', secure: secure(c), sameSite: 'Lax', maxAge: 60 * 60 * 24 * 365 })
}

async function startSession(c: Context<AppEnv>, userId: number) {
  const token = randomToken(32)
  const expires = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400
  await c.env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256Hex(token), userId, expires).run()
  setCookie(c, SESSION_COOKIE, token, { path: '/', httpOnly: true, secure: secure(c), sameSite: 'Lax', maxAge: SESSION_DAYS * 86400 })
  setCsrf(c)
}

/** Loads the logged-in user from the session cookie and enforces CSRF for logged-in writes (same rule as Django). */
export const sessionMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('user', null)
  const token = getCookie(c, SESSION_COOKIE)
  if (token) {
    const user = await c.env.DB.prepare(
      `SELECT u.id, u.email, u.first_name, u.last_name, u.role, u.phone, u.job_title, u.is_active
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.expires_at > ? AND u.is_active = 1`,
    ).bind(await sha256Hex(token), Math.floor(Date.now() / 1000)).first<User>()
    c.set('user', user ?? null)
    if (user && !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const cookie = getCookie(c, CSRF_COOKIE) ?? ''
      const header = c.req.header('x-csrftoken') ?? ''
      if (!cookie || !safeEqual(cookie, header)) return c.json({ detail: 'CSRF Failed: CSRF token missing or incorrect.' }, 403)
    }
  }
  await next()
}

export const requireLogin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('user')) return c.json({ detail: 'Authentication credentials were not provided.' }, 403)
  await next()
}

const displayName = (u: User) => `${u.first_name} ${u.last_name}`.trim() || u.email

export function mePayload(u: User) {
  const data: Record<string, unknown> = {
    id: u.id, email: u.email, name: displayName(u), first_name: u.first_name, last_name: u.last_name,
    role: u.role, phone: u.phone, job_title: u.job_title,
    is_client: u.role === 'client', is_remote: u.role === 'remote', is_student: u.role === 'student',
  }
  if (!NON_STAFF_ROLES.includes(u.role)) data.modules = modulesFor(u)
  return data
}

function passwordProblem(pw: string, email: string): string {
  if (pw.length < 8) return 'This password is too short. It must contain at least 8 characters.'
  if (/^\d+$/.test(pw)) return 'This password is entirely numeric.'
  if (pw.toLowerCase() === email.toLowerCase() || pw.toLowerCase() === email.split('@')[0].toLowerCase())
    return 'The password is too similar to the email address.'
  return ''
}

async function loginLimited(c: Context<AppEnv>) {
  return !(await allow(c.env.DB, `login:${clientIp(c)}`, 10, 60))
}

export const auth = new Hono<AppEnv>()

auth.get('/csrf', (c) => {
  setCsrf(c, getCookie(c, CSRF_COOKIE) || randomToken(24))
  return c.json({ ok: true })
})

auth.post('/login', async (c) => {
  if (await loginLimited(c)) return c.json({ detail: 'Request was throttled. Try again in a minute.' }, 429)
  const body = await c.req.json().catch(() => ({} as Record<string, unknown>))
  const email = String(body.email ?? '').trim().toLowerCase()
  const row = await c.env.DB.prepare('SELECT * FROM users WHERE email = ? AND is_active = 1')
    .bind(email).first<User & { password_hash: string }>()
  const ok = row && row.password_hash ? await verifyPassword(String(body.password ?? ''), row.password_hash) : false
  if (!row || !ok) return c.json({ detail: 'Incorrect email or password.' }, 400)
  await startSession(c, row.id)
  return c.json(mePayload(row))
})

auth.post('/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256Hex(token)).run()
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
  return c.json({ ok: true })
})

auth.get('/me', requireLogin, (c) => c.json(mePayload(c.get('user')!)))

auth.patch('/me', requireLogin, async (c) => {
  const u = c.get('user')!
  const body = await c.req.json().catch(() => ({} as Record<string, unknown>))
  const next = { first_name: u.first_name, last_name: u.last_name, phone: u.phone }
  for (const f of ['first_name', 'last_name', 'phone'] as const) if (f in body) next[f] = String(body[f]).slice(0, 150)
  await c.env.DB.prepare('UPDATE users SET first_name = ?, last_name = ?, phone = ? WHERE id = ?')
    .bind(next.first_name, next.last_name, next.phone, u.id).run()
  return c.json(mePayload({ ...u, ...next }))
})

auth.post('/password/change', requireLogin, async (c) => {
  const u = c.get('user')!
  const body = await c.req.json().catch(() => ({} as Record<string, unknown>))
  const row = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(u.id).first<{ password_hash: string }>()
  if (!row || !(await verifyPassword(String(body.current ?? ''), row.password_hash)))
    return c.json({ detail: 'Current password is incorrect.' }, 400)
  const next = String(body.new ?? '')
  const problem = passwordProblem(next, u.email)
  if (problem) return c.json({ detail: problem }, 400)
  await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(next), u.id).run()
  // keep this browser logged in, log every other session out
  const current = await sha256Hex(getCookie(c, SESSION_COOKIE) ?? '')
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').bind(u.id, current).run()
  return c.json({ ok: true })
})

auth.post('/password/forgot', async (c) => {
  if (await loginLimited(c)) return c.json({ detail: 'Request was throttled. Try again in a minute.' }, 429)
  const body = await c.req.json().catch(() => ({} as Record<string, unknown>))
  const email = String(body.email ?? '').trim().toLowerCase()
  const user = await c.env.DB.prepare('SELECT id, email, first_name, last_name FROM users WHERE email = ? AND is_active = 1')
    .bind(email).first<User>()
  if (user) {
    const token = randomToken(24)
    await c.env.DB.prepare('INSERT INTO password_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .bind(await sha256Hex(token), user.id, Math.floor(Date.now() / 1000) + RESET_DAYS * 86400).run()
    const link = `${c.env.SITE_URL}/set-password?uid=${user.id}&token=${token}`
    try {
      await sendEmail(c.env, user.email, 'Reset your Xeon Net password',
        `Hello ${displayName(user as User)},\n\nUse this link to choose a new password (valid for 3 days):\n${link}\n\n` +
        'If you did not ask for this, you can ignore this email.\nXeon Net')
    } catch { /* same answer either way */ }
  }
  // same answer either way, so nobody can test which emails exist
  return c.json({ ok: true })
})

auth.post('/password/set', async (c) => {
  if (await loginLimited(c)) return c.json({ detail: 'Request was throttled. Try again in a minute.' }, 429)
  const body = await c.req.json().catch(() => ({} as Record<string, unknown>))
  const bad = () => c.json({ detail: 'This link is invalid or has expired.' }, 400)
  const uid = Number(body.uid)
  const token = String(body.token ?? '')
  if (!Number.isInteger(uid) || !token) return bad()
  const hash = await sha256Hex(token)
  const t = await c.env.DB.prepare('SELECT user_id FROM password_tokens WHERE token_hash = ? AND user_id = ? AND expires_at > ?')
    .bind(hash, uid, Math.floor(Date.now() / 1000)).first<{ user_id: number }>()
  const user = t && await c.env.DB.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1').bind(uid).first<User>()
  if (!t || !user) return bad()
  const next = String(body.password ?? '')
  const problem = passwordProblem(next, user.email)
  if (problem) return c.json({ detail: problem }, 400)
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?').bind(await hashPassword(next), uid),
    c.env.DB.prepare('DELETE FROM password_tokens WHERE user_id = ?').bind(uid),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(uid),
  ])
  await startSession(c, uid)
  return c.json(mePayload(user))
})
