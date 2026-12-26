# Staging test list (new Cloudflare site)

Run on the workers.dev / staging address BEFORE changing any DNS. Tick each line.

## Public site
- [ ] Home, About, Services, Portfolio, Brands, Clients, Team, Software, Privacy open with no errors
- [ ] Courses and Careers show "Coming soon" (expected for now)
- [ ] Contact form sends; message appears in /staff/inbox
- [ ] Reviews: submit one; approve it in /staff/inbox; it shows on /reviews
- [ ] Subscribe box works; email appears in staff inbox subscribers
- [ ] /verify: every kept certificate code verifies; a wrong code says not found; a revoked one says revoked
- [ ] Certificate QR image loads for each kept certificate (`/api/public/qr/<code>.svg`)
- [ ] Old invoice link `/d/<token>` opens for each kept invoice (totals match the old site)

## Staff panel (/staff)
- [ ] Login with admin email; wrong password is refused; 11 quick tries get "throttled"
- [ ] "Forgot password" email arrives and the link sets a new password
- [ ] Dashboard numbers match the old site (invoiced, received, outstanding)
- [ ] Create client; create proposal; send (email arrives with link); client opens link and accepts; status becomes accepted
- [ ] Convert proposal to invoice; add part payment; add full payment; status becomes paid; delete a payment
- [ ] Invoice PDF/print page looks right (bank lines, amount in words)
- [ ] Issue a new certificate: code continues after the last kept one; print page shows both signatures
- [ ] Settings: change a bank line and save; upload signature
- [ ] Notifications page lists the emails above
- [ ] Daily reminder: call `/api/cron/daily` with the CRON_SECRET; an overdue invoice gets one email, not two

## Before cutover
- [ ] Resend domain verified (SPF/DKIM records in Cloudflare DNS)
- [ ] MX / mail records copied exactly (info@ mail keeps working)
- [ ] Old Vercel project and old database left running for 7-14 days
