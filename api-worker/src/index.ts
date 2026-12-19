import { Hono } from 'hono'
import { auth, sessionMiddleware } from './auth'
import { publicApi } from './public'
import { staff, forMail, loadDoc } from './staff'
import { runReminders } from './service'
import type { AppEnv } from './types'

export const app = new Hono<AppEnv>()

app.use('/api/*', sessionMiddleware)

app.get('/api/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1').first()
    return c.json({ ok: true, database: 'ok (d1)', problems: [] })
  } catch (e) {
    return c.json({ ok: false, database: String(e), problems: [] }, 500)
  }
})

app.route('/api/auth', auth)
app.route('/api/public', publicApi)
app.route('/api/staff', staff)

// Same endpoint as the old Vercel cron, protected by CRON_SECRET, for manual runs.
app.get('/api/cron/daily', async (c) => {
  const expected = c.env.CRON_SECRET
  const got = (c.req.header('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!expected || got !== expected) return c.json({ detail: 'Unauthorized' }, 401)
  return c.json({ ok: true, sent: await reminders(c.env) })
})

// Parts of the old Django API that are not rebuilt yet answer clearly instead of failing oddly.
app.all('/api/*', (c) => c.json({ detail: 'This part of the website is being rebuilt and is not available yet.' }, 503))

// Daily cron trigger (see wrangler.toml): due-soon and overdue invoice reminders.
async function reminders(env: AppEnv['Bindings']) {
  const ctx = { env } as any
  const ids = (await env.DB.prepare("SELECT id FROM documents WHERE doc_type = 'invoice' AND status = 'sent' AND due_date IS NOT NULL").all<{ id: number }>()).results
  return runReminders(env, async () => {
    const out = []
    for (const { id } of ids) { const d = await loadDoc(ctx, 'id', id); if (d) out.push(forMail(d)) }
    return out
  })
}

export default {
  fetch: app.fetch,
  scheduled: (_e: unknown, env: AppEnv['Bindings'], ctx: { waitUntil(p: Promise<unknown>): void }) => ctx.waitUntil(reminders(env)),
}
