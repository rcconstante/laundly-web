# LabaPilot Web

![LabaPilot logo](public/laundly-mark.webp)

Next.js 16 app for the LabaPilot laundry operations preview. It contains the public customer site (home, booking, order tracking, legal pages) and the role-based workspace used by owners, customers, riders, staff, laundry attendants, and platform admins.

This is a preview. Data lives in the browser (local storage). There is no backend, authentication service, or payment integration yet.

## Requirements

- Node.js 20.9 or later (required by Next.js 16)
- npm

## Getting started

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The home page links to account access, booking, order tracking, and the workspace. Terms, Privacy, and Cookies use the shared legal layout.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server with hot reload |
| `npm run build` | Create a production build (prerenders static routes) |
| `npm run start` | Serve the production build created by `npm run build` |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Generate Next.js route types and run `tsc --noEmit` |
| `npm test` | Run the workspace regression tests with `tsx --test` |

Before you finish a change, run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

## Try the preview workflow

1. Open **Workspace**, choose **Owner**, and select **Load sample business** to fill an empty browser profile.
2. In **Bookings**, accept the sample request and assign the preview rider. As Rider in **Tasks**, accept the assignment, confirm pickup, then confirm delivery. Record cash in **Cash**, then confirm the handover in Owner **Finance**.
3. Use **Preview role** to open the Owner, Customer, Rider, Staff, Laundry Attendant, and Platform Admin routes. In Customer **Orders**, open a claim stub and choose **Check tracking link** to test public tracking.
4. As Platform Admin, verify or suspend a sample business, review branch activity, and resolve a support ticket submitted from a profile.

Preview records stay in the browser profile that created them. For a joint demo, use the same browser profile. Real authentication, verification messages, cross-device tracking links, billing, and sync need backend work.

## Project layout

```
src/
  app/                       Next.js App Router pages and layouts
    access/ book/ track/     Public account, booking, and tracking pages
    workspace/               Workspace entry route (role and section routes)
    privacy/ terms/ cookies/ Legal pages
  features/workspace/
    WorkspaceApp.tsx         Role navigation and workspace shell
    PublicPortal.tsx         Customer-facing portal
    OrderDesk.tsx, BranchDesk.tsx, TrafficDesk.tsx, OwnerMore.tsx, AdminDesk.tsx
                             Role workflows
    FirstLogin.tsx           Team setup modal and demo access
    ReportCharts.tsx         Sales and expense charts
    domain/                  Portable business rules and integration interfaces
public/                      Logo and imagery
scripts/localize.mjs         Translation catalog helper
automation/                  n8n translation workflow (see docs)
tests/workspace.test.ts      Workspace model regression tests
docs/localization.md         Locale, currency, and translation notes
```

### Keep web and mobile domain code in sync

`src/features/workspace/domain/` holds business rules shared with the mobile app. When you change these files, make the matching change in the mobile domain files. The regression suite compares the two when both repositories sit side by side in the same folder.

## Localization and regional setup

Locale and currency defaults, demo invitation codes, and the n8n catalog workflow are documented in [docs/localization.md](docs/localization.md).
