# Prerequisites — Distributed Video Streaming Platform (Java/Spring Boot)

Everything you need in place *before* writing code, mapped to exactly where it's used in the project. Organized so you can check things off in dependency order.

---

## 1. Language & Runtime

| Prerequisite | Where it's used | Depth needed |
|---|---|---|
| Java 21 (LTS) | Entire backend | Must — virtual threads (Project Loom) used in Upload Service for concurrent I/O |
| Maven or Gradle | Build/dependency management for all modules | Must |
| Docker + Docker Compose | Local multi-service dev (Postgres, Redis, Redpanda, MinIO cluster, all in one `docker-compose.yml`) | Must |
| Git + GitHub | Version control, later CI/CD | Must |

---

## 2. Spring Boot Concepts (per module)

| Module | Spring Boot piece | Where used |
|---|---|---|
| Upload Service | `spring-boot-starter-web` (or WebFlux) | Video Upload Service — REST endpoints for chunked upload |
| Upload Service | Virtual threads (`spring.threads.virtual.enabled=true`) | Handling many concurrent large-file uploads without thread-pool exhaustion |
| Metadata | `spring-boot-starter-data-jpa` | Postgres — video metadata, users, watch history entities |
| Cache/Rate limit | `spring-boot-starter-data-redis` (Lettuce client) | Redis — token bucket rate limiter, hot metadata cache |
| Event bus | `spring-kafka` | Redpanda — producing `video.uploaded`, consuming in transcode/thumbnail/notify workers |
| Config | Spring Profiles (`application-dev.yml`, `application-prod.yml`) | Separating local Docker Compose config from real deploy config |
| Validation | `spring-boot-starter-validation` | Upload payload validation (file size, mime type, checksum) |

---

## 3. Core Engineering Concepts (the syllabus this project is actually testing)

| Concept | Where it's used | You must be able to |
|---|---|---|
| **Chunked / resumable upload** | Video Upload Service | Implement multipart upload with resume-on-failure, not just single `MultipartFile` |
| **Presigned URLs** | Video Upload Service → Object Storage | Generate time-limited signed URLs so uploads go client → storage directly, bypassing your app server |
| **GOP / keyframe alignment** | Adaptive Bitrate Streaming | Explain why `GOP size = segment_duration × framerate` must be identical across every rendition |
| **CMAF / fMP4 packaging** | HLS + DASH manifest generation | Explain why one segment set serves both `.m3u8` and `.mpd` — no double encoding |
| **Two-pass CBR encoding** | Transcode workers (FFmpeg) | Explain why VBR breaks ABR bandwidth estimation in the player |
| **Consistent hashing** | Distributed Object Storage (MinIO, 3-4 nodes) | Implement placement logic yourself — don't just call a single-node bucket API |
| **Replication / quorum reads-writes** | Distributed Object Storage | Explain replication factor N=2/3 and what happens on node failure |
| **Kafka partitioning & consumer groups** | Event bus (Redpanda) | Explain how `video.uploaded` fans out to transcode/thumbnail/notify consumers independently, and how replay works |
| **Idempotency & dead-letter handling** | Background workers | A crashed transcode job must not double-process or vanish silently |
| **Token bucket algorithm** | Rate limiting (upload endpoint) | Implement it yourself in a Redis Lua script — don't use a library |
| **Sliding window counter** | Rate limiting (playback/segment endpoint) | Explain why this differs from the upload endpoint's algorithm |
| **CDN cache invalidation** | CDN integration | Explain what happens to cached segments when a video is re-uploaded/re-encoded |
| **Event-driven vs request-response** | Overall architecture | Explain why upload→transcode is event-driven but playback is request-response |
| **Fan-out consumer groups** | Notifications — same `video.uploaded`/`video.ready` topics read independently by Notification Service alongside transcode/thumbnail | Explain that adding a new consumer group requires zero changes to producers |
| **Outbox pattern** | Notifications — DB status write + event publish must be atomic | Implement an `outbox` table written in the same transaction as the status update, with a separate poller publishing to Kafka |
| **Idempotent delivery / dedup** | Notifications — consumer rebalance can redeliver an event | Dedupe by event ID before sending, or users get duplicate emails/pings |
| **Digest/batching windows** | Notifications — `watch.milestone` events | Explain why per-event notification would spam users and how to batch into hourly/daily digests |
| **Circuit breaker per channel** | Notifications — Email/WebSocket/Webhook isolation | Explain why one channel failing (e.g., email provider down) must not block delivery on other channels |

---

## 4. Tools & Software to Install Locally

| Tool | Purpose | Install check |
|---|---|---|
| FFmpeg (with libx264) | All video transcoding, thumbnail extraction | `ffmpeg -version` shows `libx264` in config |
| Docker Desktop / Docker Engine | Runs Postgres, Redis, Redpanda, MinIO nodes locally | `docker compose version` |
| MinIO (via Docker, 3-4 containers) | Local simulation of distributed object storage | Run as separate containers, not one instance |
| Redpanda (via Docker, `redpanda-console` optional) | Local Kafka-compatible broker | `rpk cluster info` |
| PostgreSQL client (psql / DBeaver / TablePlus) | Inspecting metadata DB | Any GUI client works |
| Redis CLI / RedisInsight | Inspecting cache, testing Lua scripts | `redis-cli ping` |
| Postman / Insomnia | Testing upload/API endpoints, presigned URL flows | — |
| VS Code / IntelliJ IDEA | IDE — IntelliJ has stronger Spring Boot tooling | IntelliJ Community is fine |

---

## 5. Java Libraries / SDKs (add to `pom.xml` or `build.gradle`)

| Library | Purpose | Used in |
|---|---|---|
| `spring-boot-starter-web` | REST API | Upload Service, Recommendation API |
| `spring-boot-starter-data-jpa` | ORM | Metadata, watch history |
| `spring-boot-starter-data-redis` | Redis client | Rate limiting, cache |
| `spring-kafka` | Kafka/Redpanda client | Event producers/consumers |
| `minio` (official MinIO Java SDK) | Object storage client | Upload service, transcode workers writing output |
| `postgresql` (JDBC driver) | DB connectivity | All Postgres access |
| `jjwt` or `spring-security-oauth2-resource-server` | Auth (if you add user accounts) | API security |
| `lombok` | Boilerplate reduction | Everywhere — optional but saves time |
| `springdoc-openapi` | Auto-generated API docs | Nice-to-have for interview demo |
| `spring-boot-starter-websocket` | Real-time processing status push | Notification Service — live upload/transcode progress |
| `spring-boot-starter-mail` | Transactional email | Notification Service — "video ready"/"video failed" emails |
| `resilience4j-spring-boot3` | Circuit breaker + retry per channel | Notification Service — isolate email/webhook/WebSocket failure domains |

FFmpeg itself is invoked via `ProcessBuilder` — no Java wrapper library needed; keep it as a raw subprocess call so you control every flag explicitly.

---

## 6. Frontend Prerequisites

| Prerequisite | Where used |
|---|---|
| Next.js + React | Player UI, upload UI |
| `hls.js` | HLS adaptive playback in browser |
| `shaka-player` | DASH playback — used specifically to prove dual-protocol support works from the same CMAF segments |
| Basic understanding of `<video>` element + MSE (Media Source Extensions) | Debugging playback issues, understanding what hls.js/Shaka do under the hood |

---

## 7. Infrastructure & Accounts (for deploying beyond local Docker)

| Account/Resource | Purpose | Cost |
|---|---|---|
| Cloudflare account | CDN in front of MinIO origin | Free tier sufficient |
| Domain name | Public URL for the platform | ~₹700-900/year |
| VPS provider (Hetzner / Oracle) | Hosting MinIO nodes + API + workers once past local dev | Free tier (Oracle) to start |
| GitHub Actions (optional) | CI/CD pipeline | Free tier sufficient |
| SendGrid / AWS SES account | Transactional email for Notification Service | Free tier sufficient (SendGrid: 100/day free) |

---

## 8. Notifications Pipeline

Plugs into the existing event bus as a **second consumer group** on topics you already produce — no changes needed to Upload Service or Transcode Workers.

```
video.uploaded ─┬─→ Transcode Worker (existing)
                ├─→ Thumbnail Worker (existing)
                └─→ Notification Service (new — separate consumer group, same topic)
```

### Trigger events → notifications

| Event | Source | Notification |
|---|---|---|
| `video.uploaded` | Upload Service | "Upload received, processing started" |
| `video.transcoding.progress` | Transcode Worker | Real-time % progress via WebSocket |
| `video.ready` | Transcode Worker | "Your video is live" |
| `video.transcoding.failed` | Transcode Worker | "Processing failed — retry" |
| `watch.milestone` | Watch History service | "Your video hit 1,000 views" — batched, not per-event |
| `storage.node.down` | MinIO health check | Ops-only alert, separate channel from user-facing ones |

### Channels

| Channel | Use case | Why this channel |
|---|---|---|
| WebSocket/SSE | Live processing status | Only real-time option — email/webhook too slow for live % updates |
| Email | Video ready / failed | Async, user isn't necessarily watching the tab |
| Webhook → n8n | Power users, integrations | Same architectural pattern as LiteTrace's n8n differentiator — reusable knowledge |
| Slack (ops only) | Storage node down, DLQ buildup | Never mixed with user-facing channels |

### New Postgres table

`notification_preferences(user_id, event_type, channel, enabled)` — lets users opt out per channel per event type.

### Where it slots into the build order

| Phase | Addition |
|---|---|
| After event bus is working (Phase 4) | Build Notification Service as a second consumer group — proves decoupling immediately |
| Alongside distributed storage (Phase 5) | `storage.node.down` → Slack, tests MinIO health-check logic |
| After watch history (Phase 8) | `watch.milestone` digest — needs real watch data to be meaningful |

---

## 9. Suggested Learning-Order Checklist

Work top to bottom — each unblocks the next:

- [ ] Java 21 virtual threads — read up, write a small concurrent I/O test
- [ ] Spring Boot REST basics (if rusty) — build a throwaway CRUD endpoint
- [ ] FFmpeg CLI — manually transcode one file to 2 renditions, inspect GOP alignment with `ffprobe`
- [ ] CMAF/fMP4 — manually package the above into both HLS and DASH manifests, play in a local hls.js page
- [ ] Docker Compose — get Postgres + Redis + single MinIO + single Redpanda broker running together
- [ ] MinIO Java SDK — write/read a file from the single-node setup
- [ ] Spring Data JPA — model video metadata schema
- [ ] spring-kafka — produce and consume one test event against local Redpanda
- [ ] Redis Lua scripting — implement and test the token bucket script standalone before wiring it into the API
- [ ] Consistent hashing — implement placement logic against 3-4 local MinIO containers *before* touching the API layer
- [ ] Wire everything together per the build order from earlier (upload → transcode → event bus → distributed storage → CDN → rate limiting → analytics → recommendations)
- [ ] Add Notification Service as a second consumer group on `video.uploaded`/`video.ready` — verify zero changes needed upstream
- [ ] Implement the outbox table + poller before wiring real email/webhook sends — test atomicity first with logs only

---

## 10. What NOT to skip

These are the parts people cut corners on that interviewers specifically probe:

- Don't call a single MinIO/S3 bucket and call it "distributed storage" — the consistent hashing + replication logic is the actual deliverable
- Don't use `.ts` segments — CMAF/fMP4 is the modern standard and shows you know current practice
- Don't use a rate-limiting library — hand-rolling the Lua token bucket is higher interview signal than importing one
- Don't skip GOP alignment testing — a working demo that stutters on quality switch reveals you didn't actually get ABR right
- Don't wire notifications straight from a service call — skipping the outbox pattern means a crash between "DB write" and "publish event" silently loses notifications, and that's exactly the failure mode interviewers ask about
