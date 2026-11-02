# Prepared payment inbox contract — 0.17

This module is unbound: no HTTP route, gateway credentials, checkout session, trusted identity linkage, or ledger settlement is enabled. It does not prove real collection. PAY02 remains partial.

`server/payment-inbox.mjs` accepts a version-1 normalized contract for future server adapters. It uses the existing HMAC-SHA256 contract over `timestamp + '.' + rawBody` (timestamp in milliseconds, ±5 minutes). A selected payment provider must have its authentic signing scheme verified by a server adapter before using its normalized events; do not assume a provider implements this contract. Never put the signing secret in the web/mobile bundle.

Trusted checkout must register the immutable reference, order ID, amount in integer baisa and OMR currency from authoritative server data before submitting payment. Browser-return parameters are not proof of payment and must not create intents or receipts.

Accepted fields: version=1, configured provider and merchant, eventId, reference, orderId, transactionId, amountBaisa, currency=OMR, status=captured|failed. Identifiers use ASCII letters, numbers, underscore, dot, colon or hyphen, maximum 100 characters. Final failure requires a fresh checkout reference to retry. Pending events, refunds and reversals require separate adapters; this inbox rejects them.

Receipt insertion and outcome validation share a SQLite transaction. Identical event replay succeeds without a new receipt. Event ID collision, altered amount/order/reference/merchant, reused transaction across orders, and conflicting terminal outcomes are rejected. Equivalent outcomes with different event IDs are recorded as duplicate outcomes; downstream settlement must deduplicate by provider and transaction, never by event alone. Only normalized allowlisted fields are persisted; unknown raw fields are excluded.

Every receive result explicitly returns `settled:false`. Future integration must atomically apply a verified outcome to the authoritative order/payment/ledger, validate current order eligibility, and acknowledge processing durably. Simply iterating receipts is not a safe settlement worker. Restrict module access to trusted server code, rate-limit any eventual endpoint, rotate secrets, and use the provider's actual verification contract before enabling collection.

Evidence: six focused tests in `tests/payment-inbox.test.mjs`, results `docs/PAYMENT_INBOX_RESULTS_0.17.txt`. Test signatures and generated synthetic events do not represent a live provider.
