# High-Level Design — Distributed Video Streaming Platform

System design reference — requirements, architecture, capacity estimation, and design pattern catalog.

---

## 1. Functional Requirements

| # | Requirement |
|---|---|
| 1 | Users can upload a video file |
| 2 | System transcodes uploads into multiple bitrate renditions, packaged for adaptive streaming |
| 3 | System generates thumbnails / preview sprites per video |
| 4 | Uploaded videos are stored redundantly across multiple storage nodes |
| 5 | Videos are served through a CDN, not directly from origin |
| 6 | Users receive notifications on upload / processing status |
| 7 | System records watch behavior (play / pause / seek / complete) |
| 8 | System serves basic recommendations based on watch history |

---

## 2. Non-Functional Requirements

| Requirement | Target / Assumption |
|---|---|
| Availability | Read path (playback) tolerates a single storage node failure without user-visible errors |
| Durability | No video is lost if one storage node goes down — replication factor ≥ 2 |
| Latency (playback start) | Manifest + first segment available in < 1s from CDN edge |
| Latency (upload → processing) | Transcode begins within seconds of upload completing, event-driven, not polled |
| Consistency | Eventual consistency for catalog visibility & watch-history rollups; strong consistency for video status transitions (no double-processing) |
| Scalability | Each service scales independently; no shared bottleneck across upload, transcode, and playback paths |

---

## 3. High-Level System Diagram

![Distributed Video Streaming Platform — High-Level Architecture](./assets/architecture_diagram.png)

Client requests flow through the API Gateway to three entry services (Upload, Catalog, Watch Event Ingestion). Upload events publish onto `video.lifecycle` (Kafka), consumed independently by the Transcode Worker, Thumbnail Worker, and Notification Service. Processed renditions land in the Storage Placement Layer (consistent hashing over MinIO, replication ≥ 2) and are served to clients through the CDN. Watch beacons publish onto `watch.events`, feeding the Analytics Aggregator → ClickHouse → Recommendation Service pipeline.

```
                         ┌───────────────┐
                Client ─→│  API Gateway   │  (auth, rate limiting)
                         └───────┬───────┘
                 ┌───────────────┼───────────────┐
                 ↓               ↓               ↓
          Upload Service   Catalog API   Watch Event Ingestion
                 │               ↑               │
                 ↓               │               ↓
         ┌───────────────┐       │        watch.events (Kafka)
         │ video.lifecycle│      │               │
         │    (Kafka)     │      │               ↓
         └───┬───────┬────┘      │      Analytics Aggregator
             ↓       ↓           │               │
     Transcode   Thumbnail       │               ↓
      Worker      Worker         │          ClickHouse
             │       │           │               │
             ↓       ↓           │               ↓
        Storage Placement Layer ─┘      Recommendation Service
        (consistent hashing, MinIO)
             │
             ↓
            CDN ──→ Client (playback)

     video.lifecycle (all events) ──→ Notification Service ──→ Email / WebSocket / Webhook
```

---

## 4. Capacity Estimation

### Assumed Inputs

| Input | Assumed Value |
|---|---|
| Daily active users | 10,000 |
| New uploads / day | 500 |
| Avg raw video size | 500 MB |
| Storage multiplier (raw + 4 renditions) | ~2.2x |
| Avg videos watched per user / day | 5 |
| Watch events per video view | ~8 |
| Peak concurrent viewers | 500 (5% of DAU) |
| Avg streaming bitrate (mixed quality) | 3 Mbps |

### Derived Metrics

| Derived Metric | Calculation | Result |
|---|---|---|
| Storage growth / day | 500 × 500MB × 2.2 | ~550 GB/day (~16.5 TB/month) |
| Watch events / day | 10,000 × 5 × 8 | 400,000 events/day (~4.6/sec avg, ~50/sec at 10x peak) |
| Peak egress bandwidth | 500 concurrent × 3 Mbps | ~1.5 Gbps — absorbed by CDN, never hits origin |
| Transcode compute load | 500 uploads × ~10 min compute each | ~83 hrs compute/day → ~4 always-on transcode workers |
| Kafka partition sizing | Peak 50 events/sec on `watch.events` | 6–12 partitions for comfortable consumer parallelism |

> The numbers matter less than showing the method — this table is what turns "I built a video platform" into "I sized it."

---

## 5. Design Patterns Catalog

Naming the actual patterns applied, not just the tools used.

| Pattern | Where Applied | What It Solves |
|---|---|---|
| **Publish-Subscribe (Event-Driven)** | `video.lifecycle`, `watch.events` via Redpanda | Decouples producers from consumers — workers and Notification Service react independently to the same event |
| **Consumer Group Fan-Out** | Four independent consumer groups on `video.lifecycle` | Adding a new consumer (Notification Service) required zero producer changes |
| **Outbox Pattern** | Notification Service | Guarantees DB status write and event publish happen atomically — no notification silently lost on crash |
| **Saga Pattern (Choreography)** | Upload → transcode → catalog consistency | No distributed transaction across services — each service reacts to events and compensates on failure |
| **Circuit Breaker** | Notification Service, per delivery channel | Email provider outage doesn't block WebSocket or webhook delivery — failure isolated per channel |
| **Consistent Hashing** | Storage Placement Layer | Adding/removing a MinIO node reshuffles only a fraction of stored objects, not the whole dataset |
| **Quorum Read/Write** | Storage Placement Layer | Reads/writes succeed as long as a majority of replica nodes respond — tolerates single node failure |
| **Token Bucket** | Rate limiting, upload endpoint | Allows legitimate bursts (multi-part upload chunks) while capping sustained abuse |
| **Sliding Window Counter** | Rate limiting, playback/segment endpoints | Smooths per-second request rate better than token bucket for high-frequency, low-burst traffic |
| **API Gateway** | Single ingress in front of Upload/Catalog/Watch Ingestion | Centralizes auth (JWT) and rate limiting instead of duplicating per service |
| **CQRS** | Upload Service (write) vs Catalog API (read) | Write-heavy upload flow and read-heavy browsing flow have different scaling needs |
| **Materialized View / Read Projection** | Catalog API read model, built from `video.lifecycle` | Read queries never touch the write-side table — projection kept eventually consistent via events |
| **Idempotent Consumer** | Transcode Worker | A redelivered `UPLOADED` event doesn't cause duplicate transcoding — worker checks for existing output first |
| **Strategy Pattern** | Notification Service channel selection | New delivery channels can be added without changing dispatch logic |
| **Repository Pattern** | Spring Data JPA layer, all services | Decouples business logic from persistence details |
| **Presigned URL / Direct-to-Origin Upload** | Upload Service → Storage | Client uploads bypass the app server entirely, avoiding a bandwidth bottleneck |
| **Sharding / Partitioning** | Kafka partitions, MinIO hash ring | Split load across independent units, keyed for locality — same idea at two layers |

---

## 6. API Design Summary

| Endpoint | Method | Service | Purpose |
|---|---|---|---|
| `/uploads/init` | POST | Upload Service | Returns presigned URL + video ID |
| `/videos/{id}` | GET | Catalog API | Metadata + signed manifest URL |
| `/videos/search` | GET | Catalog API | Browse / search |
| `/watch-events` | POST | Watch Event Ingestion | Fire-and-forget play/pause/seek/complete beacons |
| `/recommendations/{userId}` | GET | Recommendation Service | Co-watch based suggestions |
| `/notifications/preferences` | GET/PUT | Notification Service | Per-channel, per-event opt-in/out |

---

## 7. Data Model Summary

| Entity | Owned By | Key Fields |
|---|---|---|
| `videos` | Upload Service (write) / Catalog API (read projection) | id, uploader_id, status, created_at |
| `outbox` | Notification Service | id, event_type, payload, delivered_at |
| `notification_preferences` | Notification Service | user_id, event_type, channel, enabled |
| `storage_ring_registry` | Storage Placement Layer | node_id, hash_range, status |
| `watch_events` (ClickHouse) | Analytics Aggregator | user_id, video_id, event_type, position_seconds, timestamp |

---

## 8. Trade-offs

| Decision | Trade-off |
|---|---|
| Redpanda over Kafka | Same interview signal, far less ops overhead |
| Schema-per-service, not DB-per-service | Real isolation without 9x operational cost at this scale |
| Self-hosted MinIO + custom consistent hashing | Highest interview value in the project, at the cost of real build time |
| Docker Compose over k3s | Sufficient to demo every resilience check without a second unrelated interview topic |
| Choreography saga, not orchestration | Fits this project's mostly-linear flow; would switch to orchestration (Temporal) if branching logic grew significantly |

---

## How to Use This Doc

- Lead a system design conversation with Sections 1–3 (requirements + diagram).
- Go to Section 4 if asked to size the system.
- Use Section 5 as your answer bank whenever asked "what patterns did you use and why" — that question is asked far more often than people prepare for.
