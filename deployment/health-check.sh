#!/usr/bin/env bash
# Service-specific health, readiness, dependency, and DNS-isolation validator for EdKart.
# Usage:
#   ./deployment/health-check.sh <blue|green> [--with-llm-smoke]
#   ./deployment/health-check.sh public <expected_blue_or_green>

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=active-environment.sh
source "${SCRIPT_DIR}/active-environment.sh"

MODE="${1:-}"
ARG2="${2:-}"
WITH_LLM_SMOKE="false"
MAX_RETRIES="${HEALTH_MAX_RETRIES:-18}"
RETRY_INTERVAL="${HEALTH_RETRY_INTERVAL:-5}"

if [[ "$ARG2" == "--with-llm-smoke" || "${3:-}" == "--with-llm-smoke" ]]; then
  WITH_LLM_SMOKE="true"
fi

wait_for_container_healthy() {
  local cname="$1"
  local attempt=1
  while (( attempt <= MAX_RETRIES )); do
    local state status
    state="$(docker inspect -f '{{.State.Status}}' "$cname" 2>/dev/null || echo 'missing')"
    status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cname" 2>/dev/null || echo 'missing')"
    if [[ "$state" == "running" && "$status" == "healthy" ]]; then
      log_info "Container healthy: ${cname}"
      return 0
    fi
    if [[ "$state" == "exited" || "$state" == "dead" ]]; then
      log_error "Container ${cname} stopped unexpectedly (state=${state}, health=${status})."
      return 1
    fi
    log_info "Waiting for ${cname} (attempt ${attempt}/${MAX_RETRIES}, state=${state}, health=${status})..."
    sleep "$RETRY_INTERVAL"
    ((attempt++))
  done
  log_error "Timed out waiting for container ${cname} to become healthy."
  return 1
}

retry_cmd() {
  local desc="$1"
  shift
  local attempt=1
  while (( attempt <= 6 )); do
    if "$@"; then
      return 0
    fi
    log_warn "Retry ${attempt}/6 failed: ${desc}"
    sleep 3
    ((attempt++))
  done
  log_error "Check failed after retries: ${desc}"
  return 1
}

check_env_stack() {
  local env_name="$1"
  validate_env_name "$env_name"

  local c_backend="edkart-${env_name}-backend"
  local c_mcp="edkart-${env_name}-mcp-server"
  local c_ai="edkart-${env_name}-ai-service"
  local c_front="edkart-${env_name}-frontend"
  local target_net="edkart-${env_name}-net"

  local llm_provider mcp_enabled
  llm_provider="$(read_env_flag LLM_PROVIDER gemini)"
  mcp_enabled="$(read_env_flag MCP_ENABLED true)"

  log_info "=== Mandatory Health Checks for ${env_name^^} ==="
  wait_for_container_healthy "$c_backend"
  wait_for_container_healthy "$c_mcp"
  wait_for_container_healthy "$c_ai"
  wait_for_container_healthy "$c_front"

  # 1. Backend readiness + RDS database query verification
  log_info "[${env_name}] Checking backend readiness and RDS database connectivity..."
  retry_cmd "${c_backend} readiness" bash -c \
    "docker exec '${c_backend}' curl -sf -m 5 http://127.0.0.1:8085/actuator/health/readiness | grep -q '\"UP\"'"
  retry_cmd "${c_backend} DB query (/api/products?size=1)" bash -c \
    "docker exec '${c_backend}' curl -sf -m 8 'http://127.0.0.1:8085/api/products?size=1' | grep -q '\"products\"'"
  retry_cmd "${c_backend} auth guard (/api/admin/reports -> 401/403)" bash -c \
    "code=\$(docker exec '${c_backend}' curl -s -m 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:8085/api/admin/reports); [[ \"\$code\" == \"401\" || \"\$code\" == \"403\" ]]"

  # 2. MCP server health + backendBaseUrl check
  log_info "[${env_name}] Checking MCP server readiness..."
  local mcp_health
  mcp_health="$(docker exec "$c_mcp" wget -qO- -T 5 http://127.0.0.1:3100/health)"
  python3 - "$mcp_health" <<'PY'
import json, sys
data = json.loads(sys.argv[1])
assert data.get("status") == "UP", f"MCP status != UP: {data}"
assert data.get("backendBaseUrl") == "http://backend:8085", f"Unexpected backendBaseUrl: {data}"
print("MCP health verified:", data.get("service"), data.get("backendBaseUrl"))
PY

  # 3. AI service health + MCP integration + JWT enforcement
  log_info "[${env_name}] Checking AI service readiness and MCP dependency..."
  local ai_health
  ai_health="$(docker exec "$c_ai" curl -sf -m 10 http://127.0.0.1:8000/health)"
  python3 - "$ai_health" "$mcp_enabled" "$llm_provider" <<'PY'
import json, sys
data = json.loads(sys.argv[1])
mcp_enabled = sys.argv[2].lower() == "true"
llm_provider = sys.argv[3].lower()
assert data.get("status") == "UP", f"AI status != UP: {data}"
if mcp_enabled:
    mcp = data.get("mcp") or {}
    assert mcp.get("status") == "UP", f"AI->MCP link unhealthy: {mcp}"
llm = data.get("llm") or {}
if llm_provider == "gemini":
    assert llm.get("configured") is True, f"Gemini not configured: {llm}"
print("AI health verified:", llm.get("provider"), llm.get("model"), "mcp=", (data.get("mcp") or {}).get("status"))
PY

  retry_cmd "${c_ai} auth guard (/api/ai/conversations -> 401)" bash -c \
    "code=\$(docker exec '${c_ai}' curl -s -m 5 -o /dev/null -w '%{http_code}' http://127.0.0.1:8000/api/ai/conversations); [[ \"\$code\" == \"401\" || \"\$code\" == \"403\" ]]"

  # 4. Internal DNS & Cross-Environment Isolation Verification
  log_info "[${env_name}] Verifying strict internal DNS isolation inside ${target_net}..."
  local expected_backend_ip expected_mcp_ip resolved_backend_ip resolved_mcp_ip
  expected_backend_ip="$(docker inspect -f "{{with index .NetworkSettings.Networks \"${target_net}\"}}{{.IPAddress}}{{end}}" "$c_backend")"
  expected_mcp_ip="$(docker inspect -f "{{with index .NetworkSettings.Networks \"${target_net}\"}}{{.IPAddress}}{{end}}" "$c_mcp")"
  resolved_backend_ip="$(docker exec "$c_ai" python3 -c 'import socket; print(socket.gethostbyname("backend"))')"
  resolved_mcp_ip="$(docker exec "$c_ai" python3 -c 'import socket; print(socket.gethostbyname("mcp-server"))')"

  if [[ -z "$expected_backend_ip" || "$resolved_backend_ip" != "$expected_backend_ip" ]]; then
    log_error "ISOLATION FAILURE: ${c_ai} resolved 'backend' to ${resolved_backend_ip}, expected ${expected_backend_ip} (${c_backend})."
    return 1
  fi
  if [[ -z "$expected_mcp_ip" || "$resolved_mcp_ip" != "$expected_mcp_ip" ]]; then
    log_error "ISOLATION FAILURE: ${c_ai} resolved 'mcp-server' to ${resolved_mcp_ip}, expected ${expected_mcp_ip} (${c_mcp})."
    return 1
  fi
  log_info "[${env_name}] DNS isolation OK (backend=${resolved_backend_ip}, mcp-server=${resolved_mcp_ip})."

  # 5. Live internal service-to-service chain checks from AI service & frontend
  retry_cmd "${c_ai} -> backend API" bash -c \
    "docker exec '${c_ai}' curl -sf -m 8 'http://backend:8085/api/products?size=1' | grep -q '\"products\"'"
  retry_cmd "${c_ai} -> mcp-server health" bash -c \
    "docker exec '${c_ai}' curl -sf -m 6 http://mcp-server:3100/health | grep -q '\"UP\"'"

  # 6. Frontend static HTML + built JS asset + internal proxy checks
  log_info "[${env_name}] Checking frontend HTML, static JS assets, and internal routes..."
  retry_cmd "${c_front} /healthz" bash -c \
    "docker exec '${c_front}' wget -qO- -T 5 http://127.0.0.1/healthz | grep -q 'ok'"
  local index_html asset_path
  index_html="$(docker exec "$c_front" wget -qO- -T 5 http://127.0.0.1/)"
  if ! echo "$index_html" | grep -qi "<!doctype html>"; then
    log_error "${c_front} root did not return valid HTML."
    return 1
  fi
  asset_path="$(echo "$index_html" | grep -oE '/assets/[^"]+\.js' | head -n 1 || true)"
  if [[ -n "$asset_path" ]]; then
    retry_cmd "${c_front} static asset ${asset_path}" bash -c \
      "docker exec '${c_front}' wget -q --spider -T 5 'http://127.0.0.1${asset_path}'"
  else
    log_warn "No /assets/*.js reference parsed from index.html (verify build output)."
  fi
  retry_cmd "${c_front} -> backend /api/products?size=1" bash -c \
    "docker exec '${c_front}' wget -qO- -T 8 'http://127.0.0.1/api/products?size=1' | grep -q '\"products\"'"
  retry_cmd "${c_front} -> ai-service /api/ai/health" bash -c \
    "docker exec '${c_front}' wget -qO- -T 8 http://127.0.0.1/api/ai/health | grep -q '\"UP\"'"

  # 7. Optional Ollama check (mandatory only if LLM_PROVIDER=ollama)
  if docker exec "$c_ai" curl -sf -m 4 http://ollama:11434/api/tags >/dev/null 2>&1; then
    log_info "[${env_name}] Optional shared Ollama embeddings reachable (http://ollama:11434)."
  elif [[ "$llm_provider" == "ollama" ]]; then
    log_error "Ollama is required (LLM_PROVIDER=ollama) but unreachable from ${c_ai}."
    return 1
  else
    log_warn "[${env_name}] Optional Ollama unreachable (non-fatal because LLM_PROVIDER=${llm_provider})."
  fi

  if [[ "$WITH_LLM_SMOKE" == "true" ]]; then
    log_info "[${env_name}] Running optional LLM health/config probe..."
    echo "$ai_health"
  fi

  log_info "=== ALL MANDATORY HEALTH CHECKS PASSED FOR ${env_name^^} ==="
}

check_public_endpoint() {
  local expected_env="${1:-}"
  if [[ -n "$expected_env" ]]; then
    validate_env_name "$expected_env"
  fi

  log_info "=== Public Production Smoke Tests (${EDKART_PUBLIC_URL}, expected=${expected_env:-any}) ==="
  local curl_opts=(-sS -m 10 --resolve "${EDKART_DOMAIN}:443:127.0.0.1")

  # /healthz header confirms active Nginx release (bounded retry for graceful async worker reload)
  local headers="" body="" hz_ok="false" hz_attempt=1
  while (( hz_attempt <= 10 )); do
    headers="$(curl "${curl_opts[@]}" -D - -o /tmp/edkart_hz.$$ "${EDKART_PUBLIC_URL}/healthz" 2>/dev/null || true)"
    body="$(cat /tmp/edkart_hz.$$ 2>/dev/null || true)"
    rm -f /tmp/edkart_hz.$$
    if [[ -z "$expected_env" ]]; then
      if [[ -n "$body" ]]; then hz_ok="true"; break; fi
    elif echo "$headers" | grep -iq "x-edkart-release: *${expected_env}" && echo "$body" | grep -q "${expected_env}-ok"; then
      hz_ok="true"
      break
    fi
    sleep 0.5
    ((hz_attempt++))
  done
  if [[ "$hz_ok" != "true" ]]; then
    log_error "Public /healthz did not converge to '${expected_env:-any}'. Last body='${body}', headers: ${headers}"
    return 1
  fi
  log_info "Public /healthz OK (${body})."

  # Storefront root + JS bundle
  local pub_code pub_html pub_asset
  pub_code="$(curl "${curl_opts[@]}" -o /tmp/edkart_root.$$ -w '%{http_code}' "${EDKART_PUBLIC_URL}/")"
  pub_html="$(cat /tmp/edkart_root.$$)"
  rm -f /tmp/edkart_root.$$
  [[ "$pub_code" == "200" ]] || { log_error "Public / returned HTTP ${pub_code}"; return 1; }
  pub_asset="$(echo "$pub_html" | grep -oE '/assets/[^"]+\.js' | head -n 1 || true)"
  if [[ -n "$pub_asset" ]]; then
    local acode
    acode="$(curl "${curl_opts[@]}" -o /dev/null -w '%{http_code}' "${EDKART_PUBLIC_URL}${pub_asset}")"
    [[ "$acode" == "200" ]] || { log_error "Public asset ${pub_asset} returned HTTP ${acode}"; return 1; }
  fi
  log_info "Public storefront & asset OK."

  # Backend API through Nginx
  curl "${curl_opts[@]}" -f "${EDKART_PUBLIC_URL}/api/products?size=1" | grep -q '"products"' \
    || { log_error "Public /api/products?size=1 failed."; return 1; }
  log_info "Public /api/products OK."

  # AI health + auth guard through Nginx
  curl "${curl_opts[@]}" -f "${EDKART_PUBLIC_URL}/api/ai/health" | grep -q '"UP"' \
    || { log_error "Public /api/ai/health failed."; return 1; }
  local ai_code
  ai_code="$(curl "${curl_opts[@]}" -o /dev/null -w '%{http_code}' "${EDKART_PUBLIC_URL}/api/ai/conversations")"
  [[ "$ai_code" == "401" || "$ai_code" == "403" ]] \
    || { log_error "Public /api/ai/conversations expected 401/403, got ${ai_code}"; return 1; }
  log_info "Public /api/ai health & auth guard OK."

  # WebSocket upgrade route check (must use HTTP/1.1 Upgrade; unauth handshake should be rejected by app, NOT 404/502)
  local ws_code
  ws_code="$(curl --http1.1 "${curl_opts[@]}" -o /dev/null -w '%{http_code}' \
    -H "Connection: Upgrade" -H "Upgrade: websocket" \
    -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
    "${EDKART_PUBLIC_URL}/ws/sync")"
  if [[ "$ws_code" == "404" || "$ws_code" == "502" || "$ws_code" == "503" || "$ws_code" == "504" ]]; then
    log_error "Public /ws/sync proxy failed with HTTP ${ws_code}."
    return 1
  fi
  log_info "Public /ws/sync route reachable (unauth handshake HTTP ${ws_code})."

  log_info "=== ALL PUBLIC SMOKE TESTS PASSED ==="
}

case "$MODE" in
  blue|green)
    check_env_stack "$MODE"
    ;;
  public)
    check_public_endpoint "$ARG2"
    ;;
  *)
    echo "Usage: $0 <blue|green> [--with-llm-smoke] | $0 public <blue|green>" >&2
    exit 1
    ;;
esac
