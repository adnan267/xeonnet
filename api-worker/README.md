# Xeon Net website API (Cloudflare Worker + D1)

Replaces the Django backend in `../backend` step by step. Same URLs and JSON as Django, so the Next.js site in `../frontend` keeps working.

## Built so far (part 1)
- `GET /api/health`
- Auth: `csrf`, `login`, `logout`, `me` (GET/PATCH), `password/change`, `password/forgot`, `password/set` (sessions in D1, CSRF cookie + `X-CSRFToken` header like Django)
- Public: `contact`, `reviews` (GET/POST), `subscribe`, `verify/<code>`, `qr/<code>.svg`
- Role table identical to `backend/accounts/permissions.py`
- Everything else under `/api/*` answers 503 "being rebuilt" until it is ported.

## Next parts
Staff endpoints for clients, documents (invoices and proposals with items and payments), certificates, reviews, subscribers, settings, notification log; the public invoice link and accept; email reminders and the daily cron; import of `keep.json` from `backend/office/management/commands/export_keep.py`.

## Notes
- Passwords: PBKDF2-SHA256 with 100,000 iterations (the most Workers allow). Django hashes cannot be reused, so staff set their password again with the reset link.
- Tests run in Node with a small D1 stand-in on `node:sqlite`: `npm test`. Typecheck: `npm run typecheck`.

## First deploy (when the Cloudflare account is ready)
1. `npx wrangler login`, then `npx wrangler d1 create xeonnet` and paste the `database_id` into `wrangler.toml`.
2. `npm run db:remote`, then `npx wrangler secret put RESEND_API_KEY`, then `npm run deploy`.
3. Route `xeonnet.site/api/*` to the Worker once the domain is active on Cloudflare.
