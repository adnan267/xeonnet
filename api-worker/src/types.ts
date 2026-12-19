export interface Env {
  DB: D1Database
  SITE_URL: string
  EMAIL_PROVIDER: string          // resend | console
  EMAIL_FROM: string
  EMAIL_REPLY_TO: string
  RESEND_API_KEY?: string
  CRON_SECRET?: string
}

export interface User {
  id: number
  email: string
  first_name: string
  last_name: string
  role: string
  phone: string
  job_title: string
  is_active: number
}

export type AppEnv = { Bindings: Env; Variables: { user: User | null } }

// People who log in but are not Xeon Net staff
export const NON_STAFF_ROLES = ['client', 'remote', 'student']
