# Xeon Net Admin — Flutter app

Staff app for **xeonnet.site**. It talks to the same Django API as the website's staff panel
(`https://xeonnet.site/api/...`), so every change shows up on the website straight away.

## What's inside

| Tab | What you can do |
|---|---|
| **Home** | Outstanding balance, received, overdue invoices, open/won proposals, unread messages, reviews, projects, remote work, course fees, your tasks, recent documents |
| **Billing** | Invoices & proposals — search, filter (draft / unpaid / part paid / overdue / paid), create & edit with items, discount and tax, send (email/SMS), add / remove payments, cancel, duplicate, proposal → invoice, WhatsApp the client link, open the PDF |
| **Clients** | Search, add, edit, call / WhatsApp / email, client's documents and projects, invite to the client portal |
| **Work** | Projects (status, progress, team, updates) and tasks — tap the circle to move a task: To do → In progress → Done |
| **More** | Inbox (website messages), reviews (approve for the website), certificates (issue, share verification link, revoke), course fee checks, remote work reviews, withdrawals, team, profile & password |

Tabs and buttons follow the staff member's role (Admin, Sales, Accounts, HR, Team member) — the same rules as the website.

## Get the APK (no Flutter on your computer needed)

1. Upload the `admin_app/` folder and `.github/workflows/admin-app-apk.yml` to the **v2** branch on GitHub.
2. GitHub → **Actions** → **Admin app (Flutter) APK** runs automatically (or press **Run workflow**).
3. When it is green, open **https://github.com/adnan267/xeonnet/releases/tag/admin-app** on your phone, download `XeonNet-Admin.apk` and install it (allow "Install unknown apps" once).

## Run on your computer (optional)

```bash
cd admin_app
flutter create --org site.xeonnet --project-name xeonnet_admin --platforms android,ios .
flutter pub get
dart run flutter_launcher_icons
flutter run                                              # uses https://xeonnet.site
flutter run --dart-define=API_BASE=http://10.0.2.2:3000  # local website on the Android emulator
```

The server address can also be changed on the login screen (tap the address under the Sign in button).

## Files

```
lib/main.dart          app start, light/dark theme, login gate
lib/api.dart           API calls (Bearer token), error messages
lib/session.dart       login / logout, token in secure storage, role permissions
lib/screens/           dashboard, documents, clients, projects, inbox, certificates, learning, remote, more
lib/widgets.dart       shared UI (lists, tiles, chips, dialogs, WhatsApp / call / email)
```

For Google Play / App Store builds, add your signing keys (Play: `android/key.properties`; iPhone: build on a Mac with Xcode).
