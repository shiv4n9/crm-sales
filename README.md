# Catalyst · Cross-selling CRM

A browser CRM built on the SAP billing lines in `../BillingLines.xlsx`. It follows the
cross-selling SOP (sale history → gaps and need → needs → feasibility → commercial →
sample → PO → feedback and repeat) for every customer, with a sliding sidebar.

## Run

Open `index.html` in a browser (double-click works), or serve the folder:

```bash
python3 -m http.server 8765    # then open http://127.0.0.1:8765
```

Add `?as=admin` to the URL for the data-model page and the JSON download.

## Rebuild the data after a new Excel export

```bash
pip install pandas openpyxl
python3 build_data.py                     # reads ../BillingLines.xlsx
python3 build_data.py /path/to/other.xlsx # or any export with the same columns
```

This writes `data/data.js` (per-customer SAP history, falling / win-back / cross-sell
signals, white space, product affinity, reorder radar, scorecards and cross-sell wins).

## What is real and what is demo

- **From the Excel:** customers (sold-to), owners (salesperson with most revenue), invoices,
  products, product families (from the brand word: Ultrabrite, Unikleen, Getsal, MSP, …),
  revenue, quantities, SO dates, plants, ship-tos and every analysis. Cancelled lines,
  stock transfers (JSTO) and zero-value JVR documents are excluded; credit notes and
  returns are netted off. "Recent" vs "earlier" compares the last 4 months with the 4 before.
- **Demo:** CRM workflow records (assessments, needs, offers, samples, tasks, meetings) are
  seeded on real customers relative to today, and the application/attribute portfolio is an
  illustrative mapping. All edits stay in the browser (localStorage); **Reset** reseeds.

## Ask the data

The red **Ask** button opens a chat panel that answers questions from the SAP billing lines,
for the customers the current “Viewing as” person can see (Sales Head, Management and
Plant see everyone). It runs entirely in the browser with no AI service, so no data leaves the page.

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
| `build_data.py` | Excel → `data/data.js` |
| `js/core.js` | formatting, storage, UI components |
| `js/model.js` | records, SOP status, signals, policies, tasks |
| `js/seed.js` | demo CRM records |
| `js/steps.js` | the SOP step screens |
| `js/pages.js` | pipeline, customers, new accounts, reviews, queues, customer page |
| `js/tasks.js` | task manager and meetings |
| `js/app.js` | routing, sliding sidebar, events |
| `js/assist.js` | “Ask the data” chat assistant |

Keyboard: `[` slides the sidebar, `/` jumps to a company. Hover the left edge to peek at
the sidebar when it is hidden; swipe from the edge on touch screens.

The look is a Swiss / International Typographic poster: Inter Tight in heavy weights, huge lowercase-tight page titles, figures set large on thick black rules, flat red / blue / yellow accents, a red circle and blue square that roll into the page header, and yellow hover highlights. The sliding sidebar is a plain index with a black block that glides to the open page. The sun/moon button switches between light (poster paper) and dark (black poster); the choice is remembered per browser.
