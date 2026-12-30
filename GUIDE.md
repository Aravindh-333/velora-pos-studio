# Menswear POS Studio: run, deploy and sell

## 1. Run it on your Windows computer

You need **Node.js 22 LTS** and **PostgreSQL 16 or newer**.

Unzip the project, open PowerShell in the new folder.

**If you already filled a `.env` file for the old project**, copy it here. The names are the same, and `npm run setup` adds the new tables to that database without deleting your bills or stock. Take a backup first.

```powershell
Copy-Item C:\path\to\menswear-pos\.env .env     # use your old folder path
npm ci
npm run setup
npm run build
npm start
```

**If this is a fresh start:**

```powershell
& "C:\Program Files\PostgreSQL\16\bin\createdb.exe" -U postgres menswear   # change 16 to your version
Copy-Item .env.example .env
notepad .env          # change every CHANGE value (letters and numbers only in passwords)
npm ci
npm run setup         # asks for YOUR vendor login and the first shop
npm run build
npm start
```

Open http://localhost:4000. Sign in with the shop code and owner login, then set your own password.

A fresh setup shows an **authenticator key** once. Add it to Google Authenticator. Your vendor console (`http://localhost:4000/#/vendor`) needs the password and the 6-digit code.

## 2. Email codes (forgot password and sign in with a code)

1. In your Google account turn on 2-step verification, then create an **App password**.
2. Add these lines to `.env` and restart the app:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=yourshop@gmail.com
SMTP_PASS=your16letterapppassword
SMTP_FROM=yourshop@gmail.com
```

3. Sign in, open **My account** and save your email. The owner can add emails for staff in **Users and logins**.

A code lasts 10 minutes, works once, and allows 5 tries. A login can ask for up to 10 codes of each kind a day. While testing on your own computer without these lines, the code is printed in the PowerShell window. A live server never prints codes.

## 3. The screens

| Menu | What it does | Who sees it |
|---|---|---|
| Welcome | Today's figures, low stock and shortcuts | Everyone (figures: owner, manager) |
| Dashboard | Sales, profit, categories, products, salesmen, payment types, busy hours, stock and attendance. Click a category slice or a salesman bar to filter | Owner, manager (profit: owner only) |
| New bill | Scan or tap products, customer, salesman, discount, cash / UPI / card / split, receipt | Owner, manager, cashier |
| Bills and returns | Find, reprint, return | Owner, manager, cashier (returns: owner, manager) |
| Customers, Gifts | Points, loyalty card, free gifts | Owner, manager, cashier |
| Products, Stock | Items, sizes, tags; goods received, damage, corrections | Owner, manager, stock keeper |
| Staff and incentives | Staff cards, monthly incentive and payout | Owner, manager (mark paid: owner) |
| Attendance | Scan card to check in and out, monthly sheet, Excel | Owner, manager, cashier (edit sheet: owner, manager) |
| Offers and WhatsApp | Poster maker, campaigns, message log | Owner, manager |
| Reports | 12 reports as CSV or Excel | Owner, manager |
| Profit and loss | Revenue, investment, expenses, profit by month | Owner |
| Users and logins, Settings | Logins, shop details, points rules, WhatsApp, audit log | Owner |
| My account | Password, email, colour theme | Everyone |

There are four colour themes (wine and marigold, bottle green, sunset, black and gold). Pick one with the dots at the top.

**Shop rules built in**

- GST per piece is automatic: 5% up to ₹2,500 before tax, 18% above. You can set another % on a product. **Ask your accountant to confirm the rates for your goods.**
- Every full ₹1,000 on a bill gives 10 points. 100 points is a gift.
- A salesman gets 1 incentive point per ₹1,000, worth ₹10. Change these in Settings.

## 4. Set up the shop counter

- **Barcode scanner:** any USB or Bluetooth scanner in keyboard mode with "Enter after scan".
- **Camera scanning:** the Camera button. It needs HTTPS (section 5) or localhost.
- **Tags:** Products > Tag > Print.
- **Staff card:** Staff and incentives > Barcode card. The same card credits a sale on New bill and marks attendance.
- **Attendance:** first scan of the day is check-in, the next one (at least 2 minutes later) is check-out.
- **Receipt printer:** set your 80 mm thermal printer as default and press Print.
- **First day:** Settings > add staff > add products with opening stock > add gifts > create logins.

## 5. Put it on the internet (deploy)

One server serves every shop you sell to. Each shop gets a shop code and a login, never the server, database or project files.

1. Rent an Ubuntu server (2 GB RAM is a reasonable start) and buy a domain. Point an `A` record, such as `pos.yourbrand.in`, to the server.
2. Install Docker with the compose plugin. Open only ports 22, 80 and 443. Use SSH keys.
3. Copy the project to the server, unzip, `cp .env.example .env`, then fill `DOMAIN`, `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `APP_SECRET` and the `SMTP_` lines.
4. Run:

```bash
docker compose up -d db
docker compose run --rm setup      # your vendor login and first shop
docker compose up -d --build
```

HTTPS certificates are automatic.

- **New customer shop:** open `https://your-domain/#/vendor` > New shop.
- **Licence ended or unpaid:** set a licence date, or press Suspend.
- **Later updates:** replace the code, then `docker compose run --rm setup` and `docker compose up -d --build`.
- **Only if the old project already runs on a server with Docker:** add `-p menswear-pos` (the old folder name) to every `docker compose` command, so it keeps using the old database.

## 6. Android app (APK)

**Simplest:** open your site in Chrome on the phone > menu > *Install app*.

**APK or Play Store** (after section 5):

1. Go to https://www.pwabuilder.com, enter your site address, choose **Android** and download the package. Pick a package name such as `in.yourbrand.pos`.
2. Keep the signing key and its passwords safe. You need them for every update.
3. Put the contents of the downloaded `assetlinks.json` into `client/public/.well-known/assetlinks.json` and rebuild. This removes the browser address bar.
4. Play Console has a one-time fee, and new personal accounts must run a closed test before going public ([Google's rule](https://support.google.com/googleplay/android-developer/answer/14151465)).

## 7. WhatsApp

**Without setup:** bills and offers open in WhatsApp one at a time and you press send. Attach the downloaded poster by hand.

**Automatic sending (Meta WhatsApp Cloud API, Meta charges for messages):**

1. At developers.facebook.com create a Business app, add WhatsApp, register a number and add billing.
2. Get templates approved, each with **one** body variable with fixed words before and after it, for example `Hello! {{1}} Thank you.` Bill and gift templates are text only. The offer template needs an image header.
3. Enter the phone number ID, access token and template names in Settings > WhatsApp.

Message only customers who agreed, and untick anyone who replies STOP.

## 8. Security

**Built in:** hashed passwords, lock after 5 wrong tries, forced change of temporary passwords, protected cookies, sign-out after 2 idle hours, request limits, role checks on the server, separation between shops inside the database, encrypted WhatsApp tokens, audit log, vendor console with authenticator code.

**What you see as vendor:** sign-ins, failed tries, IP address and device. No customer or sales data in the console. You still own the server and database, so say that in your agreement.

**What customers can see:** only the screen code every browser downloads. Server code, database and keys stay on your server. No software can be promised unhackable.

**Your part:** long unique passwords, 2-step sign-in on hosting, domain, email and GitHub, a **private** code repository, daily backup copies kept elsewhere, `APP_SECRET` kept safe, monthly updates. Before many paying shops, pay for an independent security test.

## 9. Backup and problems

The server writes a backup to `backups/` daily and keeps 30 days.

```bash
# restore (replaces current data)
docker compose stop app
docker compose exec -T db pg_restore -U postgres -d menswear --clean --if-exists < backups/FILE.dump
docker compose run --rm setup
docker compose up -d
```

| Problem | Fix |
|---|---|
| App not opening | `docker compose ps`, then `docker compose logs app --tail 100` |
| No email code arrives | Check the `SMTP_` lines, spam folder, and that the login has an email saved |
| Staff forgot password | Forgot password, or the owner resets it in Users and logins |
| Owner forgot password and has no email | Vendor console > Reset owner |
| Scanner types but nothing happens | Turn on the Enter suffix in the scanner manual |
| Camera blocked | Use HTTPS and allow camera permission |

## 10. Selling it

1. Run your own shop on it for 2 to 4 weeks and note every problem.
2. Offer 1 or 2 friendly shops a free trial.
3. Charge a setup fee plus a monthly or yearly licence.
4. Sign a written agreement: licence only, payment, support hours, who owns the data, backups and liability. Have a lawyer check it, including India's DPDP Act for customer data. Ask your accountant about GST on your service.

## 11. Code

```
shared/pricing.js          bill maths used by server and screen
server/src/schema.sql      tables and shop separation
server/src/security.js     passwords, sessions, lockout, encryption
server/src/routes/         one file per area (billing, attendance, analytics, otp, ...)
server/test/               automated tests
client/src/routes.js       the menu: one list for sidebar, tiles and permissions
client/src/pages/          one folder per menu group
client/src/components/     shared parts, charts, 3D clothing rail
client/src/styles/         colours (tokens.css), basics, layout, pages
```

`npm run format` tidies the code. `npm test` needs an **empty throwaway** database:

```powershell
$env:TEST_ADMIN_URL="postgres://postgres:PASSWORD@localhost:5432/postest"
$env:TEST_DATABASE_URL="postgres://pos_app:APP_PASSWORD@localhost:5432/postest"   # same pos_app password as .env
npm test
```

## 12. Tested, and not tested

**Tested:** 18 automated tests on a real PostgreSQL 16 (money and GST maths, points, stock, double billing, returns, gifts, roles, shop separation, email codes, attendance, dashboard, exports, lockout, vendor console). A click-through of every screen in a Chromium browser at desktop, laptop and phone sizes. An upgrade of a database made by the old project.

**Not tested, check before real use:** Windows install, Docker deployment, a physical scanner or printer, phone camera scanning, real email delivery, real WhatsApp sending, APK build.

No software is guaranteed error-free. Run it beside your present billing for the first week and keep backups.

**Not included:** offline billing, purchase orders and supplier accounts, one-step exchange (do a return, then a new bill), e-invoicing, shared stock across branches, Tamil screens.
