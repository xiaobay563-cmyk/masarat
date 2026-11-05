# Payment boundary and atomic application — 0.29

`PaymentService` is server-only, with no public HTTP route or live gateway binding. It does not prove real collection. PAY02 remains partial until the selected provider, checkout session, signature adapter and production callback acceptance are connected.

## Intent creation

Instantiate with the authoritative DomainStore and call createIntent with an authenticated server actor ID and exactly orderId, key, expectedRevision. Never take actorId from a browser payload. No browser amount/currency is accepted. The service obtains integer baisa and OMR from the stored accepted order, validates ownership, current revision, checkout consent, provider eligibility, order period, guardian consent and content restrictions using the shared domain rules. The immutable reference, pending payment, idempotency mapping and audit entry commit together. Repeating a request key returns its prior reference; another key cannot create a second pending charge.

The generic BusinessAPI and ApplicationService reject payment.prepare. A future HTTP checkout endpoint must authenticate and throttle before calling this service. Keep testMode true for contract tests; false requires an explicitly supplied synchronous verifyEvent adapter. A selected provider must have its real signing scheme verified before normalization. No provider is assumed to support the synthetic HMAC contract.

## Verified final events

Normalized fields: version=1, provider, merchant, eventId, reference, orderId, transactionId, positive integer amountBaisa, currency=OMR, status=captured|failed. Identifiers are ASCII letters/numbers/underscore/dot/colon/hyphen, at most 100 characters. The default synthetic HMAC contract signs timestamp + '.' + rawBody (timestamp milliseconds, ±5 minutes); it is for contract tests, not a live provider specification. verifyEvent receives the raw body and verification parameters and must reject unauthenticated data before returning a normalized final event.

PaymentInbox shares the SAME SQLite connection with PaymentService. Receipt, immutable outcome, application marker, payment result, notification, balanced journal, revision and hash-chain audit are one transaction. Identical events and equivalent outcomes under different event IDs apply once. Colliding event IDs, reused transactions, changed amounts, merchants or references, and contradictory final outcomes fail without a partial write. Old receipts without an application marker are not falsely reported as applied; their first successful business application sets the marker atomically.

receive returns appliedToBusiness for durable application; settled is true only for an applied captured outcome. Neither field means bank payout or tax invoicing. A final failure permits a NEW intent/reference; unresolved pending results continue to block cancellation, repricing and another charge. Provider timeouts must be resolved by authenticated inquiry/reconciliation, never by an invented local failure.

## Ledger and limits

Test payments retain cash_demo and test=true. Adapter-mode captures use payment_clearing:<provider> against customer_liability, with test=false. Earning entries inherit the payment flag. This is an internal record of the provider result, not confirmation that money reached a bank account. Refunds, reversals, payout, subscriptions and split payments need their own verified adapters; this final-result inbox does not implement them.

Do not use asynchronous hooks inside the SQLite transaction, iterate receipts as an unguarded settlement worker, accept browser return parameters as proof of payment, or put signing secrets in web/mobile bundles. Test providers and synthetic events in the tests are never real financial transactions.

Evidence: payment-inbox.test.mjs plus payment-service.test.mjs. Fault injection verifies full rollback. Two independent workers race the same intent and callback, producing one payment and one journal. No live provider was contacted.
