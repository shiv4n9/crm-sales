# Catalyst · Cross-selling CRM

A browser CRM built on the SAP billing lines in `../BillingLines.xlsx`. It follows the
cross-selling SOP (sale history → gaps and need → needs → feasibility → commercial →
sample → PO → feedback and repeat) for every customer, with a sliding sidebar.

Live: https://sales-prototype-app.vercel.app (sign-in required)

## How it is built

```
BillingLines.xlsx ─► build_data.py ─► server/data.json ─┐
                                                        ├─► api/*.js (Vercel functions, Node) ─► Neon Postgres
public/ (HTML, CSS, JS) ◄──── /api/data, /api/records ──┘        users · CRM records
```

- **Front end** (`public/`): plain HTML, CSS and JavaScript, no framework.
- **Back end** (`api/`): Vercel serverless functions in Node.js.
- **Database:** Neon Postgres, connected to the Vercel project (`DATABASE_URL`).
- **SAP data** (`server/data.json`) is only sent after sign-in, and a salesperson receives
  only their own customers (owned, shared with them, or new and unassigned).

| Endpoint | What it does |
| --- | --- |
| `POST /api/login`, `/api/logout` | sign in and out (7-day session cookie, HttpOnly). Locked for 15 minutes after 8 wrong passwords |
| `GET /api/me` | who is signed in |
| `POST /api/password` | change your own password (signs out your other devices) |
| `GET /api/data` | SAP data for your role |
| `GET /api/records?since=` | CRM records you may see (all, or changed since a time) |
| `POST /api/records` | save changed records. A salesperson can only change their own customers |
| `POST /api/seed` | Sales Head: load the demo records (first start, or **Reset demo data**) |
| `GET/POST /api/users` | Sales Head: create logins (one-time password), change roles, reset passwords, disable, delete |
| `POST /api/setup` | needs `SETUP_KEY`: create or reset a Sales Head login, or delete a login |

**Saving:** every change in the app calls `save()`. `public/js/sync.js` works out which records
changed and sends only those to the server. It also pulls other people's changes every 20 seconds.
The top bar shows Saved, Saving… or Offline · retrying. If two people change the same record,
the later save wins and that person is told.

**Roles:**
- **Salesperson:** sees and edits only their own customers.
- **Sales Head:** sees everything, can view as anyone, and manages logins.
- **Management** and **Plant:** see all customers for their approvals.

## Run locally

```bash
npm install
npm run dev            # http://127.0.0.1:8787 · API + an embedded Postgres in .pglite/
npm run setup-admin -- http://127.0.0.1:8787   # create a Sales Head login for the local server
```

`.env.local` holds `AUTH_SECRET` and `SETUP_KEY`. It is not committed. The Vercel project
keeps its own copies, plus `DATABASE_URL`.

## Sales Head login on the live site

```bash
npm run setup-admin    # asks for email, name and password (hidden), then creates the login
```

Run the same command again to reset a forgotten Sales Head password. Other people get their
logins from **Users and logins** in the user menu.

## Deploy

```bash
NODE_OPTIONS=--use-system-ca npx vercel deploy --prod --yes --token "$(cat ~/.vercel-token)"
```

## Rebuild the data after a new Excel export

```bash
pip install pandas openpyxl
python3 build_data.py                     # reads ../BillingLines.xlsx
python3 build_data.py /path/to/other.xlsx # or any export with the same columns
```

This writes `server/data.json`: per-customer SAP history, falling / win-back / cross-sell
signals, white space, product affinity, reorder radar, scorecards and cross-sell wins.
Deploy afterwards. CRM records in the database are kept.

## What is real and what is demo

- **From the Excel:** customers (sold-to), owners (salesperson with most revenue), invoices,
  products, product families (from the brand word: Ultrabrite, Unikleen, Getsal, MSP, …),
  revenue, quantities, SO dates, plants, ship-tos and every analysis. Cancelled lines,
  stock transfers (JSTO) and zero-value JVR documents are excluded; credit notes and
  returns are netted off. "Recent" vs "earlier" compares the last 4 months with the 4 before.
- **Demo:** CRM workflow records (assessments, needs, offers, samples, tasks, meetings) are
  seeded on real customers relative to today, and the application/attribute portfolio is an
  illustrative mapping. They are loaded into the database the first time the Sales Head
  signs in. **Reset demo data** (Sales Head only) loads them again. Meeting audio recordings
  stay in the browser that recorded them.

## Ask the data

The red **Ask** button opens a chat panel that answers questions from the SAP billing lines,
for the customers the current “Viewing as” person can see (Sales Head, Management and
Plant see everyone). It runs entirely in the browser with no AI service, so questions never leave the page.

- Each question is read into customers (name or sold-to number), products, families,
  salespeople, plants, invoice / bill / sales-order numbers and a period (months, ranges,
  dates, quarters, FY, “last 3 months”, …). The answer is then calculated from the lines.
- Each answer shows how the question was read, the period, the scope and how many billing
  lines it came from. Revenue is net of credit notes and returns; quantity is what was
  invoiced; rates are the SAP rate weighted by quantity.
- It never guesses. Unknown words, unclear questions, names matching several customers
  (e.g. the six “Tata Steel Limited” sold-to accounts) and things the file doesn’t hold
  (profit, stock, payments, forecasts, “why”) are answered with an explanation and
  suggested questions instead of a number.
- Short follow-ups such as “and in July?” or “what about Getsal?” continue the previous
  question, and say so.

## Layout

| Path | Purpose |
| --- | --- |
| `build_data.py` | Excel → `server/data.json` |
| `api/` | serverless API; shared code in `api/_lib/` (database, sessions, access rules, record store) |
| `scripts/` | local dev server and `setup-admin` |
| `public/index.html`, `public/css/app.css` | page shell and the whole design |
| `public/js/sync.js` | saving to the server, pulling others' changes |
| `public/js/account.js` | sign-in, password change, user menu, Users page |
| `public/js/core.js` | formatting, UI components |
| `public/js/model.js` | records, SOP status, signals, policies, tasks |
| `public/js/seed.js` | demo CRM records |
| `public/js/steps.js` | the SOP step screens |
| `public/js/pages.js` | pipeline, customers, new accounts, reviews, queues, customer page |
| `public/js/tasks.js` | task manager and meetings |
| `public/js/app.js` | routing, sliding sidebar, events |
| `public/js/assist.js` | “Ask the data” chat assistant |

Keyboard: `[` slides the sidebar, `/` jumps to a company. Hover the left edge to peek at
the sidebar when it is hidden; swipe from the edge on touch screens.

The look is a Swiss / International Typographic poster: Inter Tight in heavy weights, huge lowercase-tight page titles, figures set large on thick black rules, flat red / blue / yellow accents, a red circle and blue square that roll into the page header, and yellow hover highlights. The sliding sidebar is a plain index with a black block that glides to the open page. The sun/moon button switches between light (poster paper) and dark (black poster); the choice is remembered per browser.
