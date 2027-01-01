#!/usr/bin/env bash
# One-time safe bootstrap script for EdKart Blue-Green Deployment on AWS EC2.
# Run without flags first to prepare directories, backups, networks, logrotate, and TLS copies.
# Pass `--cutover-from-caddy` ONLY when ready for the brief (~2-5s) port 80/443 swap from Caddy to Nginx.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=active-environment.sh
source "${SCRIPT_DIR}/active-environment.sh"

CUTOVER_CADDY="false"
for arg in "$@"; do
  case "$arg" in
    --cutover-from-caddy) CUTOVER_CADDY="true" ;;
    *) echo "Unknown flag: $arg" >&2; exit 1 ;;
  esac
done

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || { log_error "Missing required command: $1"; exit 1; }
}

require_cmd docker
require_cmd python3
require_cmd openssl
require_cmd curl
require_cmd flock
docker compose version >/dev/null

BACKUP_DIR="/var/backups/edkart/$(date -u '+%Y%m%dT%H%M%SZ')"
log_info "Creating backup directory: ${BACKUP_DIR}"
sudo mkdir -p "$BACKUP_DIR" "$EDKART_STATE_DIR" "$EDKART_LOG_DIR/nginx" "$EDKART_NGINX_DIR" "$EDKART_CERTS_DIR" /var/www/certbot
sudo chown -R "$(id -u):$(id -g)" "$EDKART_STATE_DIR" "$EDKART_LOG_DIR" "$EDKART_NGINX_DIR"

# 1. Back up existing configurations (never print secrets!)
for f in docker-compose.yml Caddyfile .env; do
  if [[ -f "${EDKART_REPO_DIR}/${f}" ]]; then
    sudo cp -a "${EDKART_REPO_DIR}/${f}" "${BACKUP_DIR}/${f}"
  fi
done
sudo chmod 600 "${BACKUP_DIR}/.env" 2>/dev/null || true
log_info "Existing configs backed up safely to ${BACKUP_DIR}."

# 2. Configure Nginx logrotate (14 daily rotated files)
if [[ -d /etc/logrotate.d ]]; then
  sudo tee /etc/logrotate.d/edkart-nginx >/dev/null <<'EOF'
/var/log/edkart/nginx/*.log {
    daily
    rotate 14
    compress
    delaycompress
    missingok
    notifempty
    sharedscripts
    postrotate
        docker exec edkart-nginx nginx -s reopen >/dev/null 2>&1 || true
    endscript
}
EOF
  log_info "Configured /etc/logrotate.d/edkart-nginx."
fi

# 3. Create Docker daemon log rotation config if missing (does NOT restart Docker!)
if [[ ! -f /etc/docker/daemon.json ]]; then
  sudo tee /etc/docker/daemon.json >/dev/null <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "5"
  }
}
EOF
  log_warn "Created /etc/docker/daemon.json (takes effect for future containers after Docker reload/restart; per-service Compose log limits apply immediately)."
fi

# 4. Create isolated Docker networks idempotently
for net in edkart-shared-net edkart-redis-net edkart-blue-net edkart-green-net; do
  if ! docker network inspect "$net" >/dev/null 2>&1; then
    docker network create "$net" >/dev/null
    log_info "Created Docker network: ${net}"
  else
    log_info "Docker network already exists: ${net}"
  fi
done

# 5. Attach existing shared edkart-ollama container cleanly (zero downtime!)
if docker ps --format '{{.Names}}' | grep -qx "edkart-ollama"; then
  if ! docker inspect -f '{{json .NetworkSettings.Networks}}' edkart-ollama | grep -q '"edkart-shared-net"'; then
    docker network connect --alias ollama edkart-shared-net edkart-ollama
    log_info "Attached existing edkart-ollama to edkart-shared-net (alias: ollama)."
  else
    log_info "edkart-ollama already attached to edkart-shared-net."
  fi
else
  log_warn "edkart-ollama not running. Start via: docker compose -p edkart-shared -f docker-compose.shared.yml --profile ollama up -d ollama"
fi

# 6. Copy live Let's Encrypt TLS certificate & private key from Caddy volume (non-destructive!)
if [[ ! -s "${EDKART_CERTS_DIR}/fullchain.pem" || ! -s "${EDKART_CERTS_DIR}/privkey.pem" ]]; then
  if docker ps --format '{{.Names}}' | grep -qx "edkart-caddy"; then
    CADDY_CERT_DIR="/data/caddy/certificates/acme-v02.api.letsencrypt.org-directory/${EDKART_DOMAIN}"
    docker cp "edkart-caddy:${CADDY_CERT_DIR}/${EDKART_DOMAIN}.crt" "/tmp/edkart_fullchain.$$"
    docker cp "edkart-caddy:${CADDY_CERT_DIR}/${EDKART_DOMAIN}.key" "/tmp/edkart_privkey.$$"
    sudo mv "/tmp/edkart_fullchain.$$" "${EDKART_CERTS_DIR}/fullchain.pem"
    sudo mv "/tmp/edkart_privkey.$$" "${EDKART_CERTS_DIR}/privkey.pem"
    sudo chmod 644 "${EDKART_CERTS_DIR}/fullchain.pem"
    sudo chmod 600 "${EDKART_CERTS_DIR}/privkey.pem"
    log_info "Copied live TLS cert/key from edkart-caddy to ${EDKART_CERTS_DIR}."
    sudo openssl x509 -in "${EDKART_CERTS_DIR}/fullchain.pem" -noout -dates -subject
  else
    log_error "No TLS cert found at ${EDKART_CERTS_DIR} and edkart-caddy is not running."
    exit 1
  fi
else
  log_info "TLS cert already present at ${EDKART_CERTS_DIR}."
  sudo openssl x509 -in "${EDKART_CERTS_DIR}/fullchain.pem" -noout -dates -subject
fi

# 7. Populate /etc/edkart/nginx configs & default symlink -> blue.conf
sync_nginx_env_configs
if [[ ! -L "${EDKART_NGINX_DIR}/active.conf" ]]; then
  ln -sfn blue.conf "${EDKART_NGINX_DIR}/active.conf"
  log_info "Initialized ${EDKART_NGINX_DIR}/active.conf -> blue.conf"
fi

# 8. Optional dry-run Nginx syntax validation using temporary container (does not touch ports 80/443!)
docker run --rm \
  -v "${EDKART_REPO_DIR}/nginx/nginx.conf:/etc/nginx/nginx.conf:ro" \
  -v "${EDKART_NGINX_DIR}:/etc/nginx/active:ro" \
  -v "${EDKART_CERTS_DIR}:/etc/nginx/certs:ro" \
  -v "/var/www/certbot:/var/www/certbot:ro" \
  nginx:1.27-alpine nginx -t
log_info "Edge Nginx config syntax validated cleanly."

# 9. Cut over ports 80/443 from edkart-caddy -> edkart-nginx ONLY when explicitly requested
if [[ "$CUTOVER_CADDY" == "true" ]]; then
  ACTIVE_NOW="$(get_active_env)"
  log_info "Verifying ${ACTIVE_NOW^^} environment is healthy BEFORE stopping edkart-caddy..."
  "${SCRIPT_DIR}/health-check.sh" "$ACTIVE_NOW"

  if docker ps --format '{{.Names}}' | grep -qx "edkart-caddy"; then
    log_info "Stopping edkart-caddy (container and volume RETAINED for instant fallback)..."
    docker stop edkart-caddy
  fi

  log_info "Starting edkart-nginx on ports 80/443..."
  if ! docker compose -p edkart-shared -f "${EDKART_REPO_DIR}/docker-compose.shared.yml" up -d nginx; then
    log_error "Failed to start edkart-nginx! Restoring edkart-caddy immediately..."
    docker start edkart-caddy || true
    exit 1
  fi

  sleep 3
  if ! "${SCRIPT_DIR}/health-check.sh" public "$ACTIVE_NOW"; then
    log_error "Public smoke test failed after cutover! Restoring edkart-caddy immediately..."
    docker compose -p edkart-shared -f "${EDKART_REPO_DIR}/docker-compose.shared.yml" stop nginx || true
    docker start edkart-caddy || true
    exit 1
  fi

  log_info "Cutover complete! Production is now served by edkart-nginx -> ${ACTIVE_NOW^^}."
  log_info "Reminder: Configure Certbot webroot renewal with --deploy-hook 'docker exec edkart-nginx nginx -s reload' (see docs/deployment-guide.md)."
else
  log_info "Bootstrap complete (production traffic untouched). Next steps:"
  log_info "  1. Start & validate BLUE: ./deployment/deploy.sh --force-env blue --skip-git --no-switch"
  log_info "  2. Run cutover:           ./deployment/setup.sh --cutover-from-caddy"
fi
