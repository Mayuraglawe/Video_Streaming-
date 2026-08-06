# Decision-Making Rules — Distributed Video Streaming Platform

A filter to run every suggestion through — mine, another AI agent's, a tutorial's, a teammate's — before it gets adopted into the project. The source of a suggestion is irrelevant; the justification is what matters.

---

## Why this doc exists

This project sits at a specific intersection: it's interview-prep with a stated goal (demonstrate distributed-systems concepts), but it's also a solo build with real time limits. Without a rule set, it's easy to accumulate tools because they sound impressive rather than because they're necessary. This doc is that check, applied consistently regardless of who's suggesting the addition.

---

## The 10 Rules

### Rule 1 — Ask "why is this necessary" before "how do I build it"
Before writing any code for a suggested addition, answer three questions:
1. What specific problem does this solve *in this project*, not in general?
2. What actually breaks if I skip it — or does it just look less impressive?
3. Is there something simpler that solves 90% of the same problem?

Can't answer all three → don't build it yet. Log it as deferred and move on.

### Rule 2 — Every addition must map to something the project actually claims to demonstrate
The original brief names its own syllabus: EDA, Kafka, Object Storage, Redis, CDN, Async Processing, Rate Limiting, Background Workers. A new tool earns a place only if it strengthens one of these claims or is a hard technical requirement (FFmpeg, for example, has no substitute). "It's popular" or "it's more advanced" is not a reason.

### Rule 3 — Cost includes "can I defend this in an interview," not just build time
For any tool or pattern, be able to state what you gained, what you gave up, and why you made that call. If the honest answer is "a tutorial said so," that's a signal to either understand it properly first or remove it.

### Rule 4 — Prefer the boring, well-understood option unless there's a stated reason not to
Already applied in this project: Redpanda over raw Kafka — same interview signal, far less ops pain, chosen for a specific reason. Distinguish "boring because proven" from "boring because outdated" — the former is usually correct, the latter still needs justification.

### Rule 5 — Match complexity to actual current scale, not hypothetical future scale
Already applied: schema-per-service Postgres, not database-per-service. Hypothetical scale ("what if this had a large team") doesn't justify today's operational cost. Revisit only when a real constraint shows up, not speculatively.

### Rule 6 — Any suggestion from an AI agent gets the same scrutiny as any other source
No suggestion — including one from Claude — is accepted purely because of who said it. Ask directly: *why is this necessary, what does it cost, what's the simpler alternative* — and expect a specific answer grounded in this project, not general praise of the tool. If the agent can't ground the answer in Rules 1–5, treat it as deferred, not adopted.

### Rule 7 — Document the decision, not just the outcome
For every non-trivial choice, log the decision, the alternatives considered, why this one won, and what would change the decision later. "I used Redpanda" is a fact. "I chose Redpanda over Kafka because same wire semantics minus Zookeeper ops, and I'd switch to real multi-broker Kafka if the project needed exactly-once delivery guarantees" is an interview answer.

### Rule 8 — Time-box speculative additions separately from core deliverables
Already applied: k3s deferred as "only if time remains after the core architecture is solid." Anything not required to hit the stated project goals goes in a separate backlog — it never blocks the main build.

### Rule 9 — Revisit past decisions only when the context that justified them changes
A single-broker Redpanda setup made sense in Phase 4. If Phase 9 introduces a real throughput requirement that breaks that assumption, revisit it then — not before, and not "just because more is available."

### Rule 10 — Write down what you'd lose by NOT doing it, not just what you'd gain by doing it
This flips the framing from "what's the upside" (easy to oversell) to "what's the actual downside of skipping this" (often smaller than it first looks). If the downside of skipping something is "nothing breaks, it's just less impressive," that's a strong signal it's optional.

---

## Using This With Any AI Coding Agent

When any agent — Claude, ChatGPT, Cursor, Copilot, whatever — suggests adding a tool, pattern, or service, ask it directly:

> "Why is this necessary for this project specifically? What's the simplest alternative? What do I lose if I skip it?"

Expect a specific, project-grounded answer — not general elaboration on the tool's merits. If the agent can't answer against Rules 1–5 above, the suggestion stays in the backlog, not the architecture.

---

## Decision Log Template

Use this for every major choice going forward — copy the row format below.

| Decision | Alternatives considered | Why this one won | What it costs | What I'd lose by skipping it | Trigger to revisit |
|---|---|---|---|---|---|
| | | | | | |

---

## Applied Examples From This Project

Grounding the rules in decisions already made, so the framework isn't abstract.

| Decision | Alternatives considered | Why this one won | What it costs | What I'd lose by skipping it | Trigger to revisit |
|---|---|---|---|---|---|
| Redpanda for event bus | Raw Kafka, NATS JetStream, Redis Streams | Kafka-wire-compatible (real interview signal for partitions/consumer groups/offsets) without Zookeeper/JVM ops burden | Slightly less common in production than real Kafka — some interviewers may ask "why not Kafka" directly | Weakest option (Redis Streams) has no real Kafka story to tell in interviews | If the project ever needed Kafka-specific features Redpanda doesn't support |
| Schema-per-service Postgres | Database-per-service, single shared schema | Real DB-enforced isolation without 9x connection pools/backup targets a solo project doesn't need | Single point of failure across OLTP services — documented as a known limitation | Full DB-per-service isolation, which isn't needed at this scale/team size | If this ever became a multi-team production system |
| Self-hosted MinIO cluster (3-4 nodes) + custom consistent hashing | Just call R2/S3 API directly | The whole point of "distributed storage" as a stated project goal is building the placement/replication logic yourself | Real build time, more moving parts to keep running locally | The single highest-leverage interview talking point in the entire project | None — this is core to the project's stated goal |
| Docker Compose for deployment | k3s / real Kubernetes | Sufficient to demo every resilience self-check (node kill, consumer replay) without adding a second, unrelated interview topic | Doesn't demonstrate K8s-specific concepts (service discovery, declarative scaling) | A K8s talking point, if that's separately valuable to you | Only if time remains after the core architecture is solid |
| Hand-rolled Redis Lua token bucket | Bucket4j or similar library | Interview signal from having implemented the algorithm yourself, not imported it | More code to write and test correctly | A library-backed rate limiter that's less demonstrable in an interview | If correctness bugs keep appearing under real load testing |
| CMAF/fMP4 packaging (single segment set for HLS + DASH) | Separately encode `.ts` for HLS and a different format for DASH | Halves storage and encoding time vs double-encoding, and matches current industry practice | Slightly more setup complexity than a single-protocol approach | Dual-protocol support without double the storage/compute cost | None — this is a clear win with no real downside found yet |
