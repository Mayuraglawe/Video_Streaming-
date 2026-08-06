# Steps for Project — Distributed Video Streaming Platform

Full build roadmap, step 1 to done. Each phase pairs **what you build** with **the concept you must be able to explain afterward**, plus a self-check so you know when you actually understand it — not just that it runs.

**Meta-rule:** don't move to the next phase until the self-check passes, not just until the code runs. A video that plays is not the same as a video that switches quality without glitching. A consumer that processes events is not the same as one that survives a crash mid-processing. The self-checks are deliberately the exact things an interviewer would ask you to defend.

---

## Phase 0 — Environment (foundation, no app code yet)

| Build | Concept to master | Self-check |
|---|---|---|
| Docker Compose file: Postgres, Redis, single Redpanda broker, single MinIO container | Why containerize dependencies instead of installing locally | Can you tear down and rebuild the whole stack with one command, from scratch? |

---

## Phase 1 — Upload Service (single node, no distribution yet)

| Build | Concept to master | Self-check |
|---|---|---|
| Spring Boot REST endpoint, chunked/resumable multipart upload, presigned URL generation to MinIO | Why the client uploads **directly to storage**, not through your app server | Can you explain why routing a 2GB file through your API server is a bottleneck, and how presigned URLs avoid it? |
| Virtual threads config | Why goroutine-style concurrency matters here | Can you explain what breaks if you use a fixed thread pool for 500 concurrent uploads? |

**Deep-dive concept:** presigned URLs — a signed, time-limited token that lets the client PUT directly to storage. Your API only generates the URL; it never touches the bytes.

---

## Phase 2 — First transcode, proven end-to-end (single rendition)

| Build | Concept to master | Self-check |
|---|---|---|
| FFmpeg subprocess call (`ProcessBuilder`), one 480p output, play it back manually in a local hls.js page | Basic HLS segmenting (`.ts` or fMP4 + `.m3u8`) | Does the video actually play smoothly in a browser, not just "the file was created"? |

This phase exists purely to prove the pipe end-to-end before adding complexity. Don't skip straight to multi-rendition.

---

## Phase 3 — Multi-rendition ABR + CMAF packaging (the core technical deliverable)

| Build | Concept to master | Self-check |
|---|---|---|
| 3-4 renditions (360p/480p/720p/1080p), CMAF/fMP4 output, both `.m3u8` and `.mpd` generated from the same segments | GOP alignment, two-pass CBR, why CMAF serves both protocols | Switch quality mid-playback in hls.js — does it glitch? If yes, your GOP isn't aligned across renditions |
| Test the DASH manifest in Shaka Player too | Container-format vs protocol distinction | Can you explain why HLS and DASH don't need separately-encoded files? |

**Deep-dive concept:** GOP size = segment_duration × framerate, must be **identical** in every rendition, so every rendition has a keyframe at the same wall-clock second. That's what makes mid-stream switching seamless.

---

## Phase 4 — Event bus (Redpanda)

| Build | Concept to master | Self-check |
|---|---|---|
| Replace direct method calls with `video.uploaded` → consumed by Transcode Worker and Thumbnail Worker as **separate consumer groups** | Kafka partitioning, consumer groups, offset commit/replay | Can you kill the thumbnail worker mid-run, restart it, and have it resume without reprocessing already-done work or losing the event? |

**Deep-dive concept:** a topic is a log, not a queue. Multiple consumer groups read the same events independently — that's why adding Notifications later needs zero producer changes.

---

## Phase 5 — Distributed Object Storage (the highest-leverage phase)

| Build | Concept to master | Self-check |
|---|---|---|
| 3-4 MinIO containers, your own placement layer using consistent hashing, replication factor 2-3, quorum read/write | Consistent hashing, replication, CAP tradeoffs | Kill one MinIO node — does a read for a file that was replicated there still succeed from another node? |

**Deep-dive concept:** consistent hashing maps each file to a point on a hash ring; when a node is added/removed, only a fraction of files need to move — not the whole dataset. This is the single most interview-valuable thing you build in this project.

---

## Phase 6 — CDN integration

| Build | Concept to master | Self-check |
|---|---|---|
| Cloudflare in front of your MinIO origin, signed URLs for access control, cache invalidation on re-upload | Edge caching, cache invalidation strategy | Re-upload a video with the same ID — does the CDN correctly serve the new version, or does it serve a stale cached one? |

---

## Phase 7 — Rate limiting

| Build | Concept to master | Self-check |
|---|---|---|
| Redis Lua script: token bucket for upload endpoint | Token bucket algorithm, atomicity via Lua | Can you explain why the increment-and-check must happen atomically in one Lua script, not two separate Redis calls? |
| Sliding window counter for playback/segment endpoint | Why upload and playback need *different* algorithms | Can you explain why a burst-tolerant algorithm (token bucket) suits uploads, while a smoother algorithm suits per-second segment fetches? |

---

## Phase 8 — Notifications pipeline

| Build | Concept to master | Self-check |
|---|---|---|
| Outbox table + poller, Notification Service as second consumer group on `video.uploaded`/`video.ready` | Outbox pattern, idempotent delivery | Kill your app right after the DB status write but before the event publishes — does the outbox poller still send the notification once the app restarts? |
| WebSocket for live progress, email for ready/failed, webhook to n8n | Channel isolation via circuit breaker | Simulate your email provider being down — does WebSocket delivery still work, or does it also break? |

---

## Phase 9 — Watch history & analytics

| Build | Concept to master | Self-check |
|---|---|---|
| High-frequency watch events (play/pause/seek/complete) → Postgres initially, ClickHouse once volume is real | Why time-series event data doesn't belong in a normal relational table at scale | Can you explain why a naive `INSERT` per seek event will eventually choke Postgres, and what ClickHouse does differently? |

---

## Phase 10 — Recommendation API

| Build | Concept to master | Self-check |
|---|---|---|
| Simple co-watch count query on watch history | Collaborative filtering basics | Can you explain the difference between this simple version and a pgvector embedding-based version, and when you'd need the latter? |
