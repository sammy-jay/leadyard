# Leadyard

Find leads, write to them on email, WhatsApp, TikTok, Instagram and phone, and follow them until they buy.

Built with [Next.js](https://nextjs.org) (App Router), TypeScript and MongoDB.

## Start

Needs Node 24 or newer.

```bash
pnpm install
npm run dev    # http://localhost:4000
```

Create an account and you start with an empty workspace. Nothing in it is made up. The first start downloads MongoDB, which can take a few minutes.

| Command                                    | What it does                                                        |
| ------------------------------------------ | ------------------------------------------------------------------- |
| `npm run dev`                              | Runs everything and reloads on changes                              |
| `npm run build`, then `npm start`          | Runs the production version                                         |
| `npm run db:check`                         | Says whether the database answers, and what is in it                |
| `npm test`                                 | All tests. Run `npm run build` first. The browser tests need Chrome |
| `npm run mail:test -- you@your-domain.com` | Checks the email settings and sends one message                     |
| `npm run typecheck`                        | Checks types                                                        |
| `npm run format`                           | Formats the code                                                    |

## Pages

| Address                                                                     | What is there                                                                         |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `/`                                                                         | Landing page. The app inside it is the real one, on sample leads in the visitor's tab |
| `/how-it-works`, `/pricing`, `/contact`, `/remove-me`, `/privacy`, `/terms` | Public pages                                                                          |
| `/signup`, `/login`, `/reset`, `/verify`                                    | Getting in                                                                            |
| `/home` and the rest                                                        | The app                                                                               |
| `/admin`                                                                    | Your own pages, to manage everyone who uses Leadyard                                  |

A new account types a six-digit code from an email before it can do anything. Until email is set up, the code is shown on the screen when `APP_URL` is on localhost. Anywhere else it is only written to `data/outbox`, so set up email before you go live.

On a phone, tables become lists, filters and details open over the page, and an automation is a list of steps in place of the canvas. Those rules are in `src/phone.css`.

## Database

Everything is kept in MongoDB. Set `MONGODB_URI` in `.env` to use your own:

1. Make a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under "Database Access", add a user with a password. Under "Network Access", add the address of your server.
3. Copy the connection string and put the name of the database at the end: `mongodb+srv://user:password@cluster.mongodb.net/leadyard`. Characters such as `@` or `/` in the password must be written as `%40` or `%2F`.

Leave it empty and Leadyard runs its own MongoDB on this computer, with the data in `data/mongo`. That is meant for one computer, not for hosting.

To see whether it is connected, run `npm run db:check`, or look at "Where your work is saved" under Settings, You and your business. That line is only there on your own computer. The server also says it when it starts, and `/healthz` answers `{"ok":true,"database":"connected"}`.

How it works, so there are no surprises:

- When it starts, the server reads the database into memory and works from there. Every change is written to MongoDB before the person gets an answer.
- Changes made straight in MongoDB, for example on the Atlas website, show up in the app within a moment. If the same record changes in the app at the same time, the app wins. MongoDB needs to be a replica set for this, which Atlas always is.
- **Only one server can use a database.** A second one waits, and takes over when the first stops.
- When MongoDB cannot be reached, people can still look around, but changes are refused until it is back.
- Accounts from the older `data/leadyard.db` are copied over the first time. The demo account is left out, and the old file is not changed.

## Email

Codes, password resets, invitations and alerts are sent through any SMTP provider. Set these in `.env`:

| Setting                  | Example                              |
| ------------------------ | ------------------------------------ |
| `SMTP_HOST`              | `smtp.gmail.com`                     |
| `SMTP_PORT`              | `587`, or `465`                      |
| `SMTP_USER`, `SMTP_PASS` | What your provider shows             |
| `MAIL_FROM`              | `"Leadyard <hello@your-domain.com>"` |

Gmail needs an [app password](https://support.google.com/accounts/answer/185833), not your normal one. Then run `npm run mail:test -- you@your-domain.com`. If the message lands in spam, set up SPF and DKIM for your domain with your provider.

Customers connect their own mailbox under Settings, Connected apps. Messages to leads go out from there.

## Finding leads

The search page is empty until someone searches. The last 50 searches of a business are kept, so opening one again costs nothing.

| Kind of lead                 | Comes from                                | Needs            | Costs the customer                    |
| ---------------------------- | ----------------------------------------- | ---------------- | ------------------------------------- |
| Local businesses             | [Overture Maps](https://overturemaps.org) | Nothing          | Free to search, 1 credit for an email |
| People and their work emails | [Hunter](https://hunter.io/api-keys)      | `HUNTER_API_KEY` | 1 credit for each new person          |
| Companies                    | Hunter                                    | `HUNTER_API_KEY` | Free to search, 1 credit for an email |
| Social profiles              | [Apify](https://console.apify.com)        | `APIFY_TOKEN`    | Free to search, 1 credit for an email |
| Contacts on websites         | The websites themselves                   | Nothing          | Free                                  |

A phone number costs 8 credits. A tab whose key is missing says that it is not switched on.

- Local businesses cover the cities and kinds of business in `shared/places.ts`. Add a line there to cover more. The first search in a city downloads its listings to `data/places`, which can take up to half a minute. After that it takes about a second.
- **Hunter:** each person costs you one Hunter credit. Their terms ask for written permission before you build a similar service on their data, so write to them first.
- **Google Places and Apollo** are built in but should stay off. Their normal terms do not allow you to keep or sell what they return.

Customers can also paste a list or drop a CSV file. Names that come with an email address or phone number are saved as they are, for free.

## Plans

| Plan    | Naira a month | US dollars a month | Credits        | People   | Automations on at once | AI phone calls | API and webhooks |
| ------- | ------------- | ------------------ | -------------- | -------- | ---------------------- | -------------- | ---------------- |
| Free    | 0             | 0                  | 200 once       | 1        | 2                      | No             | No               |
| Starter | ₦25,000       | $29                | 500 a month    | 1        | 5                      | No             | No               |
| Growth  | ₦75,000       | $79                | 2,000 a month  | 5        | No limit               | Yes            | No               |
| Agency  | ₦250,000      | $249               | 10,000 a month | No limit | No limit               | Yes            | Yes              |

Extra credits: 500 for ₦30,000 or $35, 2,000 for ₦90,000 or $99, 10,000 for ₦290,000 or $299.

Change prices in `shared/plans.ts`, or in `.env` with `PLAN_PRICES_NGN`, `PLAN_PRICES_USD`, `PACK_PRICES_NGN` and `PACK_PRICES_USD`. They show on the Pricing page, on the customer's Billing page and in the admin.

**Naira is paid through Paystack and dollars through Stripe.** The customer picks the currency, and a plan renews in the currency it was bought in. Stripe does not open accounts for businesses registered in Nigeria. Without a company in a [country that Stripe supports](https://stripe.com/global), ask Paystack to switch on dollar payments for you and set `PAYSTACK_USD=on`.

A bigger plan starts when Paystack or Stripe confirms the payment, and a smaller one on the next billing date. The saved card is charged each month. If that fails, it is tried again on the next three days, and then the workspace moves to Free. Unused credits stay. In test mode, while a currency has no key, choosing a plan is free.

## Admin pages

`/admin` is for you, the owner of Leadyard. Set `ADMIN_EMAILS` in `.env` to the email address you log in with, restart the server, and an Admin item appears in your menu. Separate more addresses with commas. For everybody else the page does not exist.

The admin pages ask for your password once more, or for a code if you use two-step sign-in, and stay open for 12 hours. Turn on two-step sign-in: these pages reach every account.

| Page      | What you can do there                                                                                       |
| --------- | ----------------------------------------------------------------------------------------------------------- |
| Overview  | See revenue, new and active customers, credits used, and what needs you                                     |
| Customers | Open a business to change its credits or plan, pause it, turn off its automations, keep a note or delete it |
| Users     | Confirm an email, send a password link, sign someone out, turn off a lost two-step sign-in, block or delete |
| Payments  | See and download every payment, ask Paystack or Stripe about one that got stuck, mark one as refunded       |
| Credits   | See who uses the most, what for, who is almost out, and how many AI tokens each customer costs you          |
| API keys  | See which keys are in use and turn one off. The full key is never shown                                     |
| Messages  | Answer what people write on the Contact page, and decide on removal requests                                |
| System    | See whether the database, email and other services work, and send a test email                              |
| Admin log | See who changed what, when and why                                                                          |

- If someone pays you outside Leadyard, for example by bank transfer, enter the amount when you change their credits or plan. It then counts as revenue.
- "Mark refunded" only corrects your figures. Send the money back in your Paystack or Stripe dashboard, or the way you received it.
- Nobody in a paused business can use Leadyard. Its automations stop, its API keys do not work and its card is not charged. Everything is kept, and messages that come in are still saved.
- AI tokens and "last seen" are counted from the day this version first runs.

## Being removed

Someone who fills in `/remove-me` gets an email with a link. If their address matches the record, or belongs to the same company, the record is deleted from every workspace at once. If not, `SUPPORT_EMAIL` gets a link to check and approve it. Only a scrambled form of the address is kept, to stop it from coming back.

## Settings

Copy `.env.example` to `.env`. Every setting is explained there. Nothing is required on your own computer.

For AI, set credentials:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

After `ant auth login`, also set `AI=on`. The default model, Claude Opus 5.6, needs 30-day data retention on your Anthropic organization. Requests use server-side fallbacks, so a refused request can be answered by another Claude model.

## What is real and what is not

- **Only the sample on the landing page is made up.** It runs in the visitor's tab and never touches your database.
- **Test mode sends nothing.** It is off unless you set `TEST_MODE=on`. Messages are then recorded and marked, and "Try it" under Settings, Connected apps, writes as a pretend customer.
- **Without AI credentials**, reading replies, writing and the builder use built-in rules.

| Service                       | Used for                                             | Needs                                        | Checked against the real service                                            |
| ----------------------------- | ---------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------------------------- |
| Overture Maps                 | Local businesses                                     | Nothing                                      | Yes                                                                         |
| OpenStreetMap                 | Local businesses, when Overture Maps does not answer | Nothing                                      | Yes                                                                         |
| MongoDB                       | Everything that is kept                              | `MONGODB_URI`, or nothing                    | Yes, against a local MongoDB 8. Atlas only for reading                      |
| Any SMTP provider             | Leadyard's own email                                 | `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`        | No, only against a local mail server                                        |
| Any mailbox (SMTP and IMAP)   | Email                                                | An app password                              | No, only against local mail servers                                         |
| Google                        | Sign-in, Gmail, Calendar, Sheets                     | OAuth client                                 | No                                                                          |
| WhatsApp Cloud API, Instagram | Messages                                             | Meta app, tokens                             | No                                                                          |
| TikTok Business Messaging     | Messages                                             | Approved partner access                      | No. Written without access to its documentation, so check the adapter first |
| Vapi                          | AI phone calls                                       | Key and phone number                         | No                                                                          |
| Hunter                        | People, companies, work emails                       | `HUNTER_API_KEY`                             | No, only against a stand-in                                                 |
| Apify                         | Social profiles                                      | `APIFY_TOKEN`                                | No                                                                          |
| Paystack                      | Payments in naira                                    | `PAYSTACK_SECRET_KEY`                        | No, only against a stand-in                                                 |
| Stripe                        | Payments in dollars                                  | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | No, only against a stand-in                                                 |
| Claude API                    | AI                                                   | Credentials                                  | No                                                                          |

A business that has no website in the listings is shown as "No website". It may still have one, so check before writing to it about that.

Until `PAYSTACK_SECRET_KEY` or `STRIPE_SECRET_KEY` is set, the Billing page says that paying is not open yet. In test mode credits can be added for free.

## Webhook addresses

| Provider         | Address            | Secret                                    |
| ---------------- | ------------------ | ----------------------------------------- |
| Meta (WhatsApp)  | `/hooks/whatsapp`  | `META_APP_SECRET`, `WEBHOOK_VERIFY_TOKEN` |
| Meta (Instagram) | `/hooks/instagram` | The same                                  |
| TikTok           | `/hooks/tiktok`    | `TIKTOK_APP_SECRET`                       |
| Vapi             | `/hooks/vapi`      | `VAPI_WEBHOOK_SECRET`                     |
| Paystack         | `/hooks/paystack`  | `PAYSTACK_SECRET_KEY`                     |
| Stripe           | `/hooks/stripe`    | `STRIPE_WEBHOOK_SECRET`                   |

## API for your customers

Create a key under Settings, API and webhooks, and send it as `Authorization: Bearer ly_live_…`. The limit is 300 requests a minute.

| Request                            | What it does                                                                                                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/leads?limit=100&offset=0` | Saved leads. Contact details appear only when they were paid for                                                                                                                                   |
| `POST /v1/leads`                   | Adds one lead or a list of up to 500: `{"name", "email", "phone", "company", "title", "city", "industry", "website", "list", "opt_in"}`. Only `name` is required. Known people are not added twice |
| `POST /v1/signals`                 | `{"email" or "id", "signal": "Visited our site"}`                                                                                                                                                  |
| `GET /v1/automations`              | Names, ids and whether they are on                                                                                                                                                                 |
| `POST /v1/automations/:id/start`   | `{"leads": ["id"]}`                                                                                                                                                                                |

`opt_in: true` means the person agreed to WhatsApp messages and calls. Without it, or a message from them first, Leadyard refuses both.

Events go to the address set on the same page. Check `X-Leadyard-Signature`: it is `sha256=` followed by the HMAC-SHA256 of the raw body, made with the secret that `GET /v1/webhook` returns.

The website form of each workspace is at `/f/<form key>`. It can be shown in a frame, or your own form can post `name`, `email`, `phone`, `message`, `form` and `consent` to it.

## Running it for real

1. Set `APP_URL` (https), `APP_SECRET`, `MONGODB_URI`, the SMTP settings, `MAIL_FROM`, `SUPPORT_EMAIL`, the payment keys and the company details. The server lists what is missing when it starts. Have a lawyer check Privacy and Terms.
2. Run `pnpm install`, `npm run build` and `npm start` behind a proxy that handles https. Set `TRUST_PROXY=on`. Any host that keeps one Node server running will do, such as Railway, Render, Fly.io or your own server. For Vercel, see below.
3. Switch on backups in Atlas, and keep `APP_SECRET` somewhere safe. Without it, connected accounts cannot be read.

One server that is always on keeps the database for itself. Servers that share a database take turns instead: that is how Leadyard runs on Vercel, see `server/share.ts`. Once a database was used from Vercel, every other server that opens it takes turns too, so you can still run Leadyard on your own computer.

### On Vercel

1. In MongoDB Atlas, under **Network Access**, allow `0.0.0.0/0`. Vercel has no fixed address, so the long password in `MONGODB_URI` is what protects the database.
2. In the Vercel project, under **Settings**, **Environment Variables**, set `MONGODB_URI`, `APP_SECRET` (the same as before if the database already has accounts in it), `ADMIN_EMAILS`, the SMTP settings with port 587 or 465, and the keys from `.env.example` that you have. `PORT`, `DATA_DIR` and `TRUST_PROXY` are not needed. With a domain of your own, set `APP_URL` to it.
3. Deploy, then open `/healthz`. It says `"database":"connected"`, or what is missing.
4. Automations, incoming email and renewals run while somebody uses Leadyard, and once a day by themselves. To have them run all the time, let a service such as cron-job.org open `/api/cron` every minute. On Vercel Pro you can change the schedule in `vercel.json` to `* * * * *` instead.

Choose the function region that is closest to your Atlas cluster (**Settings**, **Functions**). Without SMTP, emails such as sign-up codes are only written to the Vercel log. A change made by hand on the Atlas website is seen when a new server starts.

### On Render

[render.yaml](render.yaml) describes the server: always on, with a small disk. Render bills for both.

1. In MongoDB Atlas, switch on backups. If you use Leadyard on your own computer as well, give that copy a database of its own, for example `/leadyard-dev` at the end of its `MONGODB_URI`. Only one server can use a database.
2. In the Render dashboard choose **New**, **Blueprint**, and this repository. Fill in the values it asks for. Take the same `APP_SECRET` as before if the database already has accounts in it. Leave a key empty if you do not have it yet.
3. Open the service, **Connect**, **Outbound**, and add those address ranges in Atlas under **Network Access**. Then deploy again.
4. Open `/healthz` at the new address. It says `"database":"connected"` when all is well.
5. Enter `/hooks/paystack` and `/hooks/stripe` at the new address in Paystack and Stripe.
6. With a domain of your own, add it in Render and set `APP_URL` to it, starting with `https://`. Until then the `onrender.com` address is used.

The rest of `.env.example`, such as the company details, can be added under **Environment**.

## Where things are

| Folder        | What is in it                                                 |
| ------------- | ------------------------------------------------------------- |
| `app/`        | The Next.js routes: public pages, app screens and the API     |
| `server/`     | API, automation engine, sending and receiving, payments       |
| `shared/`     | Automation blocks, lead scoring and dates, used by both sides |
| `src/site/`   | The public pages                                              |
| `src/models/` | Turns the app's state into what each screen shows             |
| `src/views/`  | Draws the screens                                             |
| `src/admin/`  | The admin pages                                               |
| `tests/`      | Engine, API, storage, email, public pages and browser tests   |
