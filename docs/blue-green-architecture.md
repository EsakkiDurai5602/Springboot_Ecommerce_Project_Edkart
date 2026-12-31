# EdKart Blue-Green Deployment Architecture

## Overview
EdKart uses a dual-environment **Blue-Green** container deployment on AWS EC2 (`m7i-flex.large`, 2 vCPU, 7.6 GiB RAM, 4 GiB swap, 40 GiB NVMe disk) managed with Docker Compose and an edge **Nginx** reverse proxy.

Only **one** environment (`blue` or `green`) serves live production traffic at a time. All four application services switch **atomically together** as one coordinated release:
- `frontend` (React 18 + Vite static SPA on internal Nginx)
- `backend` (Spring Boot 3.5.7 / Java 21 REST API + `/ws/sync` WebSocket)
- `mcp-server` (Node.js 20 Streamable HTTP MCP bridge)
- `ai-service` (Python FastAPI AI assistant / Gemini + MCP client)

## Architecture Diagram

```text
                        Users (Web & Mobile)
                                 |
                           HTTPS 443 / HTTP 80
                                 v
             +---------------------------------------+
             |     edkart-nginx (edge container)     |
             |  TLS: Let's Encrypt + Certbot webroot |
             |  Atomic symlink: /etc/edkart/nginx/   |
             |     active.conf -> blue.conf|green    |
             +---------------------------------------+
                    /                         \
        ACTIVE (all routes)               STANDBY (no traffic)
                  v                             v
  +-------------------------------+  +-------------------------------+
  | Project: edkart-blue          |  | Project: edkart-green         |
  | Network: edkart-blue-net      |  | Network: edkart-green-net     |
  |  - edkart-blue-frontend :80   |  |  - edkart-green-frontend :80  |
  |  - edkart-blue-backend :8085  |  |  - edkart-green-backend :8085 |
  |  - edkart-blue-mcp-srv :3100  |  |  - edkart-green-mcp-srv :3100 |
  |  - edkart-blue-ai-svc  :8000  |  |  - edkart-green-ai-svc  :8000 |
  +-------------------------------+  +-------------------------------+
                   \                           /
                    v                         v
  +-----------------------------------------------------------------+
  | Shared Infrastructure (NOT duplicated per release)              |
  |  - AWS RDS MySQL 8.4 (single prod DB, Flyway, ddl-auto=validate)|
  |  - edkart-ollama (shared embeddings on edkart-shared-net)       |
  |  - External volume: springboot_ecommerce_project_edkart_backend_uploads |
  |  - External volume: springboot_ecommerce_project_edkart_ai_data |
  +-----------------------------------------------------------------+
```

## Network & Security Isolation
- **Strict DNS isolation**: Inside `edkart-blue-net`, internal aliases `backend`, `mcp-server`, `ai-service`, and `frontend` resolve strictly to `edkart-blue-*`. Inside `edkart-green-net`, they resolve strictly to `edkart-green-*`.
- **Cross-env check**: `deployment/health-check.sh` compares the resolved IP of `backend` and `mcp-server` inside `edkart-<env>-ai-service` against the exact container IP of the same color.
- **No public app ports**: Zero host ports are bound by `frontend`, `backend`, `ai-service`, or `mcp-server`. Only `edkart-nginx` binds `80` and `443`.
- **Secrets management**: All credentials stay inside EC2's `.env` (`chmod 600`, gitignored). No secrets are committed to Compose files, Nginx configs, or logs.

## Resource Allocation
| Service | Memory Limit | CPU Limit | Logging |
|---|---:|---:|---|
| `edkart-nginx` | `128m` | `0.5` | `json-file` (`10m` x `5`) + host `logrotate` |
| `edkart-ollama` (shared) | `768m` | `1.0` | `json-file` (`10m` x `5`) |
| `backend` (per env) | `1024m` (JVM max ~75%) | `1.0` | `json-file` (`10m` x `5`) |
| `ai-service` (per env) | `384m` | `0.75` | `json-file` (`10m` x `5`) |
| `mcp-server` (per env) | `256m` | `0.5` | `json-file` (`10m` x `5`) |
| `frontend` (per env) | `128m` | `0.5` | `json-file` (`10m` x `5`) |

## Known Limitations
- **AI Conversation Store (SQLite WAL)**: `ai_data` currently holds `conversations.db` (SQLite with `journal_mode=WAL` and `busy_timeout=5000`). Pre-switch health checks are strictly read-only to minimize write contention. Long-term improvement: move AI conversation tables to AWS RDS MySQL.
- **WebSocket Sessions**: `RealtimeSyncService` stores sessions in JVM memory. Existing sockets stay pinned to the old container until clients reconnect/refresh after Nginx reloads.
- **Legacy Database Container**: `edkart-mysql` remains untouched unless explicitly retired; production traffic uses external AWS RDS MySQL 8.4.
- **Database Rollbacks**: Application rollback does **not** reverse applied Flyway migrations. Always write backward-compatible (expand-and-contract) migrations.
