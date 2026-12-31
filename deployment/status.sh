#!/usr/bin/env bash
# Operational status dashboard for EdKart Blue-Green Deployment.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=active-environment.sh
source "${SCRIPT_DIR}/active-environment.sh"

echo "================================================================"
echo "  EdKart Blue-Green Deployment Status  ($(date -u '+%Y-%m-%dT%H:%M:%SZ'))"
echo "================================================================"
echo "State active env : $(get_active_env)"
echo "Nginx active env : $(get_nginx_active_env || echo 'unknown')"
echo "Active symlink   : $(readlink "${EDKART_NGINX_DIR}/active.conf" 2>/dev/null || echo 'missing')"

if [[ -f "$EDKART_STATE_FILE" ]]; then
  echo ""
  echo "--- Persistent Deploy Metadata (${EDKART_STATE_FILE}) ---"
  cat "$EDKART_STATE_FILE"
fi

echo ""
echo "--- Shared Edge & Infrastructure ---"
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}' | grep -E 'NAME|edkart-nginx|edkart-ollama|edkart-caddy|edkart-mysql' || true

echo ""
echo "--- BLUE Environment Containers ---"
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}' | grep -E 'NAME|edkart-blue-' || echo "  (none)"

echo ""
echo "--- GREEN Environment Containers ---"
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}' | grep -E 'NAME|edkart-green-' || echo "  (none)"

echo ""
echo "--- Container Resource Usage ---"
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}'

echo ""
echo "--- Host Memory & Disk ---"
free -h
df -h /

echo ""
echo "--- TLS Certificate Expiry ---"
if [[ -f "${EDKART_CERTS_DIR}/fullchain.pem" ]]; then
  sudo openssl x509 -in "${EDKART_CERTS_DIR}/fullchain.pem" -noout -dates -subject 2>/dev/null || openssl x509 -in "${EDKART_CERTS_DIR}/fullchain.pem" -noout -dates -subject
else
  echo "  Certificate file not found at ${EDKART_CERTS_DIR}/fullchain.pem"
fi

echo ""
echo "--- Recent Deploy & Rollback History (last 10) ---"
if [[ -f "$EDKART_HISTORY_FILE" ]]; then
  tail -n 10 "$EDKART_HISTORY_FILE"
else
  echo "  (no history recorded yet)"
fi
