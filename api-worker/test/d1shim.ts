// A small stand-in for Cloudflare D1 on top of Node's built-in SQLite, so the API can be tested without a Worker runtime.
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'

// Vite cannot resolve the experimental `node:sqlite` module by import, so it is loaded with require.
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')
type DatabaseSync = import('node:sqlite').DatabaseSync

class Stmt {
  private args: unknown[] = []
  constructor(private db: DatabaseSync, private sql: string) {}
  bind(...args: unknown[]) { this.args = args; return this }
  async first<T = unknown>(): Promise<T | null> { return (this.db.prepare(this.sql).get(...(this.args as any[])) as T) ?? null }
  async all<T = unknown>() { return { results: this.db.prepare(this.sql).all(...(this.args as any[])) as T[], success: true, meta: {} } }
  async run() { const r = this.db.prepare(this.sql).run(...(this.args as any[])); return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } } }
}

export function makeDb() {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  for (const f of readdirSync(new URL('../migrations/', import.meta.url)).sort())
    db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'))
  const shim = {
    prepare: (sql: string) => new Stmt(db, sql),
    batch: async (stmts: Stmt[]) => { const out = []; for (const s of stmts) out.push(await s.run()); return out },
    exec: async (sql: string) => { db.exec(sql); return { count: 1, duration: 0 } },
  }
  return { db, d1: shim as unknown as D1Database }
}
