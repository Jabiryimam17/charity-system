# Execution & Verification Protocol

## Goals

The protocol aims to:

* Reduce corruption and collusion.
* Ensure funds are spent according to approved plans.
* Verify that purchased materials actually reach beneficiaries.
* Make fraud detectable even when some participants collude.
* Remain practical and scalable with limited human resources.

The protocol does not attempt to eliminate all corruption. Instead, it increases the cost and risk of fraudulent behavior while keeping the system usable.

---

# Phase 1: Planning

A planner from the sponsoring religious/community organization creates a detailed project plan.

The plan is decomposed into a tree structure:

```text
Project
├── Step
│   ├── Substep
│   └── Substep
└── Step
```

The leaves of the tree are called **Bundles**.

Bundles are the smallest executable units.

Example:

```text
Build Water Well
├── Site Survey
├── Digging
├── Concrete Work
└── Pump Installation
```

---

## Bundle Requirements

Every bundle must contain:

* Description
* Estimated Budget
* Dependencies
* Expected Duration
* Risk Level
* Acceptance Criteria
* Required Evidence

Example:

```text
Pump Installation

Acceptance Criteria:
- Pump installed
- Water flow >= 50 L/min

Required Evidence:
- Photos
- Video
- Receipt
- Verifier Signature
```

---

# Phase 2: Expert Review

Independent experts review the proposal.

Experts may:

* Suggest changes
* Identify missing steps
* Flag unrealistic assumptions
* Recommend improvements

The planner updates the proposal accordingly.

---

# Phase 3: Community Validation

After expert review:

* Beneficiaries rate the proposal.
* Experts rate the proposal.

If the rating falls below the minimum threshold:

```text
Proposal → Revision Required
```

The planner must resubmit.

Otherwise:

```text
Proposal → Approved
```

---

# Phase 4: Neighbor Community Review

The approved proposal is reviewed by neighboring religious/community organizations.

Purpose:

* Detect local fraud.
* Validate local feasibility.
* Identify fake beneficiaries.
* Identify suspicious planning assumptions.

---

# Phase 5: Dependency Graph Creation

The planner defines execution dependencies.

Example:

```text
Survey → Digging
Digging → Concrete
Concrete → Pump Installation
```

This forms a Directed Acyclic Graph (DAG).

Bundles without dependencies may execute in parallel.

---

# Phase 6: Supplier Price Discovery

For each bundle requiring materials:

A supplier is selected randomly using score-weighted selection.

Higher reputation suppliers have a greater probability of selection.

This supplier becomes the Primary Supplier.

The Primary Supplier submits:

* Price
* Availability
* Delivery Estimate

---

# Phase 7: Price Confirmation

Additional nearby suppliers are selected as Confirmers.

Confirmers do not compete for the order.

They only provide pricing information.

Purpose:

* Detect inflated prices.
* Detect supplier-planner collusion.
* Establish market price confidence.

The system calculates:

* Expected market range
* Confidence score
* Anomaly score

If the price is significantly outside the acceptable range:

```text
Bundle → Manual Review
```

Otherwise:

```text
Price → Approved
```

---

# Phase 8: Escrow Reservation

After price approval:

The approved amount is reserved in the escrow contract.

State:

```text
FUNDS_RESERVED
```

Funds cannot yet be spent.

---

# Phase 9: Executor & Verifier Selection

The system randomly selects:

* Executor
* Purchase Verifier (Verifier A)

Selection occurs shortly before execution.

Participants do not know future assignments beforehand.

Purpose:

* Reduce pre-arranged collusion.
* Increase uncertainty for attackers.

---

# Phase 10: Purchase Scheduling

The executor chooses a purchase window.

Example:

```text
June 10
10:00–12:00
```

The schedule is recorded.

---

# Phase 11: Supplier Revelation

The supplier identity is revealed only near the scheduled execution time.

Purpose:

* Reduce advance coordination.
* Reduce collusion opportunities.

---

# Phase 12: Purchase Authorization

At the scheduled time:

* Executor signs.
* Verifier A signs.

A 2-of-2 authorization is required.

Only after both signatures:

```text
Escrow → Supplier Payment
```

is executed.

Neither party can release funds alone.

---

# Phase 13: Evidence Submission

Immediately after purchase:

Evidence is uploaded.

Required evidence may include:

* Receipt
* Invoice
* Photos
* Video
* Delivery documentation

Files are stored on IPFS.

The system stores:

* IPFS hashes
* Bundle ID
* Timestamp
* Signatures
* Supplier reference

in the audit ledger.

---

# Phase 14: Warehouse Verification

When materials arrive:

A second independent verifier is selected.

This verifier becomes Verifier B.

Verifier B confirms:

* Materials arrived.
* Quantities are correct.
* Items match specifications.
* Delivery actually occurred.

Verifier B submits:

* Photos
* Verification report
* Signature

---

# Phase 15: Bundle Completion Verification

The bundle is evaluated against its predefined Acceptance Criteria.

Verification is based on objective requirements defined during planning.

Example:

```text
Water Pump Installed
```

is not sufficient.

Instead:

```text
Pump installed
Water flow >= 50 L/min
Operational for 30 minutes
```

must be verified.

---

# Phase 16: Bundle Closure

If:

* Purchase verified
* Delivery verified
* Acceptance criteria satisfied

then:

```text
Bundle → Completed
```

and recorded permanently.

---

# Phase 17: Risk-Weighted Auditing

Because human auditors are limited, not all bundles are audited.

Completed bundles enter an audit pool.

Audit probability is determined by:

* Bundle value
* Risk level
* Supplier reputation
* Verifier reputation
* Historical fraud signals
* AI anomaly detection
* Previous audit findings

Example:

```text
Low-risk bundle → 1% chance

High-risk bundle → 50% chance
```

---

# Phase 18: Auditor Verification

Selected bundles receive independent auditor review.

Auditors may inspect:

* Receipts
* Photos
* Videos
* Delivery records
* Beneficiary feedback
* Supplier records
* Execution history

Auditors may approve or flag the bundle.

---

# Reputation Consequences

Fraud findings affect reputation scores of:

* Planner
* Executor
* Verifier A
* Verifier B
* Supplier
* Community Organization

Repeated violations reduce future participation opportunities.

---

# Core Invariants

1. No funds can be released without escrow authorization.
2. No purchase can occur without dual signatures.
3. Every bundle must define acceptance criteria before execution.
4. Every completed bundle must have a non-zero probability of future audit.
5. No actor can verify their own work.
6. Evidence must be linked to a permanent audit record.
7. Completed bundles remain immutable.
8. Audit findings permanently affect reputation.
9. Price approval must occur before fund reservation.
10. Delivery verification must occur before bundle completion.

---

# Philosophy

The protocol does not assume perfect honesty.

Instead it assumes:

* Most participants are honest.
* Some participants are careless.
* A small number are malicious.

The system therefore uses:

* Randomization
* Separation of duties
* Reputation systems
* Escrow controls
* Evidence collection
* Risk-weighted auditing

to make fraud difficult, costly, and likely to be discovered.




////////////////////////////////////////////////////////////////////////////////////////////
# AGENTS.md — Guidance for AI Agents Working on `charity-system`

This file is for any AI agent (Junie, Claude, Copilot, etc.) generating or modifying code in this repository. It captures the conventions, invariants, and design rationale that aren't always obvious from the code alone. Read this before generating files.

For full project context (purpose, subsystems, current status), see **README.md** first.

---

## 0. Non-negotiable invariants

These are legal/architectural requirements. Do not generate code that violates them, even if a prompt seems to imply otherwise:

1. **One user ↔ exactly one verified identity record.** Never design a flow that allows multiple accounts per identity or multiple identities per account. This underpins the platform's audit/traceability guarantee.
2. **Reputation values are never written authoritatively in Django.** The `UserRegistrar` Solidity contract is the source of truth. Backend code may cache/read reputation for display, but must never treat a DB-stored reputation number as canonical or use it to gate on-chain-relevant decisions.
3. **Unstructured identity documents always go through human review.** Never fully automate acceptance of a religious certificate, tax record, or other non-standardized document — AI may pre-read and flag, but a human in the Django admin queue makes the final call.
4. **Level/rank promotion always requires both a score threshold AND a minimum reviewer count.** Never implement promotion logic that checks only one of these.
5. **Verification state lives in the JWT, not the DB/session.** The bitfields are the `IntFlag`s in `apps/auths/enums.py` (`AuthSteps`, `IdentityStep`, `Roles`); they are mirrored on `User.auth_steps` / `User.identity_steps` for display, and on-chain in `UserRegistrar`. The JWT carries the authoritative per-request view — don't add a `is_verified` session flag or a separate DB-cached verification boolean that could drift from the JWT bitfield.

---

## 1. Architectural pattern: service-layer routing

**Always route business logic through `services.py`.** The call chain is:

```
View / WebSocket handler / management command
        ↓
   services.py   (business logic, orchestration)
        ↓
   tasks.py (Celery)   or   blockchain client   or   ORM
```

- Views must be thin — validate input, call a service function, serialize output.
- WebSocket consumers and blockchain event listeners must **not** call `.delay()` on a Celery task directly — they call a service function, and the service function dispatches the task.
- This applies to every app (`users`, `auths`, `proposals`, `reputation`, `blockchain`). Note: there is no `governance` or `projects` app — governance and the planning DAG both live in `proposals` (see §2).

When generating a new feature, always ask: *"Where does the service function live, and what does the view/handler actually do besides call it?"* If a view has real business logic in it, move it to `services.py`.

---

## 2. App structure

The actual apps under `backend/apps/`:

```
apps/
  users/        # User(AbstractUser) [auth_steps, identity_steps, address_hash], Config
  auths/        # login/JWT (RS256), TOTP, WebAuthn step-up, identity verification,
                #   enums (AuthSteps / IdentityStep / Roles), human review queue
  proposals/    # governance AND the planning DAG:
                #   Proposal, ProposalReview, ProposalRoleScoreset, ProposalComment,
                #   TemporaryPromotion, PromotionHistory, Project, ProjectNode,
                #   NodeDependency, EvidenceRecord
                #   services/: dag_service, completion_service, level_service,
                #     question_generator, review_service, submit_review
                #   jobs/: momentum_promotion, random_promotion
  reputation/   # on-chain translation layer (chain is source of truth):
                #   UserRole / GovernanceProcess / ReputationCriterion mappings,
                #   Score, ScoreEvents; services/: chain_service, role_service
  blockchain/   # Web3 clients + event ingestion:
                #   listeners/websocket.py, jobs/{ws_listener,polling_listener}.py,
                #   handlers/UserRegistrarHandlers.py, block_tracker, models, tasks
  utils/        # shared helpers (e.g. email_manage)
```

`procurement` (supplier price validation) is planned but **not yet an app**.

Each app follows: `models.py`, `urls.py`, `views/` (split per concern), `services.py` (or a `services/` package), `tasks.py` (where relevant), `tests/`, `migrations/`. `admin.py` exists where a human review queue is needed (notably `auths` `DocumentReview`).

---

## 3. Auth & Identity Verification — implementation notes

### Verification bitfields (`apps/auths/enums.py`)
```python
class AuthSteps(IntFlag):       # mirrored on User.auth_steps + on-chain auth_steps
    NONE       = 0
    EMAIL      = 1 << 0
    WALLET     = 1 << 1
    TOTP       = 1 << 2
    WEBAUTHN   = 1 << 3

class IdentityStep(IntFlag):    # mirrored on User.identity_steps + on-chain identity_steps
    NONE                 = 0
    GOVERNMENT_ID        = 1 << 1
    TAX_DOCUMENT         = 1 << 2
    RELIGIOUS_CERTIFICATE = 1 << 3

class Roles(IntFlag):           # DONATOR, BENEFICIARY, RELIGIOUS_LEADER, PLANNER, EXECUTOR, AUDITOR, VERIFIER
    ...
```
- These bitfields are the authoritative per-request verification/identity/role state — encoded into the JWT payload, decoded per-request, not read from DB as the source of truth. `User.auth_steps` / `User.identity_steps` mirror them for convenience/display.
- When adding a new verification method, add a new flag bit in the relevant `IntFlag`; don't repurpose existing bits. The same bit positions are used on-chain in `UserRegistrar` (`identity_steps` / `auth_steps`), so don't shift them.
- WebAuthn (`django-otp-webauthn`) is for **step-up auth on sensitive actions only** — do not wire it into the primary login flow.

### Identity document resolution — priority chain
When writing or extending identity verification code, preserve the strict fallback order:
1. Try **Fayda QR** parsing first (MOSIP-based, Ethiopia).
2. If unavailable/unreadable, try **MRZ parsing**.
3. If unavailable/unreadable, fall back to **Google Cloud Vision OCR**.

Do not reorder or parallelize this chain — it's ordered by trust/structure level, not just availability.

### Human review queue
- Unstructured document types → AI pre-read (extract fields, flag anomalies) → **Django admin panel** queue → human decision.
- Never add a code path that auto-approves an unstructured document based on AI confidence score alone.

---

## 4. Governance & Proposals — implementation notes

This subsystem lives in **`apps/proposals`** (there is no `governance` app). Reputation bookkeeping lives in `apps/reputation`.

- Proposal lifecycle state machine: draft → submitted → under review → promoted/rejected → archived.
- AI-generated clarifying questions come from **OpenRouter** — treat this as a pluggable LLM provider call inside `services/` (see `question_generator.py`), not embedded in views.
- **Two Celery Beat jobs** (registered in `CELERY_BEAT_SCHEDULE`), don't merge them into one:
    - Momentum promotion: `jobs.tasks.run_momentum_promotion_task` — midnight (00:00).
    - Random promotion: `jobs.tasks.run_random_promotion_task` — 00:30.
- Every promotion/rejection event must be written to `PromotionHistory` — this is the audit trail. Don't skip this table for "minor" state transitions. (`TemporaryPromotion` is the active/in-flight record; `PromotionHistory` is the permanent log.)

### Reputation — on-chain, backend (`apps/reputation`) is translation only
- Weight function shape: `f(process, role, criterion)` → three-dimensional, matching the `weights[process][role][criterion]` mapping in the `UserRegistrar` contract. When adding a new process/role/criterion, add a row to `GovernanceProcess` / `UserRole` / `ReputationCriterion` (string `key` → on-chain `chain_id`); don't hardcode uint IDs in Python.
- `ScoreEvents`/`Score` cache on-chain `ScoreUpdate` events for read/display only — never treat them as canonical.
- Reputation curve: `percentage ** exponent`, default `exponent = 2` (`REPUTATION_CURVE_EXPONENT` in settings). If asked to make leveling "harder" or "easier," adjust `exponent`, don't rewrite the curve shape unless explicitly asked.
- Promotion logic must check **both** score threshold and minimum reviewer count — see invariant #4 above.

---

## 5. Project Planning DAG — implementation notes

This subsystem lives in **`apps/proposals`** (models: `Project`, `ProjectNode`, `NodeDependency`, `EvidenceRecord`; services: `dag_service.py`, `completion_service.py`). There is no `projects` app.

### Node model
- Single `ProjectNode` model. Do **not** create separate `Step`/`Bundle` models — a node is a "step" if it has children, a "bundle" if it doesn't (`is_leaf` is the structural check, not a stored type field).
- Fields across all nodes: `title, description, completion_action, estimated_budget, expected_duration, risk_level, acceptance_criteria (JSON list), required_evidence (JSON list), status`, plus assignment FKs `executor, verifier_a, verifier_b, supplier`.
- Statuses (`NodeStatus`): `DRAFT, APPROVED, RESERVED, EXECUTING, COMPLETED, MANUAL_REVIEW`.
- `ProjectNode.save()` raises `ValidationError` if you try to mutate a node already in `COMPLETED` — completed nodes are immutable (core invariant #7). Respect this; don't add bypass paths.

### Dependencies
- `NodeDependency` models edges (with same-project and no-self constraints, and cycle detection on save via `clean()`).
- `dag_service.py` owns graph queries: `has_cycle`, `topological_order`, `get_ready_nodes`.
- `completion_service.py` owns completion bubble-up: `try_complete_node(node)` (recursive parent completion once all children complete). Keep completion logic here, not in the model or views.
- Any new DAG-related logic (e.g. critical path calculation, budget rollups) belongs in `dag_service.py` / `completion_service.py`, not scattered across views or models.

### Frontend (React Flow) conventions
- Node card: status badge + title + budget only — keep it minimal, details live in the panel.
- Clicking a node → 400px slide-in panel.
    - Panel is **read-only** unless node status is `DRAFT`.
- Six collapsible sections, each with **status-conditional visibility** (don't show "Evidence Records" on a node that hasn't started, etc.):
    1. Details
    2. Planning
    3. Criteria and Evidence
    4. Assignments
    5. Evidence Records
    6. Audit
- Styling: **Tailwind only** — no component libraries (no MUI, Chakra, Ant Design, etc.).

---

## 6. Blockchain integration — implementation notes

- Contract dev via **Foundry**; source is `blockchain/src/User-Registral.sol` (filename typo, but the contract defined inside is `UserRegistrar`). Compiled artifacts live in `blockchain/out/`.
- Settings keys: `WEB3_PROVIDER_URL`, `WEB3_WEBSOCKET_URL`, `USER_REGISTRAR_CONTRACT_ADDRESS` — always read from Django settings, never hardcode addresses/URLs.
- Event listening lives in `apps/blockchain/`: `listeners/websocket.py` (primary, `AsyncWeb3` subscription) and `jobs/polling_listener.py` (fallback via `get_logs`), with event handling in `handlers/UserRegistrarHandlers.py` and block cursor state in `block_tracker.py`/`Config.last_block`. Both paths are registered as Celery Beat tasks (`run_websocket_listener_task`, `run_polling_listener_task`). Implement both paths behind the same service entry point so callers don't care which transport delivered the event.
- Blockchain event handlers dispatch Celery tasks only through `services.py` (see §1).

---

## 7. Testing conventions

- `pytest` + `pytest-django`.
- For anything involving wallet/signature logic, use dynamic keypairs via `Account.create()` — never hardcode a test private key or address.

---

## 8. Junie prompt-generation conventions

When asked to produce a Junie prompt (rather than code directly), include:
- Exact data shapes (TypeScript-style interfaces or JSON shape) for props/API responses.
- Callback signatures (what fires, with what payload, on what user action).
- Styling conventions to follow (Tailwind utility classes, no component libraries, spacing/sizing conventions already established e.g. 400px slide-in panel width).
- Component behavior under each relevant status/state (e.g. read-only vs. edit mode tied to `DRAFT` status).
- Explicit instruction to follow the existing six-section collapsible panel pattern when touching `ProjectNode`-related UI, or the equivalent established pattern for the subsystem in question.

Junie is treated as an **execution agent**: it should receive a fully-specified prompt, not be asked to make architectural decisions. Architectural decisions are made in the design/Q&A phase before the prompt is written.

---

## 9. Terminology mapping (for agents unfamiliar with Django, coming from Express.js)

| Express.js concept | Django/DRF equivalent |
|---|---|
| Router | `urls.py` |
| Middleware stack (`app.use()`) | Middleware classes, DRF authentication/permission classes |
| Mongoose/Sequelize model | Django ORM model (`models.py`) |
| Controller | View / ViewSet |
| Service module | `services.py` (same name, same role) |

Use this mapping when explaining Django-specific code to context that assumes Node/Express background, or when translating a request phrased in Express terms into the right Django construct.

---

## 10. What NOT to do

- Don't create a `Step` or `Bundle` model — use the single `ProjectNode` (in `apps/proposals`) + structural inference (`is_leaf`).
- Don't call Celery tasks directly from views/consumers/management commands — go through `services.py`.
- Don't treat DB-cached reputation as canonical — the chain is the source of truth.
- Don't auto-approve unstructured identity documents — human review is mandatory.
- Don't reorder the Fayda QR → MRZ → OCR fallback chain.
- Don't merge the two Celery Beat promotion jobs into one.
- Don't skip `PromotionHistory` writes on proposal state transitions.
- Don't introduce a frontend component library — Tailwind + React Flow only.
- Don't hardcode blockchain addresses/URLs — read from Django settings.