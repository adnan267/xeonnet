import type { Env } from './types'

export class SendError extends Error {}

/** Email through the Resend HTTP API. EMAIL_PROVIDER=console only logs (safe while testing). */
export async function sendEmail(env: Env, to: string, subject: string, text: string, html?: string): Promise<void> {
  if (env.EMAIL_PROVIDER === 'console') {
    console.log(`EMAIL to=${to} subject=${subject}\n${text}`)
    return
  }
  if (env.EMAIL_PROVIDER !== 'resend') throw new SendError(`Unknown EMAIL_PROVIDER ${env.EMAIL_PROVIDER}`)
  if (!env.RESEND_API_KEY) throw new SendError('RESEND_API_KEY is not set')
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text, html: html ?? undefined, reply_to: env.EMAIL_REPLY_TO }),
  })
  if (r.status >= 300) throw new SendError(`Resend ${r.status}: ${(await r.text()).slice(0, 300)}`)
}
