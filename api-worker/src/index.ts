import { Hono } from 'hono'
import { auth, sessionMiddleware } from './auth'
import { publicApi } from './public'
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

// Parts of the old Django API that are not rebuilt yet answer clearly instead of failing oddly.
app.all('/api/*', (c) => c.json({ detail: 'This part of the website is being rebuilt and is not available yet.' }, 503))

export default { fetch: app.fetch }
