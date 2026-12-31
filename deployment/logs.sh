#!/usr/bin/env bash
# View separated logs for BLUE, GREEN, Nginx, Ollama, or deployment history.
# Usage:
#   ./deployment/logs.sh blue [backend|frontend|ai-service|mcp-server] [tail_lines]
#   ./deployment/logs.sh green [backend|frontend|ai-service|mcp-server] [tail_lines]
#   ./deployment/logs.sh nginx [blue|green|all] [tail_lines]
#   ./deployment/logs.sh ollama [tail_lines]
#   ./deployment/logs.sh deploy [tail_lines]
#   ./deployment/logs.sh history [tail_lines]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=active-environment.sh
source "${SCRIPT_DIR}/active-environment.sh"

TARGET="${1:-}"
ARG2="${2:-}"
ARG3="${3:-100}"

case "$TARGET" in
  blue|green)
    SVC="${ARG2:-}"
    LINES="${ARG3:-100}"
    if [[ -n "$SVC" ]]; then
      docker logs --tail "$LINES" "edkart-${TARGET}-${SVC}"
    else
      docker compose -p "edkart-${TARGET}" -f "${EDKART_REPO_DIR}/docker-compose.${TARGET}.yml" logs --tail "$LINES"
    fi
    ;;
  nginx)
    SCOPE="${ARG2:-all}"
    LINES="${ARG3:-100}"
    case "$SCOPE" in
      blue)
        tail -n "$LINES" "${EDKART_LOG_DIR}/nginx/blue-access.log" "${EDKART_LOG_DIR}/nginx/blue-error.log" 2>/dev/null || echo "No blue nginx logs yet."
        ;;
      green)
        tail -n "$LINES" "${EDKART_LOG_DIR}/nginx/green-access.log" "${EDKART_LOG_DIR}/nginx/green-error.log" 2>/dev/null || echo "No green nginx logs yet."
        ;;
      all)
        docker logs --tail "$LINES" "$EDKART_NGINX_CONTAINER" 2>/dev/null || true
        tail -n "$LINES" "${EDKART_LOG_DIR}/nginx/"*.log 2>/dev/null || true
        ;;
      *) echo "Usage: $0 nginx [blue|green|all] [tail_lines]" >&2; exit 1 ;;
    esac
    ;;
  ollama)
    docker logs --tail "${ARG2:-100}" edkart-ollama
    ;;
  deploy)
    tail -n "${ARG2:-100}" "$EDKART_DEPLOY_LOG" 2>/dev/null || echo "No deploy log yet."
    ;;
  history)
    tail -n "${ARG2:-30}" "$EDKART_HISTORY_FILE" 2>/dev/null || echo "No deploy history yet."
    ;;
  *)
    echo "Usage: $0 <blue|green|nginx|ollama|deploy|history> [service|scope] [tail_lines]" >&2
    exit 1
    ;;
esac
