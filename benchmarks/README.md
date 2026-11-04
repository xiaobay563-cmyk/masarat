# Masarat capacity planning check

Run from the repository root with Node 24:

```sh
LOAD_OUTPUT=docs/CAPACITY_ACCEPTANCE_0.26.json node benchmarks/capacity.mjs
```

The script creates its own temporary database and server on port 18130. It never contacts production. Override LOAD_PORT if occupied. LOAD_USERS and LOAD_TRIPS default to 5000 and 500; smaller numbers are smoke tests, not the N03 acceptance workload.

Acceptance: all 5000 authenticated business reads and all 500 concurrent position updates succeed, all 500 positions persist, per-account order ownership is correct, audit chain and event count agree, and no unhandled request fails. Peak outstanding requests and separate phase timings are recorded. Session fixtures bypass registration and password hashing. The trip data is a minimal synthetic in-progress fixture, not a full production catalog. Do not use the result to claim production capacity, sustained telemetry throughput, simultaneous booking-write throughput, or the separate N01 mobile response target.

Measurements include local loopback without TLS; read-latency percentiles include queueing. The reported per-second number describes the one read burst, not guaranteed long-term throughput. The server process's peak resident memory comes from Linux /proc; it is null when that optional source is unavailable. Missing memory telemetry does not discard successful capacity measurements. The CI run mounts only this script and writes evidence outside the container; no live credentials are needed.

Run functional regressions separately to avoid contaminating the load measurement with another CPU-intensive test process:

```sh
node --test --test-concurrency=1 tests/*.test.mjs
```
