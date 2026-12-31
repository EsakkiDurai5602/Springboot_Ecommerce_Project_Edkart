# EdKart Blue-Green Deployment Guide

## Files & Layout
- `docker-compose.shared.yml` — Shared edge `edkart-nginx` and optional `ollama` profile
- `docker-compose.blue.yml` — Independent `edkart-blue` project
- `docker-compose.green.yml` — Independent `edkart-green` project
- `nginx/nginx.conf`, `nginx/blue.conf`, `nginx/green.conf` — Edge routing & atomic switch targets
- `deployment/` — `setup.sh`, `deploy.sh`, `rollback.sh`, `health-check.sh`, `status.sh`, `logs.sh`, `active-environment.sh`
- Persistent state: `/var/lib/edkart/deploy-state.json` and `/var/lib/edkart/history.jsonl`
- Lock file: `/var/lock/edkart-deploy.lock`

## 1. One-Time Bootstrap on EC2
```bash
cd ~/Springboot_Ecommerce_Project_Edkart
git pull origin main
chmod +x deployment/*.sh

# Prepare backups, networks, log rotation, TLS cert copies, and validate Nginx config
./deployment/setup.sh

# Build, start, and validate BLUE without touching live traffic
./deployment/deploy.sh --force-env blue --skip-git --no-switch

# Brief (~2-5s) one-time swap from edkart-caddy -> edkart-nginx
./deployment/setup.sh --cutover-from-caddy
```

## 2. Routine Automated Deployments
```bash
cd ~/Springboot_Ecommerce_Project_Edkart
./deployment/deploy.sh
```

What `deploy.sh` executes:
1. Acquires exclusive `flock` deployment lock.
2. Reads active environment (`blue` or `green`) and selects the opposite inactive target.
3. Checks EC2 RAM (`>= 1200 MiB` available) and disk (`>= 4096 MiB` free).
4. Runs `git pull --ff-only origin main` (unless `--skip-git`).
5. Builds all 4 images sequentially (`COMPOSE_PARALLEL_LIMIT=1`) with immutable tag `<git-sha>-<UTC-timestamp>`.
6. Starts the inactive environment (`up -d --no-build`).
7. Runs mandatory checks (`health-check.sh <target>`): container health, `/actuator/health/readiness`, RDS `/api/products?size=1`, MCP `/health`, AI `/health`, auth guards (`401`/`403`), internal DNS isolation, and frontend static bundle/proxy routes.
8. Atomically swaps `/etc/edkart/nginx/active.conf` symlink via `ln -sfn` + `mv -Tf`, validates `nginx -t`, and runs `nginx -s reload`.
9. Runs public HTTPS smoke tests (`health-check.sh public <target>`), including `/healthz` `X-EdKart-Release` header and HTTP/1.1 `/ws/sync` upgrade route.
10. Automatically triggers `rollback.sh --auto` if reload or post-switch smoke tests fail.
11. Persists state in `/var/lib/edkart/deploy-state.json` and history in `/var/lib/edkart/history.jsonl`.
12. Keeps the previous environment running for instant rollback and safely prunes old unreferenced images (retaining active, previous, and latest 2 historical tags).

## 3. Useful Flags
```bash
./deployment/deploy.sh --skip-git              # Deploy current local checkout
./deployment/deploy.sh --no-switch             # Build & validate inactive env only
./deployment/deploy.sh --with-llm-smoke        # Include detailed LLM health output
./deployment/deploy.sh --no-prune              # Keep all historical images
./deployment/deploy.sh --force-env green       # Explicitly target green
```

## 4. Monitoring & Logs
```bash
./deployment/status.sh                         # Full status, RAM, disk, certs, history
./deployment/logs.sh blue backend 150          # Logs for specific env + service
./deployment/logs.sh green ai-service 150
./deployment/logs.sh nginx blue 100            # Separate Nginx logs for blue/green
./deployment/logs.sh deploy 100                # Deployment automation log
./deployment/logs.sh history 20                # Append-only deploy/rollback JSONL log
```

## 5. Automated TLS Renewal (Certbot Webroot)
After cutover from Caddy to Nginx, install Certbot on Amazon Linux 2023 (`sudo dnf install -y certbot`), confirm port 80 serves `/.well-known/acme-challenge/` from `/var/www/certbot`, and configure a renewal hook:
```bash
sudo certbot certonly --webroot -w /var/www/certbot \
  -d edkart-shop.duckdns.org \
  --deploy-hook "cp /etc/letsencrypt/live/edkart-shop.duckdns.org/fullchain.pem /etc/edkart/certs/fullchain.pem && cp /etc/letsencrypt/live/edkart-shop.duckdns.org/privkey.pem /etc/edkart/certs/privkey.pem && chmod 600 /etc/edkart/certs/privkey.pem && docker exec edkart-nginx nginx -s reload"
```
Verify renewal dry run with `sudo certbot renew --dry-run`.

## 6. Database Migration Discipline
- `SPRING_JPA_HIBERNATE_DDL_AUTO` is strictly set to `validate` in both Blue and Green.
- Always take an AWS RDS snapshot before releasing a new Flyway migration.
- Use additive/expand-and-contract migrations only (new nullable columns, new tables, new indexes) so both old and new backends coexist cleanly.
- Never run `docker compose down -v` on production volumes.
