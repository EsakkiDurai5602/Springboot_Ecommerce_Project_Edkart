#!/usr/bin/env bash
# Automated, locked, idempotent Blue-Green deployment script for EdKart.
# Builds and validates ALL services (frontend, backend, ai-service, mcp-server) in the inactive
# environment, switches Nginx atomically ONLY when healthy, smoke-tests production, and auto-rolls
# back on any post-switch failure.
#
# Usage:
#   ./deployment/deploy.sh [options]
# Options:
#   --skip-git              Do not run git pull (deploy current working tree)
#   --skip-build            Reuse existing images for IMAGE_TAG (requires --image-tag or existing)
#   --image-tag <tag>       Custom immutable image tag (default: <git-short-sha>-<UTC timestamp>)
#   --force-env <blue|green> Deploy explicitly to blue or green (e.g., initial BLUE bootstrap)
#   --no-switch             Build, start, and validate target env WITHOUT switching Nginx traffic
#   --with-llm-smoke        Include optional LLM health/provider details check
#   --no-prune              Skip safe old-image retention cleanup

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=active-environment.sh
source "${SCRIPT_DIR}/active-environment.sh"

SKIP_GIT="false"
SKIP_BUILD="false"
NO_SWITCH="false"
NO_PRUNE="false"
WITH_LLM_SMOKE="false"
FORCE_ENV=""
CUSTOM_TAG=""

while (( $# > 0 )); do
  case "$1" in
    --skip-git) SKIP_GIT="true"; shift ;;
    --skip-build) SKIP_BUILD="true"; shift ;;
    --no-switch) NO_SWITCH="true"; shift ;;
    --no-prune) NO_PRUNE="true"; shift ;;
    --with-llm-smoke) WITH_LLM_SMOKE="true"; shift ;;
    --force-env) FORCE_ENV="${2:-}"; shift 2 ;;
    --image-tag) CUSTOM_TAG="${2:-}"; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

# Acquire exclusive deployment lock to prevent concurrent deployments
mkdir -p "$(dirname "$EDKART_LOCK_FILE")" "$EDKART_STATE_DIR" "$EDKART_LOG_DIR"
exec 200>"$EDKART_LOCK_FILE"
if ! flock -n 200; then
  log_error "Another deployment or rollback is currently running (lock: ${EDKART_LOCK_FILE}). Aborting."
  exit 1
fi

check_resources() {
  local avail_ram_mb avail_disk_mb
  avail_ram_mb="$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)"
  avail_disk_mb="$(df -Pm / | awk 'NR==2 {print $4}')"
  log_info "Pre-flight resources: MemAvailable=${avail_ram_mb} MiB, DiskFree=${avail_disk_mb} MiB"

  if (( avail_ram_mb < 1200 )); then
    log_error "Insufficient available RAM (${avail_ram_mb} MiB < 1200 MiB) to safely run dual Blue-Green stacks. Aborting without stopping active production."
    exit 1
  fi
  if (( avail_disk_mb < 4096 )); then
    log_error "Insufficient free disk (${avail_disk_mb} MiB < 4096 MiB) for image build + rollback retention. Aborting."
    exit 1
  fi
}

cleanup_old_images() {
  local keep_tag_active="$1"
  local keep_tag_prev="$2"
  log_info "Running safe image retention cleanup (keeping active=${keep_tag_active}, prev=${keep_tag_prev:-none})..."
  local repo
  for repo in edkart-backend edkart-frontend edkart-ai-service edkart-mcp-server; do
    # Keep active, previous, blue, green, latest, and the 2 newest dated tags
    mapfile -t all_tags < <(docker images "$repo" --format '{{.Tag}}' | grep -v '^<none>$' || true)
    local kept=0
    local tag
    for tag in "${all_tags[@]}"; do
      if [[ "$tag" == "$keep_tag_active" || "$tag" == "$keep_tag_prev" || "$tag" == "blue" || "$tag" == "green" || "$tag" == "latest" ]]; then
        continue
      fi
      if (( kept < 2 )); then
        kept=$((kept + 1))
        continue
      fi
      # Never remove an image used by any container (running or stopped)
      if docker ps -a --format '{{.Image}}' | grep -qx "${repo}:${tag}"; then
        continue
      fi
      docker rmi "${repo}:${tag}" >/dev/null 2>&1 || true
      log_info "Pruned old unreferenced image ${repo}:${tag}"
    done
  done
  docker image prune -f >/dev/null 2>&1 || true
}

# STEP 1 & 2: Determine active and inactive environments
CURRENT_ENV="$(get_active_env)"
if [[ -n "$FORCE_ENV" ]]; then
  validate_env_name "$FORCE_ENV"
  TARGET_ENV="$FORCE_ENV"
else
  TARGET_ENV="$(get_inactive_env)"
fi
TARGET_COMPOSE="${EDKART_REPO_DIR}/docker-compose.${TARGET_ENV}.yml"
TARGET_PROJECT="edkart-${TARGET_ENV}"

if [[ ! -f "$TARGET_COMPOSE" ]]; then
  log_error "Missing Compose file: ${TARGET_COMPOSE}"
  exit 1
fi
if [[ ! -f "$EDKART_ENV_FILE" ]]; then
  log_error "Missing environment file: ${EDKART_ENV_FILE}"
  exit 1
fi

log_info "=== Starting Blue-Green Deployment: active=${CURRENT_ENV^^} -> target=${TARGET_ENV^^} ==="
check_resources

# Ensure external networks exist
for net in edkart-shared-net edkart-redis-net "edkart-${TARGET_ENV}-net"; do
  docker network inspect "$net" >/dev/null 2>&1 || docker network create "$net" >/dev/null
done

# STEP 3: Update source code
cd "$EDKART_REPO_DIR"
if [[ "$SKIP_GIT" == "false" ]]; then
  log_info "Fetching latest source from origin/main..."
  git fetch origin main
  git pull --ff-only origin main
else
  log_info "Skipping git pull (--skip-git)."
fi

RELEASE_SHA="$(git rev-parse --short HEAD)"
IMAGE_TAG="${CUSTOM_TAG:-${RELEASE_SHA}-$(date -u '+%Y%m%d%H%M%S')}"
PREV_TAG="$(read_state_field "env_tags" "{}" | python3 -c "import json,sys; d=json.loads(sys.stdin.read()); print(d.get('${CURRENT_ENV}',''))" 2>/dev/null || true)"
export IMAGE_TAG

log_info "Release SHA: ${RELEASE_SHA} | Image Tag: ${IMAGE_TAG}"

# Keep Nginx templates synced on host (does NOT alter active.conf symlink)
sync_nginx_env_configs

# STEP 4: Sequentially build all updated images to cap RAM/CPU spikes on 2 vCPU EC2
if [[ "$SKIP_BUILD" == "false" ]]; then
  log_info "Building all ${TARGET_ENV^^} images sequentially (COMPOSE_PARALLEL_LIMIT=1)..."
  export COMPOSE_PARALLEL_LIMIT=1
  for svc in backend mcp-server ai-service frontend; do
    log_info "Building service: ${svc} (tag=${IMAGE_TAG})"
    docker compose -p "$TARGET_PROJECT" -f "$TARGET_COMPOSE" --env-file "$EDKART_ENV_FILE" build "$svc"
  done
else
  log_info "Skipping Docker image build (--skip-build); using IMAGE_TAG=${IMAGE_TAG}."
fi

# STEP 5: Start all containers in the inactive environment
log_info "Starting all services in ${TARGET_ENV^^} (${TARGET_PROJECT})..."
docker compose -p "$TARGET_PROJECT" -f "$TARGET_COMPOSE" --env-file "$EDKART_ENV_FILE" up -d --no-build --remove-orphans

# STEP 6, 7, 8, 9: Health, readiness, DB, AI, MCP, auth & DNS isolation checks
HEALTH_ARGS=("$TARGET_ENV")
if [[ "$WITH_LLM_SMOKE" == "true" ]]; then
  HEALTH_ARGS+=("--with-llm-smoke")
fi

if ! "${SCRIPT_DIR}/health-check.sh" "${HEALTH_ARGS[@]}"; then
  log_error "Mandatory health/integration checks FAILED for ${TARGET_ENV^^}. Production traffic remains on ${CURRENT_ENV^^}."
  record_history "deploy" "FAILED_PRE_SWITCH" "$CURRENT_ENV" "$TARGET_ENV" "$IMAGE_TAG" "Health/integration checks failed before Nginx switch"
  exit 1
fi

if [[ "$NO_SWITCH" == "true" ]]; then
  log_info "--no-switch specified: ${TARGET_ENV^^} is healthy and ready. Production traffic NOT switched."
  record_history "deploy" "VALIDATED_NO_SWITCH" "$CURRENT_ENV" "$TARGET_ENV" "$IMAGE_TAG" "Validated without switching traffic"
  exit 0
fi

# STEP 10 & 11: Atomically switch Nginx & reload gracefully
if ! atomic_switch_nginx "$TARGET_ENV"; then
  log_error "Nginx switch failed! Production traffic remains on ${CURRENT_ENV^^}."
  record_history "deploy" "FAILED_NGINX_SWITCH" "$CURRENT_ENV" "$TARGET_ENV" "$IMAGE_TAG" "Nginx validation or reload failed"
  exit 1
fi

# STEP 12: Production smoke tests through public HTTPS Nginx endpoint
if ! "${SCRIPT_DIR}/health-check.sh" public "$TARGET_ENV"; then
  log_error "Post-switch public smoke tests FAILED for ${TARGET_ENV^^}! Triggering AUTOMATIC ROLLBACK to ${CURRENT_ENV^^}..."
  record_history "deploy" "FAILED_POST_SWITCH" "$CURRENT_ENV" "$TARGET_ENV" "$IMAGE_TAG" "Post-switch smoke test failed; auto-rollback triggered"
  if [[ "$CURRENT_ENV" != "$TARGET_ENV" ]]; then
    flock -u 200 || true
    "${SCRIPT_DIR}/rollback.sh" --to "$CURRENT_ENV" --auto --reason "Post-switch smoke tests failed for ${TARGET_ENV} (${IMAGE_TAG})"
  fi
  exit 1
fi

# STEP 13: Persist new active environment metadata
write_deploy_state "$TARGET_ENV" "$CURRENT_ENV" "$RELEASE_SHA" "$IMAGE_TAG" "HEALTHY" "ALL_MANDATORY_CHECKS_PASSED" "deploy"
record_history "deploy" "SUCCESS" "$CURRENT_ENV" "$TARGET_ENV" "$IMAGE_TAG" "Switched atomically after full validation"

# STEP 14: Retain previous environment for instant rollback
log_info "Retaining previous environment '${CURRENT_ENV^^}' running for instant rollback."

# STEP 15: Safe image retention cleanup
if [[ "$NO_PRUNE" == "false" ]]; then
  cleanup_old_images "$IMAGE_TAG" "$PREV_TAG"
fi

log_info "=== DEPLOYMENT COMPLETE: ACTIVE=${TARGET_ENV^^} | RELEASE=${IMAGE_TAG} | ROLLBACK_READY=${CURRENT_ENV^^} ==="
