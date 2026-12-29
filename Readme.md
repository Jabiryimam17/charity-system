# Charity Platform (in progress)

Traceable public-fund infrastructure built around verifiable accounting and incentive design: one verified identity per account, on-chain reputation as the single source of truth, DAG-based execution plans with immutable completed units, and an anti-collusion protocol for choosing suppliers and verifiers.

## Core Design Principles

- **Canonical state lives on-chain.** The `UserRegistrar` Solidity contract is the source of truth for reputation and verification bitfields. PostgreSQL holds an append-only event log (`ScoreEvents`) and a derived read table (`Score`)—never an authoritative copy.
- **Idempotent ingestion.** Every indexed log is deduplicated on `(tx_hash, log_index)` and tracked behind a transactional block checkpoint (`select_for_update()`), so retries and overlapping WebSocket/polling runs do not double-count deltas.
- **Adversarial by default.** Randomness, separation of duties, dual thresholds, and immutable completed records are used so collusion requires breaking multiple independent checks rather than trusting a single actor.
- **Automate extraction, keep judgment human.** Structured inputs (QR, MRZ, on-chain state) are processed automatically; unstructured identity documents go through AI pre-read and a human review queue, and LLM outputs use strict JSON parsing with deterministic fallbacks.

## Status

| Subsystem | State | Notes |
|---|---|---|
| Auth (wallet signature, email OTP, TOTP, WebAuthn step-up, RS256 JWT) | Implemented | `IntFlag` bitfields carried in JWT and mirrored on-chain |
| Identity verification (Fayda/MOSIP QR → MRZ → Google Vision OCR) | In progress | Priority-chain bug in `verify_identity()`; QR signature check not yet implemented |
| On-chain reputation contract (`UserRegistrar`, Foundry) | In progress | 3D weights `weights[process][role][criterion]` + `calc_score()`; `get_scores()` return mismatch and no Foundry test suite yet |
| On-chain event pipeline (WebSocket + polling fallback → Celery → Postgres) | In progress | Components wired, not yet running end to end (see known bugs below) |
| Proposals & reputation translation layer (`apps/proposals`, `apps/reputation`) | WIP (`execution` branch) | Atomic score aggregation, dual-gate promotion, OpenRouter clarifying questions; scheduled promotion jobs drafted |
| Execution DAG planner (`ProjectNode`, `NodeDependency`, React Flow UI) | WIP (`execution` branch) | Cycle detection, topological sort, ready-node query, recursive completion, immutability on `COMPLETED` |
| Expert review & beneficiary comments (`apps/reviews`) | WIP (`execution` branch) | On-chain weighted scoring, self-review block, one review per `(expert, node)` |
| Private supplier & verifier selection | Designed | Spec v1 with explicit attack analysis below (not yet built) |
| Escrow, tickets, disputes, ML price validation, monitoring/dashboards | Designed / planned | Not yet built |

## On-Chain Data & Accounting Pipeline

```text
UserRegistrar (Solidity)
  └─ ScoreUpdate(address user, uint8 role, uint8 criterion, int32 score_delta)
        │
        ├── Primary:  AsyncWeb3 WebSocket subscription (listeners/websocket.py)
        └── Fallback: Bounded HTTP get_logs polling (jobs/polling_listener.py)
                        └─ BlockTracker (ListenerState row, select_for_update(), BLOCK_TRACKER_RANGE)
              │
              ▼
       Topic0 router (routers.py) → ScoreUpdateHandler (handlers/UserRegistrarHandlers.py)
              │
              ▼  (via UserService — handlers never dispatch Celery directly)
       Celery task: update_user_score_task (apps/users/tasks.py)
         1. Skip if ScoreEvents(tx_hash, log_index) already exists
         2. Resolve integer chain IDs → GovernanceProcess / UserRole / ReputationCriterion
         3. Append ScoreEvents row (tx_hash, log_index, block_number, block_timestamp, delta)
         4. Update materialized Score cache (monotonic last_update)
```

### Known bugs & open correctness gaps

Documented here rather than hidden, since accounting correctness depends on fixing them before live traffic:

- `ScoreEvents.tx_hash` is `max_length=42` (should be `66` for a `0x`-prefixed 32-byte Ethereum hash), and `(tx_hash, log_index)` needs a DB-level `UniqueConstraint` to close concurrent-worker races.
- `ScoreUpdateHandler` instantiates a bare `Web3()` with no RPC provider when falling back to `eth.get_block(block_number)` for timestamps.
- `UserRegistrar.get_scores(address, uint8)` returns a nested mapping as `int32` (needs fixing or removal before deployment), and `chain_service.update_score` sets a placeholder `gas: 10000`.
- `apps/proposals/jobs/{momentum,random}_promotion.py` contain draft ORM typos (`expires_at_lte`, `flag=True`) and `random_promotion` / `momentum_promotion` are not yet verified end to end.
- `verify_identity()` currently calls `extract_id_fields()` twice instead of trying `extract_fayda_qr()` first, and QR cryptographic signature verification is not yet implemented.
- No automated `forge test` suite yet for `UserRegistrar`, and no observability stack (metrics/alerting for indexer lag or dropped WS subscriptions) yet.

## Mechanism Design & Anti-Collusion

### 1. Implemented / WIP safeguards

- **Three-dimensional reputation weights:** On-chain `calc_score(user, process, role)` aggregates `scores[user][role][c]` weighted by `weights[process][role][c]` and normalized over `[min_score, max_score]`. Backend DB rows map readable string keys to on-chain integer IDs—no hardcoded IDs in Python.
- **Dual-gate level promotion (`apps/proposals/services/submit_review.py`):** Advancing a proposal requires **both** a weighted score threshold **and** a minimum reviewer count, updated inside `transaction.atomic()` with `select_for_update()` on the proposal and `ProposalRoleScoreset` rows:
    - `L1 → L2`: ≥ 3 reviewers and avg ≥ 0.40
    - `L2 → L3`: ≥ 7 reviewers and avg ≥ 0.55
    - `L3 → L4`: ≥ 12 reviewers and avg ≥ 0.70
    - `L4 → L5`: ≥ 20 reviewers and avg ≥ 0.85
- **Anti-starvation scheduling (drafted):** Two separate Celery Beat jobs—momentum promotion (00:00 UTC) and random promotion (00:30 UTC)—surface neglected proposals and log every transition to `PromotionHistory`.
- **Conflict-of-interest & immutability invariants:** Planners cannot review their own project nodes; `(expert, node)` reviews are unique; `ProjectNode.save()` raises `ValidationError` on any mutation once `status == COMPLETED`; `NodeDependency` enforces same-project, no-self, and DFS cycle checks on save.

### 2. Private supplier & verifier selection (design v1)

**Goal:** Choose suppliers and verifiers via a publicly verifiable, score-weighted lottery while keeping the winner hidden until execution approaches—reducing favoritism, bribery, and advance collusion.

Full specification: `docs/selection-protocol.md` *(linked once added to this branch)*.

1. **Register.** Participants submit a wallet, region, and contact details; real identities stay off-chain.
2. **Commit the pool.** A hash of eligible IDs, scores, and regions is written on-chain.
3. **Draw randomness.** The contract requests verifiable randomness from a VRF (e.g., Chainlink VRF).
4. **Select and prove.** The backend executes the shuffle privately and produces a ZK proof that the shuffle is a valid permutation, restricted to the target region, and follows the weighted draw.
5. **Store a commitment.** The contract verifies the proof and records only `Poseidon(winnerID, selectionId, secretSalt)`.
6. **Notify privately.** The selected winner accepts or declines off-chain.
7. **Reveal or claim.** Near execution time the winner opens the commitment or claims from a fresh wallet; a nullifier prevents double claims.

Dispute auditors use a **public** VRF draw because they must operate openly with all parties.

#### Open attack vectors in v1

| Vulnerability | Planned fix |
|---|---|
| Backend shuffles *after* seeing VRF output, enabling seed-grinding / reshuffling until a favorite wins | Commit a backend secret seed *before* requesting VRF randomness; derive the shuffle from both inside the circuit |
| Proof is not bound to the committed candidate pool | Expose the pool commitment as a public input and recompute it inside the circuit |
| Backend knows `winnerID` and `secretSalt`, so it can claim on the winner's behalf | Require each participant to register a commitment to their own secret, needed to reveal or claim |
| `Poseidon(winnerID, selectionId)` is brute-forceable over a small ID set | Derive the nullifier from the participant's private secret |

## Architecture & Engineering Notes

- `backend/` — Django 6, DRF, PostgreSQL (`search_path=charity_app,public`), Celery + Redis, Web3.py, `pytest` + `pytest-django` (16 test files across `auths`, `proposals`, and `users`, using dynamic `Account.create()` keypairs rather than hardcoded test keys).
    - `apps/users` — `User` (`auth_steps`, `identity_steps`, `address_hash`), idempotent score-event task
    - `apps/auths` — RS256 JWT, email OTP, TOTP, WebAuthn step-up, identity verification priority chain
    - `apps/blockchain` — WebSocket + polling listeners, `BlockTracker`, topic0 router, event handlers
    - `apps/reputation` — on-chain key-to-ID translation tables, `ScoreEvents`, `Score`, `chain_service`
    - `apps/proposals` — governance lifecycle, dual-gate promotion, OpenRouter/OpenAI-compatible question generator (strict JSON parse + static fallback), `dag_service` (`has_cycle`, `topological_order`, `get_ready_nodes`), `completion_service` (recursive parent completion)
    - `apps/reviews` — expert reviews and beneficiary comments
- `blockchain/` — Solidity (`User-Registral.sol`), Foundry build artifacts
- `frontend/` — Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, `ethers` v6, React Flow (`@xyflow/react`) DAG planner

All entry points (views, listeners, jobs) route business logic through `services.py` / `services/` rather than dispatching Celery tasks or chain calls directly.

## Local Setup

PostgreSQL schema required: `charity_app`.

Key environment variables (loaded via `backend/.env`):
- **Database:** `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`
- **Blockchain:** `WEB3_PROVIDER_URL`, `WEB3_WEBSOCKET_URL`, `BLOCK_TRACKER_RANGE`, `USER_REGISTRAR_CONTRACT_ADDRESS`
- **Async workers:** `CELERY_BROKER_URL`, `CELERY_RESULT_BACKEND`
- **Email / Auth:** `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `JWT_PRIVATE_KEY_PATH`, `JWT_PUBLIC_KEY_PATH`
- **OCR / AI:** `backend/gcloud-key.json` (currently set directly via `GOOGLE_APPLICATION_CREDENTIALS` in `settings.py`), plus optional `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENROUTER_MODEL`

> `backend/requirements.txt` is currently missing a few runtime packages used in the codebase (`python-dotenv`, `django-otp`, `django-otp-webauthn`, `django-extensions`, `pyotp`, `qrcode`, `pyzbar`, `Pillow`, `openai`, `google-cloud-vision`).

```bash
cd frontend && npm install && npm run dev
```
