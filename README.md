# EdKart E-Commerce Platform

EdKart is a cross-platform, multi-vendor e-commerce application for **Web, Android, and iOS** featuring **EDZIA** (an expressive, role-scoped AI companion), a coastal-inspired **Light Mode** with a matching midnight-navy **Dark Mode**, real-time cross-device sync, and confidential User ↔ Seller moderation workflows.

## Architecture Overview

- **Web Application (`frontend/`)**: React + Vite + Tailwind CSS storefront with responsive Buyer, Seller, and Admin portals, unified `Modal`/`ConfirmDialog`/`PromptDialog`/`Toast` popups, and coastal Light / midnight Dark theming.
- **Mobile Application (`frontend-mobile/`)**: React Native + TypeScript (Expo) native app for Android and iOS sharing the same backend, authentication, cart, wishlist, orders, moderation flows, unified `AppDialogProvider` modals/toasts, and EDZIA assistant.
- **Core Backend (`backend/`)**: Spring Boot REST API with MySQL, Flyway migrations, JWT authentication, role-based access control, Razorpay HMAC verification, and WebSocket live sync. Core commerce runs independently even if AI or tool services are offline.
- **AI Assistant Service (`ai-service/`)**: Standalone Python FastAPI service powering **EDZIA** for conversational shopping, wishlist/cart actions, checkout redirects, role-scoped seller operations, and admin moderation (including suspend, block, reactivate, and report resolution with confirmation safeguards).
- **Tool Server (`mcp-server/`)**: Standalone Node.js Model Context Protocol (MCP) server exposing validated, role-scoped commerce tools backed exclusively by internal backend APIs.

## Key Features

- **Buyer Storefront**: Multi-category catalog, search & filters, product ratings/reviews, public seller storefronts, persistent wishlist (**Move/Copy to Cart** & direct checkout), selective cart checkout, promo coupons, Razorpay online payments & COD, order tracking, cancellations, 7-day returns, and confidential **Report Product** / **Report Seller** actions on both Web and Mobile.
- **Seller Portal**: Dashboard analytics, revenue/profit tracking, multi-image product publishing (sellers own product creation), inline stock/cost management, seller discounts, order fulfillment, return inspection (good/damaged restock handling), and customer reporting.
- **Admin Operations**: Centralized overview, dedicated **Customers** & **Sellers** directory and profile views (with full order/return/report history, verification, and Suspend/Block/Reactivate moderation with reason presets and audit logging), **Reports & Disputes** moderation (product, seller, and customer reports with confidential reporter identities and listing deactivation), **Catalog & Inventory** moderation (edit/stock/delete), **Catalog Activity Logs**, and **Coupons & Promos**.
- **EDZIA AI Companion**: Expressive, role-aware assistant for Buyer, Seller, and Admin with shared chat history, deterministic reference resolution, atomic transactional cart/wishlist/reorder composite tools, dynamic role-scoped MCP tool exposure, prompt-injection and IDOR guards, two-step confirmation prompts for high-impact actions, immutable audit logging, and a dedicated **EDZIA** face tab in the mobile bottom navigation bar.
- **Unified Themes & Popups**: Coastal-inspired Light Mode (ivory, pale ocean, seafoam aqua, warm sand, electric blue) and midnight-navy Dark Mode across Web and Mobile, with custom styled dialogs and floating toasts replacing all native browser/OS popups.
- **Cross-Platform Real-Time Sync**: Cart, wishlist, orders, catalog updates, discounts, coupons, and moderation statuses synchronize live across Web, Android, and iOS.

## Repository Structure

```text
.
├── frontend/                   # React + Vite web application (Buyer, Seller, Admin)
├── frontend-mobile/            # React Native (Expo) Android & iOS application
├── backend/                    # Spring Boot core API & Flyway DB migrations (V1–V11)
├── ai-service/                 # FastAPI EDZIA conversational AI service
├── mcp-server/                 # Node.js MCP tool server
├── nginx/                      # Edge Nginx reverse proxy & Blue/Green routing configs
├── deployment/                 # Blue-Green deploy, rollback, health, status & log scripts
├── docker-compose.shared.yml   # Shared edge Nginx + optional Ollama profile
├── docker-compose.blue.yml     # Isolated BLUE release stack (edkart-blue-net)
├── docker-compose.green.yml    # Isolated GREEN release stack (edkart-green-net)
├── docker-compose.yml          # Legacy single-stack Compose reference
└── .env.example                # Environment variable template (placeholders only)
```

## Production Deployment (Blue-Green with Docker Compose & Nginx)

Production runs two isolated container stacks (**BLUE** and **GREEN**) behind a single edge **Nginx** container (`edkart-nginx`, TLS on ports `80`/`443`). Only the active environment serves live traffic; updates build and validate in the inactive environment and switch **atomically** (frontend, backend API, uploads, `/ws/sync` WebSockets, and AI service together) with zero dropped requests. Both environments share external persistent volumes (`backend_uploads`, `ai_data`, `ollama_data`) and enforce `SPRING_JPA_HIBERNATE_DDL_AUTO=validate` against AWS RDS MySQL with backward-compatible Flyway migrations.

> **Important:** Use `./deployment/deploy.sh` for production releases instead of plain `docker compose up -d --build` (which reads the legacy single-stack file and skips Blue-Green isolation).

### One-Time Server Setup (EC2)
1. Copy `.env.example` to `.env` and fill in your own secrets and database values locally (`chmod 600 .env`; never commit `.env`).
2. Run bootstrap and initial cutover:

```bash
chmod +x deployment/*.sh
./deployment/setup.sh
./deployment/deploy.sh --force-env blue --skip-git --no-switch
./deployment/setup.sh --cutover-from-caddy
```

### Day-to-Day Commands (EC2)

```bash
./deployment/deploy.sh                                 # Pull main, build inactive env, verify, switch atomically
./deployment/deploy.sh --no-switch                     # Build & validate inactive env without switching traffic
./deployment/rollback.sh --reason "issue description"  # Switch immediately back to the retained previous env
./deployment/rollback.sh --to blue --reason "manual"   # Switch to a specific healthy environment (blue|green)
./deployment/active-environment.sh active              # Print currently active env (blue or green)
./deployment/status.sh                                 # Active env, container health, RAM, disk, certs, history
./deployment/logs.sh green backend 150                 # Logs: <blue|green|nginx|ollama|deploy|history>
./deployment/health-check.sh green                     # Run internal readiness, DB, AI/MCP & DNS isolation checks
```

### Mobile App (Android / iOS)
```bash
cd frontend-mobile
cp .env.example .env
npm install
npx expo start --clear
```

Android APKs can also be built via **GitHub Actions → Build EdKart Android APK**.

## Shared Redis Layer (Caching, Rate Limiting & Live Sync)

The backend uses a single shared **Redis** service (`edkart-redis` in `docker-compose.shared.yml`, internal network only, no public port) across both Blue and Green deployments:

- **Catalog Cache-Aside (DTOs only, JSON, `edkart:v1:` prefix):** Caches public product details, catalog listings, search results (SHA-256 hashed keys), facets, discounted products, and public seller profiles with short TTLs. Stock checks, cart, checkout, orders, returns/refunds, coupons, auth, moderation, and audit data always read directly from the database.
- **AI / MCP Cache Consistency:** Public catalog reads from AI/MCP reuse cached service methods; real-time reads (stock, cart, orders, returns, coupons, account status) bypass cache; every AI/MCP write path goes through service-layer eviction hooks. LLM responses and user chat history are never cached in Redis.
- **Distributed State:** Atomic Redis rate limiting (`RateLimitFilter`, hashed client keys with TTL) and Redis Pub/Sub fan-out (`RealtimeSyncService`) keep WebSocket clients synchronized across Blue/Green releases.
- **Fail-Open Resilience & Local Tests:** Any Redis outage falls back automatically to the database and local bounded counters instead of returning HTTP 500s. Local dev and automated tests run standalone with `spring.cache.type=none`.

Required environment variables (set privately in `.env`, never committed):

- `REDIS_HOST` — internal Redis service hostname (placeholder: `edkart-redis`)
- `REDIS_PORT` — Redis TCP port (placeholder: `6379`)
- `REDIS_PASSWORD` — strong random password used for Redis authentication

## Product Search & RAG Embedding Pipeline (Gemini Embedding API)

Product semantic search is migrating from legacy local Ollama (`ollama` profile in `docker-compose.shared.yml`) to the **Gemini Embedding API** (`768` dimensions, `RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY` task types) with zero-downtime Blue-Green compatibility:

- **Additive Versioned Vector Schema (`V12`)**: Stores normalized vectors in new nullable `product.embedding_v2*` columns without modifying existing columns, keeping active `BLUE` releases (`ddl-auto=validate`) untouched during rollout.
- **Privacy-Safe Redis Query-Vector Cache (Fail-Open)**: Normalized public search queries are sanitized, SHA-256 hashed, and cached under `edkart:v1:emb:<sha256>` with a `24h` TTL (never storing raw queries, emails, order IDs, or PII). Outages or API rate limits fail open to SQL/keyword search in RDS without returning HTTP 500s.
- **Async Indexing & Admin Backfill**: Product create/update hooks schedule non-blocking after-commit `embedding_v2` regeneration alongside cache eviction. Administrators (`ROLE_ADMIN`) can check progress via `GET /api/admin/embeddings/status` and run idempotent backfills (`batchSize` `50–100`) via `POST /api/admin/embeddings/reindex`.
- **Safe Ollama Deprecation Cutover Order**:
  1. Set `GEMINI_API_KEY`, `EMBEDDING_MODEL`, and `EMBEDDING_DIMENSIONS` privately in `.env` and deploy `GREEN` (Flyway `V12` adds `embedding_v2*`).
  2. Run `POST /api/admin/embeddings/reindex` as `ROLE_ADMIN` to backfill all active products.
  3. Verify `GET /api/admin/embeddings/status` and `GET /api/products/semantic-search` on `GREEN`, then switch traffic.
  4. Only after `GREEN` is verified live and nothing references `ollama`, remove the deprecated `ollama` block from `docker-compose.shared.yml`.

Required environment variable **names only** (configure privately in `.env`, never commit values):

- `GEMINI_API_KEY`
- `EMBEDDING_MODEL`
- `EMBEDDING_DIMENSIONS`

## Running Tests

- **Backend**: `cd backend && ./mvnw test` (or `.\mvnw.cmd test` on Windows)
- **Web Frontend**: `cd frontend && npm run build && npx vitest run`
- **Mobile App**: `cd frontend-mobile && npm run typecheck`
- **AI Service**: `cd ai-service && pytest -v tests`
- **MCP Server**: `cd mcp-server && npm test`

## Security Notes

- All secrets, database hosts, API keys, and signing keys are injected solely via environment variables and excluded by `.gitignore`.
- Backend, AI, and MCP containers bind no public host ports; only edge Nginx exposes ports `80`/`443`.
- No `.env` files, private keys, database dumps, or personal credentials are committed to the repository.
- Application rollback switches traffic only and does **not** revert applied Flyway database migrations — always keep migrations backward-compatible and take an RDS snapshot before schema changes.
- Never place AI provider keys or internal service tokens inside `frontend/` or `frontend-mobile/`.
