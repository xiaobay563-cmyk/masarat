# Deferred integration contract

No new network calls or production provider bindings were added.

## Business module
`execute(state, actorId, {type, payload, key}, clock)` returns a new immutable snapshot and a result. Invalid commands throw DomainError.code and do not mutate the input. The idempotency key is scoped to actor and rejects payload changes. Money is integer OMR baisa.

`view(state, actorId, clock)` filters records to the authenticated account. Never return `snapshot()` through HTTP. Demo selectors are not authentication.

`DomainStore.command(actorId, command, {expectedRevision,clock})` wraps execution in SQLite BEGIN IMMEDIATE. Serialize via SQLite, not in-process mutexes; stale commands fail `revision-conflict`. Retry with the same key after an unknown transport outcome. A repeated identical command replays its result. Different payloads require a new key after the user reconfirms any changed price or terms.

Audit verification is an integrity check, not protection against a database administrator replacing the entire chain. Backups must be encrypted at the deployment layer and restore-tested.

## Identity module
`IdentityService(path, {secret, deliver, clock})` requires a secret of at least 32 characters and an injected async delivery adapter. It never returns OTP codes in challenge responses. Do not log adapter payloads. Provision production secrets outside source control. The test adapter captures codes in memory only.

Challenge -> verify -> grant -> registration/reset or operational login. Account roles are not service approval. Age and guardianship remain separate verified claims. Do not map an arbitrary request body or local demo user to these claims.

Server integration must add authenticated routes, Origin/CSRF handling, secure HttpOnly cookies, per-IP and distributed abuse controls, input schema validation, status mapping, body limits, monitoring, and response redaction. The old server and new identity module currently use separate databases and are not joined.

## Commands requiring external evidence
Payment.simulate and refund.simulate require state.mode=demo. There is deliberately no production charge success method accessible from a browser. Implement signed gateway webhooks and reconcile them against provider transaction ID, order amount, currency, event freshness, and replay keys before connecting the real financial ledger. A browser return URL cannot prove a payment.

Trip.location validates timestamps and coordinate ranges, but does not provide a mobile GPS sender, route computation, background location permissions, or spoof detection. A failed/stale sample must never be converted to a delivery confirmation.

Push/WhatsApp/AI and document storage require separate server adapters and delivery-retry queues. They are not implemented by the local notification list. AI may query permission-filtered listings only, and must not execute bookings, payments, or access another account without explicit server authorization.

## Mobile synchronization
From mobile: npm ci && npx cap sync. Keep admin.html/operations.html out of public mobile assets, and never ship production admin login secrets or SMS/payment keys. workflows.html has demo administration; exclude the demo screen and core/demo.mjs before production release, after replacing all demo entry points with authenticated screens.

Changes here do not constitute a production security certification. Review the remaining non-integration work in IMPLEMENTATION_STATUS_AR.md before planning launch.

## Release 0.5
New legacy-interface bookings and workflow-center bookings share LocalStore. Earlier bookings remain read-only. Subscription commands reserve explicit dated orders, not recurring debits. Paid future occurrences prevent bulk pause/cancel. Renewals acknowledge current price.
Settlement commands are demo-only and enforce separate maker/reviewer, completed captured orders, dispute checks and duplicate reservation protection. This is not a full accounting ledger or tax system.
DocumentVault requires an external 32-byte encryption key and an injected malware scanner. Keep the vault outside dist. Absent or failed scanners leave content quarantined; only clean results unlock reads. Demo administrative approval is not a scan result. Browser files are unencrypted local test data. Never upload real identity documents to the demo.


## 0.6 housing contracts
contracts is a backward-compatible array. Commands: contract.create/decide/void, deposit.simulate/propose/decide. All are audited with existing idempotency and revision controls. Deposit is an independent demo-only amount, excluded from rent receipts and provider settlements. Integrate verified identity, signature evidence and actual escrow/ledger before production; do not reinterpret local approvals or simulated balances as real transactions. Accepted contracts cannot yet be amended or terminated, and legacy bookings without contracts retain their former rules.


## 0.7 boundaries
ApplicationService is transport-neutral and must receive a trusted session-to-domain-actor mapping. It rejects client actor fields, checks admin MFA attestation and rate limits. Do not bind it to the old HTTP identity without explicit migration. IntegrationBoundary adapters are absent by default; missing adapters fail explicitly. Route and AI return schemas are validated. No assistant can issue commands; only public listing summaries are provided and AI requires an adult opt-in.
Outbox is at-least-once with leases/retries/dead-letter status; the provider must implement delivery idempotency. It is not linked to domain notifications or a scheduler yet. verifyWebhook is a generic signature helper, not a payment provider integration. TrackingController is unbound and must use a verified driver session; native background permissions and plugins are not configured.
DocumentVault canRead is an optional trusted server-side authorization callback for order-related document access, with deny-by-default. Never accept this callback or an admin role from a client payload. Domain document metadata approval remains explicitly demo-only.
The journal and invoices are demo accounting, not a tax-compliant ledger. Retention/erasure only affects the local domain records described in the UI, not remote identity/backups/financial contracts. Configure approved retention periods and legal holds before production.
