# Doctor HIS MVP Frontend

React + TypeScript frontend for a hospital workflow MVP with a clinician-first workspace, patient-first registry, and dedicated cashier operations, all backed by an in-memory mock API.

## Chosen Stack

- React 19 + TypeScript
- Vite
- React Router
- TanStack Query
- React Hook Form + Zod
- Material UI
- Vitest + Testing Library

## Modules Included

- Auth + RBAC route guards
- Reception: patient registration/search/list with selected-patient context
- Reception: front desk check-in with daily queue number, emergency routing, department + doctor assignment, patient-flow board
- Clinical: doctor workbench with active patient context, SOAP note capture, queue preview, and quick billable service selection
- Cashier: dedicated billing desk for invoice creation, payments, refunds, and daily close
- Admin: audit event viewer
- Admin: system settings (branding, currency, pricing rules, feature toggles, pricing profiles)

## Workflow Layout

- `/` Command center for the day: patient flow, open balances, recent arrivals, and role-aware quick actions
- `/reception/patients` Registration workspace with search, patient detail snapshot, and streamlined intake form
- `/ops/frontdesk-billing` Front desk hub with three modes: `Check-in Desk`, `Patient Flow`, and `Ready To Pay`
- `/doctor/clinical` Doctor-first workbench focused on the active patient and fast consultation completion
- `/cashier/billing` Full cashier desk for invoice, payment, refund, and close-day work

## Customization (No Code Changes)

Sign in as `admin` and open **System Settings** to customize:

- Branding:
  - Application name
  - Tagline
- Localization:
  - Locale
  - Currency code + symbol
- Pricing engine rules:
  - Active pricing profile (multiplier-based)
  - Allowed discount types
  - Max percent/fixed discount caps
  - Tax rate
- Feature modules:
  - Toggle Reception / Clinical / Cashier / Audit on or off
- Pricing profiles:
  - Create custom profiles (e.g., insurance/private tiers)
  - Activate/deactivate profiles

## Design Direction

The UI was tuned around a few healthcare usability principles:

- Keep patient context visible while staff act on the workflow
- Reduce cognitive switching by grouping each screen around a single job
- Surface emergency and payment risk clearly without burying them in tables
- Keep clinician customization available through settings instead of code edits

Relevant references:

- AHRQ: https://digital.ahrq.gov/program-overview/research-stories/choosing-what-clinicians-see-electronic-health-record-can-reduce-cognitive-burden-and-improve
- AHRQ EHR Usability Toolkit background report: https://digital.ahrq.gov/sites/default/files/docs/citation/EHR_Usability_Toolkit_Background_Report.pdf
- PMC review on EHR usability and cognitive load: https://pmc.ncbi.nlm.nih.gov/articles/PMC12864774/

## Run

```bash
npm install
npm run dev
```

## Test

```bash
npm test
```

## Demo Users

- `admin / admin123`
- `reception / reception123`
- `doctor / doctor123`
- `cashier / cashier123`

## Notes

- Data is mocked in [`src/api/mockApi.ts`](src/api/mockApi.ts).
- Pricing calculations are centralized in [`src/pricing/pricingEngine.ts`](src/pricing/pricingEngine.ts).
- The mock API was structured to be replaceable with real backend endpoints later.
