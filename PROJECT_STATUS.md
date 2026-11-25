# FASTFOOD Project Status

This file is the concise, current status source for humans, AI agents, and the
Autonomous Development Controller. Historical phase-by-phase narration was
removed from the active repository after technical completion; the surviving
final reports are linked below.

Canonical phase numbering follows
`fastfood-project-docs/23-ROADMAP_PHASES_DEFINITION_OF_DONE.md` and ADR-003:

- Phase 0: documentation and implementation lock.
- Phase 1: repository foundation.
- Phases 2–10: the canonical implementation roadmap.

## Current state

| Field                                        | Value                                       |
| -------------------------------------------- | ------------------------------------------- |
| **Current mode**                             | `FULL_PROJECT_AUTONOMOUS_DEVELOPMENT`       |
| **Deployment**                               | `PROHIBITED / DEFERRED`                     |
| **Production**                               | `NOT ACTIVE`                                |
| **Owner VPS environment (ADR-021)**          | `AUTHORIZED / SANDBOX PROVIDERS`            |
| **Project autonomous execution**             | `AUTHORIZED`                                |
| **Human acceptance deferred to final gate**  | `NO`                                        |
| **Autonomous execution**                     | `ARMED`                                     |
| **Autonomous controller**                    | `INSTALLED / VALIDATED / HUMAN ACCEPTED`    |
| **Phase 0 status**                           | `ACCEPTED / CLOSED`                         |
| **Phase 0 human acceptance**                 | `PASS`                                      |
| **Phase 1 status**                           | `ACCEPTED / CLOSED`                         |
| **Phase 1 authorization**                    | `NOT AUTHORIZED`                            |
| **Phase 1 human acceptance**                 | `PASS`                                      |
| **Phase 2**                                  | `TECHNICALLY COMPLETE`                      |
| **Phase 2 authorization**                    | `AUTHORIZED`                                |
| **Phase 2 human acceptance**                 | `DEFERRED_UNTIL_PROJECT_COMPLETION`         |
| **Phase 2 ready for next phase**             | `YES`                                       |
| **Phase 3**                                  | `TECHNICALLY COMPLETE`                      |
| **Phase 3 authorization**                    | `AUTHORIZED`                                |
| **Phase 3 human acceptance**                 | `DEFERRED_UNTIL_PROJECT_COMPLETION`         |
| **Phase 3 ready for next phase**             | `YES`                                       |
| **Phase 4**                                  | `TECHNICALLY COMPLETE`                      |
| **Phase 4 authorization**                    | `AUTHORIZED`                                |
| **Phase 4 human acceptance**                 | `DEFERRED_UNTIL_PROJECT_COMPLETION`         |
| **Phase 4 ready for next phase**             | `YES`                                       |
| **Phase 5**                                  | `TECHNICALLY COMPLETE`                      |
| **Phase 5 authorization**                    | `AUTHORIZED`                                |
| **Phase 5 human acceptance**                 | `DEFERRED_UNTIL_PROJECT_COMPLETION`         |
| **Phase 5 ready for next phase**             | `YES`                                       |
| **Phase 6**                                  | `TECHNICALLY COMPLETE`                      |
| **Phase 6 authorization**                    | `AUTHORIZED`                                |
| **Phase 6 human acceptance**                 | `DEFERRED_UNTIL_PROJECT_COMPLETION`         |
| **Phase 6 ready for next phase**             | `YES`                                       |
| **Phase 7**                                  | `TECHNICALLY COMPLETE`                      |
| **Phase 7 authorization**                    | `AUTHORIZED`                                |
| **Phase 7 human acceptance**                 | `DEFERRED_UNTIL_PROJECT_COMPLETION`         |
| **Phase 7 ready for next phase**             | `YES`                                       |
| **Phase 8**                                  | `TECHNICALLY COMPLETE`                      |
| **Phase 8 authorization**                    | `AUTHORIZED`                                |
| **Phase 8 human acceptance**                 | `DEFERRED_UNTIL_PROJECT_COMPLETION`         |
| **Phase 8 ready for next phase**             | `YES`                                       |
| **Phase 9**                                  | `TECHNICALLY COMPLETE`                      |
| **Phase 9 authorization**                    | `AUTHORIZED`                                |
| **Phase 9 human acceptance**                 | `DEFERRED_UNTIL_PROJECT_COMPLETION`         |
| **Phase 9 ready for next phase**             | `YES`                                       |
| **Phase 10**                                 | `TECHNICALLY COMPLETE`                      |
| **Phase 10 authorization**                   | `AUTHORIZED`                                |
| **Phase 10 human acceptance**                | `REQUIRED - FINAL PROJECT HUMAN GATE`       |
| **Full project technically complete**        | `YES`                                       |
| **Autonomous development complete**          | `YES`                                       |
| **Human test required**                      | `YES`                                       |
| **Human acceptance required**                | `YES`                                       |
| **Human acceptance**                         | `NOT GRANTED`                               |
| **Controller gate**                          | `FINAL_PROJECT_HUMAN_GATE`                  |
| **Controller work-item state**               | `HUMAN_REVIEW_REQUIRED`                     |
| **FINAL_HUMAN_TEST**                         | `PAUSED_FOR_UI_MATURATION`                  |
| **ADR-010** (Phone OTP askıda — register)    | `ACCEPTED / ACTIVE`                         |
| **ADR-019** (Admin visual — Navy design set) | `SUPERSEDED` → **ADR-024** (2026-11-18)     |
| **ADR-024** (Admin corporate design system)  | `ACCEPTED / FAZ_0_DOCUMENTED`               |
| **ADR-025** (Admin UI dependencies)          | `ACCEPTED / FAZ_0_DOCUMENTED`               |
| **ADR-026** (MapLibre + OpenFreeMap)         | `ACCEPTED / FAZ_0_DOCUMENTED`               |
| **ADMIN_CORPORATE_REDESIGN_MAP_UNIFICATION** | `TECHNICALLY_COMPLETE` (pending human QA) — Faz 5 maps + Faz 6 cleanup; human acceptance not recorded |
| **ADMIN_CORPORATE_REDESIGN_FAZ_4**           | `FAZ_4_COMPLETE` — **0** `apps/admin-web/src/app/**/*.module.css`; legacy chrome moved to scoped `src/styles/corporate-legacy/*.css` + `src/components/pilot/corporate-legacy-styles/*` (transitional until page re-markup) |
| **ADMIN_CORPORATE_REDESIGN_FAZ_5**           | `TECHNICALLY_COMPLETE` (pending human) — `@fastfood/maps` generators + postMessage; `pnpm maps:vendor` copies MapLibre to admin/storefront public; branch location picker React; customer mobile + storefront picker CDN removed; `GOOGLE_MAPS_API_KEY` optional; coverage/service-area still iframe HTML (vendored MapLibre; React migration deferred) |
| **ADMIN_CORPORATE_REDESIGN_FAZ_6**           | `TECHNICALLY_COMPLETE` (pending human QA) — removed `admin-stitch-tokens.css`; enabled Tailwind preflight in `theme.css`; deleted dead `ops-premium-table`, duplicate `order-flow-rail`; ESLint blocks new `src/app/**/*.module.css`; retained `admin-ops.css`, `admin-sidebar.css`, `admin-fastfood-tokens.css`, `corporate-legacy.css` for shell + transitional pages; follow-ups: React map editors, tracking OSM embed, full corporate-legacy re-markup |
| **ADMIN_VISUAL_NAVY_MIGRATION**              | `SUPERSEDED_BY_ADR-024` (historical)        |
| **OPERATIONS_DESIGN_SYSTEM**                 | `TECHNICALLY_COMPLETE`                      |
| **ADMIN_UI_TRANSFORMATION**                  | `TECHNICALLY_READY_FOR_HUMAN_QA`            |
| **ADMIN_TOAST_NOTIFICATIONS**                | `TECHNICALLY_COMPLETE / AWAITING_HUMAN_QA`  |
| **STOREFRONT_UI_TRANSFORM**                  | `TECHNICALLY_READY_FOR_HUMAN_QA`            |
| **MOBILE_UI_TRANSFORM**                      | `TECHNICALLY_READY_FOR_HUMAN_QA`            |
| **CUSTOMER_CROSS_PLATFORM_SYNC**             | `TECHNICALLY_COMPLETE`                      |
| **Next authorized repository task**          | `FINAL_PROJECT_HUMAN_GATE` — local visual/functional QA of admin corporate redesign (Faz 0–6); no further autonomous code phase until owner directs |

## Active objective

Canonical Phases 0–10 are technically complete. The repository is stopped at
the final human gate. The next work is human visual/functional QA of the local
development surfaces, beginning with the Admin / Operations surface. Only the
human owner may record final acceptance.

**Admin corporate redesign (2026-11-18):** Owner-authorized initiative
`ADMIN_CORPORATE_REDESIGN_MAP_UNIFICATION` (plan: admin kurumsal dönüşüm).
Governance: **ADR-024** (design system), **ADR-025** (admin deps), **ADR-026**
(maps). **ADR-019** superseded. Implementation proceeds phase-by-phase; final
human acceptance remains owner-owned and is not recorded here.

Current QA pack:

- Unified QA & Human Testing Guide: `docs/QA_TEST_GUIDE.md`

## Production-readiness remediation (audit 2026-10-23)

The production-readiness architectural audit recorded six P0 blockers, four P1 blockers and a set of P2/P3 findings, and
reported the repository's own gates as red. The remediation plan is being
applied in the audit's order (Sprint 0 → Sprint 1 → Sprint 2 → …). This entry
records factual implementation progress only; no human acceptance is claimed or
implied.

**Sprint 0 — base gates green.** Complete.

| Gate                     | Result                                                                    |
| ------------------------ | ------------------------------------------------------------------------- |
| `pnpm format:check`      | exit 0 — "All matched files use Prettier code style!"                     |
| `pnpm lint`              | exit 0 — 30/30 turbo tasks successful                                     |
| `pnpm typecheck`         | exit 0 — 30/30 turbo tasks successful                                     |
| `pnpm test:unit --force` | exit 0 — 28/28 turbo tasks successful                                     |
| `pnpm build`             | exit 0                                                                    |
| `pnpm db:validate`       | exit 0 — "The schema at prisma/schema.prisma is valid"                    |
| `pnpm test:integration`  | exit 0 — 11/11 turbo tasks successful (8 API integration files, 31 tests) |

The integration gate was `NOT RUN` in the audit because `DATABASE_URL` was not
present in the test environment. `apps/api/test/setup-integration-env.ts` now
loads `apps/api/.env` (an already-exported variable still wins), and
`apps/api/vitest.integration.config.ts` registers it, so the gate is
reproducible.

**Sprint 1 — P0 closure.** P0-2, P0-4, P0-1 and P0-5 are complete.

- **P0-2 — server-authoritative pricing.** `CartPricingAuthorityService` and
  `CheckoutRepricingService` re-read the catalog; `CheckoutService.quote()` and
  `finalizePaid()` price from the catalog, and a client-posted unit price is
  ignored. Verified by `apps/api/test/unit/cart-pricing-authority.test.ts` and
  `apps/api/test/integration/checkout-quote.integration.test.ts`.
- **P0-4 — referential integrity.** Migration
  `20261024130000_referential_integrity_fks` adds 27 foreign keys across
  `orders`, `checkout_sessions`, `loyalty_ledger_entries`,
  `loyalty_reservations` and `refunds`, and restores the eight foreign keys
  that `20260922143150_order_pickup_tokens` had dropped. The Prisma schema
  models the same relations, so `prisma migrate diff --from-config-datasource
--to-schema prisma/schema.prisma --script` now reports "This is an empty
  migration."
- **P0-1 — refund dispatch.** `PaymentPort` gained `refund()`; the iyzico
  adapter calls `POST /payment/iyzipos/refund/auth/ecom` and the simulated
  adapter records the sandbox refund. `RefundService.create()` derives the
  order from the payment attempt (`payment_attempts.checkout_session_id` →
  `checkout_sessions.order_id` / `orders.checkout_session_id`), locks the
  payment row (`SELECT … FOR UPDATE`), writes the refund as `PENDING`, calls
  the gateway, and settles the row to `SUCCEEDED`/`FAILED` in the same
  transaction as the `payment.refund` audit-log entry. Migration
  `20261024140000_refund_order_not_null` backfills `refunds.order_id` and makes
  it `NOT NULL`, so a refund can no longer be unattributable to an order and
  branch-scoped revenue reporting sees it. Verified by
  `apps/api/test/unit/refund-provider-dispatch.test.ts` (6 tests) and
  `apps/api/test/integration/refund-provider-dispatch.integration.test.ts`
  (3 tests), the latter asserting the stored row, the audit entry and the
  branch-scoped sales report.
- **P0-5 — loyalty balance locking.** `LoyaltyService` no longer sums the
  ledger in application memory: `getBalance()` and `getLifetimeEarned()` use
  Prisma `aggregate({ _sum: { pointsDelta: true } })`, and every balance
  mutation (`reserve()`, `release()`, `credit()`, `setBalance()`) runs inside a
  transaction that first takes a PostgreSQL row lock on the customer
  (`SELECT id FROM users WHERE id = $1::uuid FOR UPDATE`). The lock is always
  acquired before the ledger row is written and the order is identical in all
  four flows, so concurrent reservations cannot oversell the balance. `release()`
  resolves the reservation owner before locking, so a foreign reservation id is
  rejected as "Loyalty reservation not found" instead of leaking the
  lock-owner lookup. Verified by
  `apps/api/test/integration/loyalty-balance-locking.integration.test.ts`
  (4 tests) — eight concurrent `reserve()` calls against a 100-point balance
  settle at exactly two successful reservations and a zero floor — and by
  `apps/api/test/unit/loyalty*.test.ts`.

Remaining Sprint 1 items, in the audit's order: P0-3 (HttpOnly refresh-token
cookie) and P0-6 (`PAYMENT_GATEWAY=simulated` production fail-fast guard).

## Hard constraints

- No staging or production deployment.
- No Coolify, VPS, cloud release, public domain, or TLS work.
- No production credentials or providers.
- iyzico remains sandbox/test only.
- OTP/SMS remains fake/test only.
- No remote database migrations.
- CI verification is allowed; CD remains prohibited.
- App Store, Play Store, TestFlight, and equivalent releases remain prohibited.
- Synthetic development data only.

## Status update rule

AI agents may update factual technical progress only when the task includes
status synchronization. They may not change deployment, production,
authorization, execution-mode, or human-acceptance values without explicit
human-owner instruction. `HUMAN_ACCEPTED` is always human-owned.
