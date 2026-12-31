#!/usr/bin/env bash
# Manual or automatic Blue-Green rollback script for EdKart.
# Verifies the previous environment is healthy, atomically switches Nginx back, runs public
# smoke tests, updates persistent deployment state, and logs the rollback event.
# NEVER modifies or restores the production AWS RDS database.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=active-environment.sh
source "${SCRIPT_DIR}/active-environment.sh"

TARGET_ENV=""
AUTO_MODE="false"
REASON="Manual rollback"

while (( $# > 0 )); do
  case "$1" in
    --to) TARGET_ENV="${2:-}"; shift 2 ;;
    --auto) AUTO_MODE="true"; shift ;;
    --reason) REASON="${2:-Manual rollback}"; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

mkdir -p "$(dirname "$EDKART_LOCK_FILE")" "$EDKART_STATE_DIR" "$EDKART_LOG_DIR"
exec 200>"$EDKART_LOCK_FILE"
if ! flock -n 200; then
  log_error "Another deployment or rollback holds ${EDKART_LOCK_FILE}. Aborting."
  exit 1
fi

CURRENT_NGINX_ENV="$(get_nginx_active_env)"
CURRENT_STATE_ENV="$(get_active_env)"
FROM_ENV="${CURRENT_NGINX_ENV:-$CURRENT_STATE_ENV}"

if [[ -z "$TARGET_ENV" ]]; then
  TARGET_ENV="$(read_state_field "previous_env" "")"
  if [[ -z "$TARGET_ENV" || "$TARGET_ENV" == "$FROM_ENV" ]]; then
    TARGET_ENV="$(opposite_env "$FROM_ENV")"
  fi
fi

validate_env_name "$TARGET_ENV"
log_warn "=== Starting $([[ "$AUTO_MODE" == "true" ]] && echo 'AUTOMATIC' || echo 'MANUAL') Rollback: ${FROM_ENV^^} -> ${TARGET_ENV^^} (reason: ${REASON}) ==="

# 1. Verify target rollback environment is healthy before switching traffic
if ! "${SCRIPT_DIR}/health-check.sh" "$TARGET_ENV"; then
  log_error "Rollback target '${TARGET_ENV^^}' failed health checks! Attempting to start stopped containers..."
  docker compose -p "edkart-${TARGET_ENV}" -f "${EDKART_REPO_DIR}/docker-compose.${TARGET_ENV}.yml" --env-file "$EDKART_ENV_FILE" up -d --no-build
  if ! "${SCRIPT_DIR}/health-check.sh" "$TARGET_ENV"; then
    log_error "CRITICAL: Rollback target '${TARGET_ENV^^}' is still unhealthy! Refusing blind switch."
    record_history "rollback" "FAILED" "$FROM_ENV" "$TARGET_ENV" "" "Target unhealthy: ${REASON}"
    exit 1
  fi
fi

# 2. Switch Nginx atomically and reload
sync_nginx_env_configs
if ! atomic_switch_nginx "$TARGET_ENV"; then
  log_error "CRITICAL: Nginx switch failed during rollback to ${TARGET_ENV^^}."
  record_history "rollback" "FAILED_NGINX" "$FROM_ENV" "$TARGET_ENV" "" "$REASON"
  exit 1
fi

# 3. Validate public production endpoint after rollback
SMOKE_STATUS="HEALTHY"
if ! "${SCRIPT_DIR}/health-check.sh" public "$TARGET_ENV"; then
  log_error "Post-rollback smoke test failed on ${TARGET_ENV^^}! Inspect logs immediately."
  SMOKE_STATUS="DEGRADED"
fi

# 4. Update persistent state and append history
ROLLBACK_TAG="$(read_state_field "env_tags" "{}" | python3 -c "import json,sys; d=json.loads(sys.stdin.read()); print(d.get('${TARGET_ENV}',''))" 2>/dev/null || true)"
ROLLBACK_SHA="$(read_state_field "previous_release" "${ROLLBACK_TAG%%-*}")"
write_deploy_state "$TARGET_ENV" "$FROM_ENV" "${ROLLBACK_SHA:-unknown}" "${ROLLBACK_TAG:-$TARGET_ENV}" "$SMOKE_STATUS" "ROLLBACK:${REASON}" "rollback"
record_history "rollback" "$([[ "$SMOKE_STATUS" == "HEALTHY" ]] && echo 'SUCCESS' || echo 'DEGRADED')" "$FROM_ENV" "$TARGET_ENV" "$ROLLBACK_TAG" "$REASON"

log_warn "Rollback finished: active=${TARGET_ENV^^}, status=${SMOKE_STATUS}."
log_warn "IMPORTANT: Application rollback does NOT revert applied Flyway database migrations."
