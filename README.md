# mytillo Back Office

The back-office web app for [mytillo](../mytillo-pos-api): owners and managers manage the catalog, pricing and customers, and see the dashboard. Platform operators use the admin area at `/admin`.

Vue 3 + TypeScript, Vite, Pinia, Vue Router, [Naive UI](https://www.naiveui.com/) (MIT), Chart.js.

## Local development (Docker)

Requires Docker. The app talks to the mytillo API (`../mytillo-pos-api`, http://localhost:8092/v1 by default; see `.env.example`).

```bash
cp .env.example .env
make start        # Vite dev server with hot reload at http://localhost:5173
```

Or open the folder in VS Code and choose **Reopen in Container** (`.devcontainer/`), then run `npm run dev`.

The container keeps its own `node_modules` in a Docker volume, so run npm through it (`make install`, `make bash`) rather than on the host.

| Target | What it does |
| --- | --- |
| `make start` / `stop` / `down` / `logs` / `bash` | Manage the dev container |
| `make install` | `npm install` in the container |
| `make test` | Unit tests (Vitest), single run |
| `make lint` / `make type-check` / `make format` | Code quality |
| `make build` | Production build into `dist/` |
| `make image API_URL=https://api.example.com/v1` | Production image (nginx on port 8080; the API URL is baked in at build time) |
| `make preview` | Build the image and serve it at http://localhost:8080 |

Port 5173 is fixed (`strictPort`): the API allows this origin for CORS and uses it in email links.

To run one test file or one test by name:

```bash
docker compose -f .devcontainer/docker-compose.yml exec mytillo-pos-backoffice npx vitest run src/__tests__/router.spec.ts
docker compose -f .devcontainer/docker-compose.yml exec mytillo-pos-backoffice npx vitest run -t "blocks pages the role cannot use"
```

## Screens

| Area | Path | Who |
| --- | --- | --- |
| Sign in (with business picker when an email is in several), sign up (with business type), verify email, reset password | `/login`, `/signup`, … | Everyone |
| Dashboard: today's sales, 14-day chart, low stock | `/` | Owners, managers (cashiers get quick links) |
| Items: list, search by name/SKU/barcode, editor with variants, barcodes and image; CSV import/export | `/items`, `/items/import` | View: all; edit: owners, managers |
| Categories, tax rates, discounts | `/categories`, `/tax-rates`, `/discounts` | View: all; edit: owners, managers |
| Label templates (with live preview) and printing labels to PDF | `/label-templates`, `/labels/print` | View: all; edit/print: owners, managers |
| Stock levels and low-stock thresholds, receiving, adjustments, movement history | `/stock`, `/stock/receive`, `/stock/adjust`, `/stock/movements` | View: all (own stores); change: owners, managers |
| Customer accounts (credit sales): balances, "owes money" filter, account history, record payments | `/customers` | Tenants with the customer accounts feature |
| Serial numbers (electronics): search units, status, customer, warranty and history; serials are entered when receiving or adjusting | `/stock/serials` | Tenants with the serial numbers feature |
| Customers | `/customers` | All (delete: owners, managers) |
| Reports (10, with business-date range, store and staff filters, CSV export) | `/reports/:report` | Owners; managers for their stores |
| Stores, staff (roles, PINs, store access), devices (pairing codes, revoke), printers, settings | `/stores`, `/staff`, `/devices`, `/printers`, `/settings` | Owners (stores and printers are viewable by all) |
| Platform admin: tenants, status, billing dates, limits, business type and feature overrides | `/admin` | Super admins (separate sign-in) |

Read-only (expired) tenants can view everything but not change it; suspended tenants only see a notice.

## Structure

The UI library is kept to one layer so it can be swapped later:

- `src/api/`: fetch client (error shape, Idempotency-Key on writes, 401 handling), endpoint functions and types. No UI code.
- `src/stores/`, `src/lib/`, `src/composables/`: sessions, permissions (mirrors the API's roles table), money/date formatting, cursor-paginated lists and form errors. No UI code.
- `src/ui/`: everything Naive UI-specific that isn't a template: theme, locale, toasts and confirm dialogs (`feedback.ts`).
- `src/components/`, `src/layouts/`, `src/views/`: templates.

Money is integer cents from the API (`MoneyInput` edits rupees). Dates are shown in Asia/Colombo.

See [`CLAUDE.md`](CLAUDE.md) for more architecture notes and known UI-library pitfalls.
