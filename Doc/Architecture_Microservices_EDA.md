# Architecture — Microservices + Event-Driven Architecture (Kafka/Redpanda)

This is the chosen architecture for the Distributed Video Streaming Platform. Every service, event topic, data-ownership decision, and failure-handling rule below is what you actually build — not a generic reference architecture.

---

## 1. Core Principles (rules that govern every design decision below)

| Rule | Why |
|---|---|
| Services never call another service's write API directly | All state changes propagate via events, not synchronous chains — a service going down must not cascade-fail its callers |
| A topic is a log, not a queue | Multiple consumer groups read the same event independently — this is what makes adding Notifications later free |
| Every event is keyed for ordering where it matters | Events for the same video must arrive in order at each consumer — unordered progress events would show "ready" before "50% done" |
| REST is for reads and client-facing sync calls only | Frontend asking "give me the manifest URL now" is REST; "video finished transcoding" is an event |
| No cross-service database access | A service only ever reads/writes tables it owns — everything else comes through events or a read-only API |

---

## 2. Service Inventory

### Write-path services (client-facing, synchronous)

| Service | Responsibility | Owns (data) | Publishes | Consumes |
|---|---|---|---|---|
| **Upload Service** | Accept upload init request, generate presigned URL, write initial video record, validate metadata | `videos` table (status field) | `video.lifecycle: UPLOADED` | — |
| **Watch Event Ingestion Service** | Accept high-frequency play/pause/seek/complete beacons from the player | Nothing persistent — pure pass-through to Kafka | `watch.events` | — |

### Async workers (consumers, no client-facing API)

| Service | Responsibility | Owns (data) | Publishes | Consumes |
|---|---|---|---|---|
| **Transcode Worker** | FFmpeg multi-rendition encode, CMAF packaging, write segments via Storage layer | Nothing persistent — writes to shared storage | `video.lifecycle: TRANSCODE_PROGRESS / TRANSCODE_READY / TRANSCODE_FAILED` | `video.lifecycle: UPLOADED` |
| **Thumbnail Worker** | Extract thumbnail + sprite sheet | Nothing persistent | `thumbnail.lifecycle: READY / FAILED` | `video.lifecycle: UPLOADED` |
| **Notification Service** | Outbox-driven delivery to email/WebSocket/webhook, per-channel circuit breakers | `outbox` table, `notification_preferences` table | `notification.outbox` (internal) | `video.lifecycle: *`, `watch.events` (for milestones) |
| **Analytics Aggregator** | Batch-consume watch events, load into ClickHouse, compute rollups | ClickHouse tables | — | `watch.events` |

### Read-path services (client-facing, query only)

| Service | Responsibility | Owns (data) | Publishes | Consumes |
|---|---|---|---|---|
| **Catalog / Playback API** | Serve video metadata, signed CDN manifest URLs, search/browse | `videos` read replica or projected view | — | `video.lifecycle: TRANSCODE_READY / TRANSCODE_FAILED` (to update its own read model) |
| **Recommendation Service** | Serve co-watch based recommendations | Reads ClickHouse rollups (no own write table) | — | — (queries Analytics Aggregator's output directly) |

### Cross-cutting (not a "service" in the event-driven sense — a shared library + registry)

| Component | Responsibility | Owns (data) |
|---|---|---|
| **Storage Placement Layer** | Consistent-hashing ring, replication placement (N=2/3), quorum read/write logic against MinIO nodes | `storage_ring_registry` table (which nodes are active) |

This is deliberately **not** its own network service — it's a shared library (JAR) linked into Upload Service, Transcode Worker, and Catalog API, backed by one shared registry table. Making it a 10th network hop for every file read/write would add latency with no architectural benefit; the consistent-hashing logic still gets built and demonstrated, it just doesn't need its own deployment.

---

## 3. Event Topic Design

| Topic | Key | Payload (event envelope) | Why this key |
|---|---|---|---|
| `video.lifecycle` | `videoId` | `{ eventType, videoId, timestamp, payload }` — eventType ∈ UPLOADED / TRANSCODE_PROGRESS / TRANSCODE_READY / TRANSCODE_FAILED | Guarantees ordering per video — progress-then-ready must never arrive out of order at a consumer |
| `thumbnail.lifecycle` | `videoId` | `{ eventType, videoId, thumbnailUrl }` | Same ordering guarantee, independent from transcode lifecycle |
| `watch.events` | `videoId` | `{ userId, videoId, eventType, positionSeconds, timestamp }` | Keyed by video, not user — groups all views of one video on the same partition, which is what the Analytics Aggregator and Recommendation Service actually query by |
| `notification.outbox` | `notificationId` | `{ notificationId, userId, channel, payload }` | Internal — published only by the outbox poller, never by application code directly |
| `storage.health` | `nodeId` | `{ nodeId, status, timestamp }` | Ops-only topic, separate from user-facing event flow |

### Consumer groups per topic (this is the fan-out that makes the architecture worth building)

| Topic | Consumer groups reading it |
|---|---|
| `video.lifecycle` | `transcode-worker-group` (reacts to UPLOADED only), `thumbnail-worker-group` (reacts to UPLOADED only), `notification-service-group` (reacts to all state changes), `catalog-api-group` (updates read model on READY/FAILED) |
| `watch.events` | `analytics-aggregator-group`, `notification-service-group` (for milestone detection) |
| `thumbnail.lifecycle` | `catalog-api-group` |

Four independent consumer groups on one topic (`video.lifecycle`) is the concrete proof point for "adding a new consumer requires zero producer changes" — Notification Service was added after the fact and nothing upstream changed.

---

## 4. End-to-End Data Flow

```
                                    ┌─────────────────────┐
   Client ──(1. init upload)──────→│   Upload Service      │
                                    └──────────┬───────────┘
                                               │ (2. presigned URL)
   Client ──(3. PUT file directly)────────────→ MinIO (via Storage Placement Layer)
                                               │
                                    Upload Service publishes
                                               │
                                    video.lifecycle: UPLOADED
                                               │
                        ┌──────────────────────┼──────────────────────┐
                        ↓                      ↓                      ↓
              Transcode Worker         Thumbnail Worker      Notification Service
              (FFmpeg, CMAF)           (frame extract)       ("processing started")
                        │                      │
              video.lifecycle:          thumbnail.lifecycle:
              TRANSCODE_PROGRESS/READY  READY
                        │                      │
                        └──────────┬───────────┘
                                   ↓
                    ┌──────────────┴───────────────┐
                    ↓                               ↓
            Catalog API                   Notification Service
       (updates read model,               ("your video is live",
        video now browsable)               via outbox → email/WS)

   Client ──(GET manifest)──────→ Catalog API ──(signed URL)──→ CDN ──→ MinIO

   Client (player) ──(play/pause/seek beacons)──→ Watch Event Ingestion
                                                         │
                                                   watch.events
                                                         │
                                          ┌──────────────┴───────────────┐
                                          ↓                               ↓
                                Analytics Aggregator            Notification Service
                                (→ ClickHouse rollups)          (milestone digest)
                                          │
                                          ↓
                                Recommendation Service
                                (reads ClickHouse rollups)
```

---

## 5. Data Ownership — Where the Design Compromises, Deliberately

| Decision | What "pure" microservices would say | What this project actually does | Why |
|---|---|---|---|
| Database-per-service | 9 separate Postgres instances | **One shared Postgres instance, separate schema per service** | Database-per-service for a solo-built portfolio project buys isolation you'll never need to defend against, at real operational cost (9 connection pools, 9 backup targets). Schema-per-service still enforces "no service reads another's tables" without the overhead |
| Analytics storage | Could also live in the same shared Postgres | **Physically separate engine — ClickHouse** | This one isn't a compromise, it's a genuine requirement — watch events are high-cardinality time-series writes that a row-store handles badly at volume; this is where the different-engine decision is worth the extra ops |

Be ready to defend this in an interview: "why not database-per-service everywhere" has a real answer — operational cost has to be justified by an actual isolation need, and for services with different scaling/failure profiles it's justified (analytics), for services that don't (Upload/Notification metadata) it isn't.

---

## 6. Synchronous vs Asynchronous — the Actual Rule Applied

| Interaction | Sync or Async | Why |
|---|---|---|
| Client → Upload Service: "start an upload" | Sync (REST) | Client needs the presigned URL back immediately |
| Upload Service → Transcode Worker: "a video was uploaded" | Async (event) | Transcode takes minutes; nothing should block waiting on it |
| Transcode Worker → Catalog API: "video is ready" | Async (event) | Catalog just needs eventual consistency — a few seconds of lag before a video appears in search is acceptable |
| Client → Catalog API: "give me the manifest URL" | Sync (REST) | Client is actively waiting to start playback |
| Watch Event Ingestion → Analytics Aggregator | Async (event) | Never block the player on analytics — beacons are fire-and-forget from the client's perspective |
| Notification Service → Email/Webhook provider | Async, from within an already-async consumer, with circuit breaker | Provider being slow/down must never block Kafka offset commits |

---

## 7. Cross-Service Consistency — Saga Pattern (extends the Outbox work you already planned)

Since there's no cross-service transaction, "upload succeeded but catalog never shows it" is a real failure mode. This project handles it with a **choreography-based saga** (no central orchestrator — each service reacts to events and, on failure, publishes a compensating event):

| Step | Success path | Failure path (compensation) |
|---|---|---|
| Upload Service writes `videos` row, status=UPLOADING | Publishes `UPLOADED` | If presigned URL never gets used (upload abandoned), a TTL sweep marks the row `EXPIRED` |
| Transcode Worker processes | Publishes `TRANSCODE_READY` | Publishes `TRANSCODE_FAILED` — Catalog API marks video `FAILED` instead of `READY`, Notification Service tells the user |
| Catalog API updates read model | Video becomes browsable | If Catalog API is down when the event arrives, consumer group offset isn't committed — it retries on restart, video simply takes longer to appear (never silently lost) |

This is the practical, buildable version of Saga — you don't need a full orchestration engine (Temporal/Camunda) for this project's scope, but you should be able to explain why choreography (event-reactive) fits here better than orchestration (a central coordinator) given the linear, mostly-one-directional flow.

---

## 8. Deployment Topology

### Local development
Single `docker-compose.yml`: Postgres, Redis, Redpanda (single broker), MinIO (3-4 containers), and every service as its own container — this is the full architecture running on one machine, just without real distribution.

### Demo/interview deployment
| Option | What it adds | Worth it for this project? |
|---|---|---|
| Docker Compose on one VM (Hetzner/Oracle) | Same topology as local, just on a public host | Yes — sufficient to demo everything including node-kill self-checks |
| k3s (lightweight Kubernetes) | Real service discovery, health probes, declarative scaling | Optional — adds a genuine second interview topic (K8s) but is real extra build time. Worth it only if you have time left after the core architecture is solid |

Recommendation for scope: **Docker Compose on a VM is sufficient.** Don't let k3s become a distraction from the event-driven/storage-distribution work that's the actual point of this project.

---

## 9. Resilience — Failure Mode per Service

| Service | Failure mode | Handling |
|---|---|---|
| Transcode Worker crashes mid-job | Job appears lost | Consumer group doesn't commit offset until job completes — restarted worker re-reads and reprocesses. Idempotency: check if output segments already exist before re-encoding |
| MinIO node goes down | Reads/writes to that node fail | Storage Placement Layer's quorum logic serves from replica nodes; consistent hashing means only that node's share of keys is affected, not the whole dataset |
| Notification email provider down | Emails silently fail | Resilience4j circuit breaker opens after N failures, falls back to retry queue; WebSocket/webhook channels unaffected |
| Catalog API down when `TRANSCODE_READY` fires | Video doesn't appear in search yet | Consumer group offset not committed — replays on restart, no event lost |
| Redpanda broker down | Everything publishing/consuming stalls | For this project's scope, single-broker Redpanda has no failover — documented as a known limitation, with "3-broker Redpanda cluster" noted as the production-grade next step |

---

## 10. Observability Architecture

| Layer | Tool | What it shows |
|---|---|---|
| Metrics | Micrometer → Prometheus → Grafana | Consumer lag per topic, transcode queue depth, storage node health, notification delivery success rate |
| Distributed tracing | OpenTelemetry → Jaeger | One trace ID threading through Upload → Kafka → Transcode Worker → Catalog API → Notification Service — this is the single best visual to show in an interview |
| Logs | Structured JSON logs, correlation ID propagated via Kafka message headers | Lets you grep one request's full journey across services even without full tracing set up |
| Topic inspection | Redpanda Console | Visually confirm the 4 independent consumer groups on `video.lifecycle` are each progressing independently |

---

## 11. Security & Rate Limiting Placement

Given 9 services, repeating auth/rate-limiting logic in every service is wasteful and error-prone. This architecture adds one more piece:

| Component | Role |
|---|---|
| **API Gateway** (Spring Cloud Gateway, sits in front of Upload Service, Catalog API, Watch Event Ingestion) | Single entry point — JWT validation happens once here, verified claims passed downstream as headers; rate limiting (token bucket for upload, sliding window for playback/watch-event routes) lives here rather than duplicated per service |
| Internal services (Transcode Worker, Notification Service, Analytics Aggregator) | No public ingress at all — only reachable via Kafka, never exposed to the internet |

This also means the token bucket / sliding window work from Phase 7 of the build roadmap has one clear home instead of being scattered.

---

## 12. Scaling Considerations

| Service | Scales by | Partition/instance sizing rule |
|---|---|---|
| Upload Service | Stateless, horizontal, behind the Gateway/load balancer | No Kafka constraint — scale on request volume |
| Transcode Worker | Consumer instances up to partition count of `video.lifecycle` | Partition count must be ≥ max concurrent transcode workers you'll ever run, or extra instances sit idle |
| Watch Event Ingestion | Stateless, horizontal | Scale ahead of `watch.events` producer throughput |
| Analytics Aggregator | Consumer instances up to partition count of `watch.events` | Same rule — partition count is a hard ceiling on parallel consumption |
| Catalog API | Stateless, horizontal, read-heavy | Add read replicas of the `videos` schema if query load grows |

Rule of thumb applied throughout: **partition count is a one-way door** — you can add consumer instances up to the partition count but not beyond, and increasing partitions later reshuffles key-to-partition mapping. Pick partition counts with headroom (e.g., 6-12 for `video.lifecycle`) even though you'll run far fewer instances locally.

---

## 13. Honest Cost of This Architecture (say this out loud in interviews)

| Cost | Mitigation built into the design |
|---|---|
| No cross-service transactions | Outbox pattern + choreography saga (Section 7) |
| Debugging a request across 9 services is hard | OpenTelemetry tracing (Section 10) makes it tractable |
| Eventual consistency everywhere | Explicitly acceptable for this domain — a video appearing in search a few seconds late is fine; a payment being a few seconds late usually isn't. Knowing *which* domains tolerate this is the actual skill being demonstrated |
| More local dev complexity than a monolith | Docker Compose brings up the whole system in one command — the complexity is real but contained |
| Single-broker Redpanda has no failover | Documented limitation, not hidden — "here's what I'd change for real production" is a strong interview answer in itself |
