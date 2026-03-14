# =========================

# AGENTS.md

# =========================

# Hospital HIS (Reception → Clinical → Billing/Payments)

# AI Agent Execution Spec (React + TypeScript)

#

# Goal: build an end-to-end hospital information system MVP with:

# - Reception: Patient registration, appointment scheduling, queue/triage tickets

# - Clinical: Encounters, basic notes, orders placeholder

# - Billing: Charge capture, invoice, payments, refunds, cashier close

# - Cross-cutting: Auth (RBAC), audit log, reporting basics

#

# This file is the “agent contract”: scope, architecture, rules, acceptance checks.

## 0) Output Standards

- Use React + TypeScript.
- Prefer modular, testable code with clear boundaries.
- No “TODO” placeholders for core flows; implement fully for MVP scope.
- Include tests for:
  - RBAC route gating
  - patient create/search/list
  - invoice creation and payment
- All code must run locally with a single command per package.

## 1) Tech Stack (MVP)

Frontend:

- React 18 + TypeScript
- Vite
- React Router
- TanStack Query
- React Hook Form + Zod
- UI: Material UI (MUI) for fast admin UI
- Testing: Vitest + Testing Library

Backend (MVP):

- Node.js + Fastify + TypeScript (simple, fast for MVP)
- Prisma ORM
- MSQL
- Auth: JWT (access token) + refresh token (optional MVP)
- Validation: Zod
- Testing: Vitest + Supertest (or Fastify inject)

Infra:

- Monorepo using pnpm workspaces

## 2) Repo Structure

/ (monorepo)
/apps
/web # React UI
/api # Fastify API
/packages
/shared # shared types + zod schemas
docker-compose.yml
pnpm-workspace.yaml
AGENTS.md

## 3) Domain Modules (MVP)

### 3.1 Reception

- Patient CRUD (create, update, list, search)
- Appointment CRUD (create, reschedule, cancel)
- Queue tickets:
  - Create ticket for walk-in
  - Move status: WAITING -> IN_PROGRESS -> DONE
  - Assign to department

### 3.2 Clinical (lightweight MVP)

- Encounter creation from appointment/ticket
- Clinical note (SOAP text fields)
- Placeholder “Orders” tab (store order header only for now)

### 3.3 Billing & Payments

- Service catalog (price list)
- Charge capture:
  - Add service lines to an encounter
- Invoice:
  - Create invoice from charges
  - Apply discount (percent or fixed)
  - Payment:
    - cash / card
    - partial payment allowed
    - refund allowed if paid
- Cashier daily close:
  - Sum by payment method
  - Lock day close record (immutable)

### 3.4 Security & Audit

- RBAC roles:
  - ADMIN
  - RECEPTION
  - CLINICIAN
  - CASHIER
- Audit log:
  - log events for create/update/delete/payout actions
  - store actor userId, role, entity, entityId, action, timestamp, metadata JSON

## 4) Data Model (MVP)

Entities:

- User(id, email, passwordHash, role, isActive)
- Patient(id, mrn, firstName, lastName, dob, sex, phone, address, createdAt)
- Appointment(id, patientId, startAt, status[SCHEDULED|CANCELLED|DONE], department)
- QueueTicket(id, patientId, department, status[WAITING|IN_PROGRESS|DONE], createdAt)
- Encounter(id, patientId, sourceType[APPOINTMENT|TICKET], sourceId, clinicianId?, status[OPEN|CLOSED], openedAt, closedAt?)
- ClinicalNote(id, encounterId, subjective, objective, assessment, plan, createdAt)
- Service(id, code, name, price, isActive)
- ChargeLine(id, encounterId, serviceId, qty, unitPrice, total)
- Invoice(id, patientId, encounterId?, subtotal, discountType[NONE|PERCENT|FIXED], discountValue, total, status[OPEN|PAID|VOID], createdAt)
- Payment(id, invoiceId, method[CASH|CARD], amount, createdAt)
- Refund(id, paymentId, amount, createdAt)
- CashClose(id, cashierId, businessDate, totalsByMethod JSON, createdAt, isLocked)
- AuditEvent(id, actorUserId, role, entity, entityId, action, metadata JSON, createdAt)

Constraints:

- MRN unique
- Invoice total = subtotal - discount
- Invoice PAID when sum(payments)-sum(refunds) == total
- No changes to locked CashClose

## 5) API Endpoints (minimal)

Auth:

- POST /auth/login -> {token}
- GET /me

Patients:

- GET /patients?search=
- POST /patients
- GET /patients/:id
- PUT /patients/:id

Appointments:

- POST /appointments
- GET /appointments?date=
- PUT /appointments/:id (reschedule/status)

Queue:

- POST /queue/tickets
- GET /queue/tickets?status=&department=
- PUT /queue/tickets/:id/status

Encounters:

- POST /encounters (from appointment/ticket)
- GET /encounters/:id
- PUT /encounters/:id/close
- PUT /encounters/:id/note

Services:

- GET /services
- POST /services (ADMIN)

Billing:

- POST /encounters/:id/charges
- GET /encounters/:id/charges
- POST /invoices (from encounter or manual)
- GET /invoices?search=
- GET /invoices/:id
- POST /invoices/:id/payments
- POST /payments/:id/refunds
- POST /cash-close (CASHIER)
- GET /cash-close?date=

Audit:

- GET /audit?entity=&entityId=

## 6) UI Screens (MVP)

Auth:

- Login

Layout:

- App shell with role-based navigation

Reception:

- Patients: list/search/create/edit
- Appointments: day view list + create
- Queue: waiting board + create ticket

Clinician:

- Encounter: patient summary + note editor + charges tab

Cashier:

- Invoice search + details
- Take payment + refund
- Daily close

Admin:

- Users (optional MVP)
- Services management

## 7) Workflow Invariants

- Reception creates patient -> appointment OR queue ticket
- Clinician opens encounter from appointment/ticket -> writes note
- Services are added as charges (by clinician or cashier depending on policy)
- Cashier generates invoice -> collects payment
- End-of-day: cashier closes (locks totals)

## 8) Acceptance Tests (definition of done)

- Can log in with each role and see only allowed routes.
- Create patient, search patient, open patient detail.
- Create invoice for an encounter with charges:
  - verify totals & discount calculations
  - partial payment moves status OPEN -> PAID only when fully paid
  - refund reduces net paid
- Cash close cannot be modified after locked.
- Audit events recorded for: patient create/update, invoice create, payment, refund, cash-close.

## 9) Coding Rules

- Shared types and zod schemas live in /packages/shared.
- All API inputs validated with zod.
- All DB writes go through service layer (no raw route handlers doing business logic).
- Use transactions for invoice/payment/refund updates.
- Always emit audit events in the same transaction as business action.

## 10) Local Run Commands

- pnpm i
- pnpm dev (starts api + web)
- pnpm test

# End of AGENTS.md
