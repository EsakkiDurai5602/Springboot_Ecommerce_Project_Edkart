#!/usr/bin/env bash
# Shared state, locking, and atomic Nginx switching helpers for EdKart Blue-Green deployments.
# Can be sourced by other deployment scripts or executed directly:
#   ./deployment/active-environment.sh [active|inactive|status|nginx-active]

set -euo pipefail

EDKART_REPO_DIR="${EDKART_REPO_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
EDKART_ENV_FILE="${EDKART_ENV_FILE:-${EDKART_REPO_DIR}/.env}"
EDKART_STATE_DIR="${EDKART_STATE_DIR:-/var/lib/edkart}"
EDKART_STATE_FILE="${EDKART_STATE_DIR}/deploy-state.json"
EDKART_HISTORY_FILE="${EDKART_STATE_DIR}/history.jsonl"
EDKART_LOG_DIR="${EDKART_LOG_DIR:-/var/log/edkart}"
EDKART_DEPLOY_LOG="${EDKART_LOG_DIR}/deploy.log"
EDKART_NGINX_DIR="${EDKART_NGINX_DIR:-/etc/edkart/nginx}"
EDKART_CERTS_DIR="${EDKART_CERTS_DIR:-/etc/edkart/certs}"
EDKART_LOCK_FILE="${EDKART_LOCK_FILE:-${EDKART_STATE_DIR}/deploy.lock}"
EDKART_DOMAIN="${EDKART_DOMAIN:-edkart-shop.duckdns.org}"
EDKART_PUBLIC_URL="${EDKART_PUBLIC_URL:-https://${EDKART_DOMAIN}}"
EDKART_NGINX_CONTAINER="${EDKART_NGINX_CONTAINER:-edkart-nginx}"

log_info() {
  local msg="[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] [INFO] $*"
  echo "$msg"
  if [[ -w "$EDKART_LOG_DIR" ]] 2>/dev/null; then echo "$msg" >> "$EDKART_DEPLOY_LOG"; fi
}

log_warn() {
  local msg="[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] [WARN] $*"
  echo "$msg" >&2
  if [[ -w "$EDKART_LOG_DIR" ]] 2>/dev/null; then echo "$msg" >> "$EDKART_DEPLOY_LOG"; fi
}

log_error() {
  local msg="[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] [ERROR] $*"
  echo "$msg" >&2
  if [[ -w "$EDKART_LOG_DIR" ]] 2>/dev/null; then echo "$msg" >> "$EDKART_DEPLOY_LOG"; fi
}

validate_env_name() {
  local env_name="${1:-}"
  if [[ "$env_name" != "blue" && "$env_name" != "green" ]]; then
    log_error "Invalid environment name: '$env_name' (expected 'blue' or 'green')."
    return 1
  fi
}

opposite_env() {
  local env_name="${1:-blue}"
  if [[ "$env_name" == "blue" ]]; then echo "green"; else echo "blue"; fi
}

get_nginx_active_env() {
  local active_link="${EDKART_NGINX_DIR}/active.conf"
  if [[ -L "$active_link" ]]; then
    local target
    target="$(readlink "$active_link")"
    case "$target" in
      *blue.conf) echo "blue"; return 0 ;;
      *green.conf) echo "green"; return 0 ;;
    esac
  fi
  echo ""
}

get_active_env() {
  if [[ -f "$EDKART_STATE_FILE" ]]; then
    local env_name
    env_name="$(python3 - "$EDKART_STATE_FILE" <<'PY'
import json, sys
try:
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        data = json.load(f)
    val = str(data.get("active_env", "")).strip().lower()
    if val in ("blue", "green"):
        print(val)
except Exception:
    pass
PY
)"
    if [[ -n "$env_name" ]]; then
      echo "$env_name"
      return 0
    fi
  fi

  local nginx_env
  nginx_env="$(get_nginx_active_env)"
  if [[ -n "$nginx_env" ]]; then
    echo "$nginx_env"
    return 0
  fi

  echo "blue"
}

get_inactive_env() {
  opposite_env "$(get_active_env)"
}

sync_nginx_env_configs() {
  mkdir -p "$EDKART_NGINX_DIR"
  cp -f "${EDKART_REPO_DIR}/nginx/blue.conf" "${EDKART_NGINX_DIR}/blue.conf"
  cp -f "${EDKART_REPO_DIR}/nginx/green.conf" "${EDKART_NGINX_DIR}/green.conf"
  chmod 644 "${EDKART_NGINX_DIR}/blue.conf" "${EDKART_NGINX_DIR}/green.conf"
}

atomic_switch_nginx() {
  local target_env="$1"
  validate_env_name "$target_env"
  if [[ ! -f "${EDKART_NGINX_DIR}/${target_env}.conf" ]]; then
    log_error "Missing ${EDKART_NGINX_DIR}/${target_env}.conf"
    return 1
  fi

  local prev_env
  prev_env="$(get_nginx_active_env)"
  local tmp_link="${EDKART_NGINX_DIR}/.active.conf.tmp.$$"

  ln -sfn "${target_env}.conf" "$tmp_link"
  mv -Tf "$tmp_link" "${EDKART_NGINX_DIR}/active.conf"

  if docker ps --format '{{.Names}}' | grep -qx "$EDKART_NGINX_CONTAINER"; then
    if ! docker exec "$EDKART_NGINX_CONTAINER" nginx -t >/dev/null 2>&1; then
      log_error "nginx -t failed for target '${target_env}'! Reverting symlink."
      if [[ -n "$prev_env" ]]; then
        ln -sfn "${prev_env}.conf" "$tmp_link"
        mv -Tf "$tmp_link" "${EDKART_NGINX_DIR}/active.conf"
      fi
      docker exec "$EDKART_NGINX_CONTAINER" nginx -t || true
      return 1
    fi
    if ! docker exec "$EDKART_NGINX_CONTAINER" nginx -s reload; then
      log_error "nginx -s reload failed for target '${target_env}'! Reverting symlink."
      if [[ -n "$prev_env" ]]; then
        ln -sfn "${prev_env}.conf" "$tmp_link"
        mv -Tf "$tmp_link" "${EDKART_NGINX_DIR}/active.conf"
        docker exec "$EDKART_NGINX_CONTAINER" nginx -s reload || true
      fi
      return 1
    fi
    # nginx -s reload is asynchronous; wait briefly until new workers serve the target release
    sleep 1
    local attempt=1
    while (( attempt <= 10 )); do
      if curl -sS -m 3 --resolve "${EDKART_DOMAIN}:443:127.0.0.1" "${EDKART_PUBLIC_URL}/healthz" 2>/dev/null | grep -qx "${target_env}-ok"; then
        break
      fi
      sleep 0.5
      ((attempt++))
    done
  else
    log_warn "Container '${EDKART_NGINX_CONTAINER}' is not running; symlink updated to ${target_env}.conf only."
  fi
  log_info "Nginx traffic atomically switched: '${prev_env:-none}' -> '${target_env}'."
}

read_state_field() {
  local field="$1"
  local default_val="${2:-}"
  if [[ ! -f "$EDKART_STATE_FILE" ]]; then
    echo "$default_val"
    return 0
  fi
  python3 - "$EDKART_STATE_FILE" "$field" "$default_val" <<'PY'
import json, sys
try:
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        data = json.load(f)
    val = data.get(sys.argv[2], sys.argv[3])
    if isinstance(val, (dict, list)):
        print(json.dumps(val))
    elif val is None:
        print(sys.argv[3])
    else:
        print(val)
except Exception:
    print(sys.argv[3])
PY
}

write_deploy_state() {
  local active_env="$1"
  local previous_env="$2"
  local release_sha="$3"
  local image_tag="$4"
  local status="$5"
  local health_summary="${6:-}"
  local event_type="${7:-deploy}"

  mkdir -p "$EDKART_STATE_DIR"
  python3 - "$EDKART_STATE_FILE" "$active_env" "$previous_env" "$release_sha" "$image_tag" "$status" "$health_summary" "$event_type" <<'PY'
import json, os, sys
from datetime import datetime, timezone

path, active_env, prev_env, release_sha, image_tag, status, health_summary, event_type = sys.argv[1:]
now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

existing = {}
if os.path.exists(path):
    try:
        with open(path, "r", encoding="utf-8") as f:
            existing = json.load(f)
    except Exception:
        existing = {}

prev_tags = existing.get("env_tags", {})
if not isinstance(prev_tags, dict):
    prev_tags = {}

state = {
    "active_env": active_env,
    "previous_env": prev_env,
    "current_release": release_sha,
    "previous_release": existing.get("current_release") if event_type == "deploy" and existing.get("active_env") != active_env else existing.get("previous_release", ""),
    "env_tags": {**prev_tags, active_env: image_tag} if image_tag else prev_tags,
    "deployed_at": now,
    "status": status,
    "last_success_at": now if status == "HEALTHY" else existing.get("last_success_at", ""),
    "last_rollback_at": now if event_type == "rollback" else existing.get("last_rollback_at", ""),
    "health_summary": health_summary,
}

tmp_path = f"{path}.tmp.{os.getpid()}"
with open(tmp_path, "w", encoding="utf-8") as f:
    json.dump(state, f, indent=2)
    f.write("\n")
os.replace(tmp_path, path)
PY
}

record_history() {
  local event_type="$1"
  local status="$2"
  local from_env="$3"
  local to_env="$4"
  local image_tag="$5"
  local details="${6:-}"

  mkdir -p "$EDKART_STATE_DIR"
  python3 - "$EDKART_HISTORY_FILE" "$event_type" "$status" "$from_env" "$to_env" "$image_tag" "$details" <<'PY'
import json, sys
from datetime import datetime, timezone

path, event_type, status, from_env, to_env, image_tag, details = sys.argv[1:]
entry = {
    "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    "event": event_type,
    "status": status,
    "from_env": from_env,
    "to_env": to_env,
    "image_tag": image_tag,
    "details": details,
}
with open(path, "a", encoding="utf-8") as f:
    f.write(json.dumps(entry) + "\n")
PY
}

# Read a single non-secret flag safely from .env without sourcing/executing arbitrary lines
read_env_flag() {
  local key="$1"
  local fallback="${2:-}"
  if [[ ! -f "$EDKART_ENV_FILE" ]]; then
    echo "$fallback"
    return 0
  fi
  local line
  line="$(grep -E "^${key}=" "$EDKART_ENV_FILE" | tail -n 1 || true)"
  if [[ -z "$line" ]]; then
    echo "$fallback"
    return 0
  fi
  local val="${line#*=}"
  val="${val%\"}"
  val="${val#\"}"
  val="${val%\'}"
  val="${val#\'}"
  echo "${val:-$fallback}"
}

# CLI dispatch when executed directly (not sourced)
if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  case "${1:-status}" in
    active) get_active_env ;;
    inactive) get_inactive_env ;;
    nginx-active) get_nginx_active_env ;;
    status)
      if [[ -f "$EDKART_STATE_FILE" ]]; then
        cat "$EDKART_STATE_FILE"
      else
        echo "{\"active_env\":\"$(get_active_env)\",\"nginx_env\":\"$(get_nginx_active_env)\",\"status\":\"UNINITIALIZED\"}"
      fi
      ;;
    *)
      echo "Usage: $0 [active|inactive|nginx-active|status]" >&2
      exit 1
      ;;
  esac
fi
