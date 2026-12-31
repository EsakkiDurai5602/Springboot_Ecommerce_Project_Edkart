# EdKart Blue-Green Troubleshooting

## 1. Deployment Lock Held
Error: `Another deployment or rollback is currently running (lock: /var/lock/edkart-deploy.lock).`
- Check active deploy process: `ps aux | grep -E 'deploy\.sh|rollback\.sh'`
- Only if no deploy is running, inspect/wait for completion; `flock` releases automatically once the owning process exits.

## 2. Backend Fails with Hibernate `ddl-auto=validate` Error
- Both Blue and Green enforce `SPRING_JPA_HIBERNATE_DDL_AUTO=validate`.
- Inspect logs: `./deployment/logs.sh <blue|green> backend 150`
- Confirm Flyway ran cleanly and entity mappings match the actual RDS schema. Do **not** switch production back to `update` on two concurrent backends.

## 3. `nginx -t` or Reload Failure
- Run: `docker exec edkart-nginx nginx -t`
- Verify symlink: `ls -la /etc/edkart/nginx/` (should point to `blue.conf` or `green.conf`).
- Verify certs exist and permissions are readable: `ls -la /etc/edkart/certs/`

## 4. `ai-service` Reports `mcp.status != UP`
- Check MCP logs: `./deployment/logs.sh <env> mcp-server 100`
- Confirm `EDKART_INTERNAL_SECRET`, `MCP_AUTH_TOKEN`, and `JWT_SECRET` exist in `.env` (never print their values!).
- Check internal DNS inside `<env>`: `docker exec edkart-<env>-ai-service python3 -c "import socket; print(socket.gethostbyname('mcp-server'))"`

## 5. Insufficient RAM or Disk During Build
- Inspect usage: `./deployment/status.sh` and `docker system df`
- Reclaim old BuildKit cache safely: `docker builder prune --filter until=168h`
- Never run `docker volume prune` or `docker compose down -v`.

## 6. WebSocket `/ws/sync` Disconnects During Switch
- Expected for existing sockets attached to the previous backend container (`RealtimeSyncService` is in-memory). New connections and client auto-reconnects land immediately on the newly active environment.

## 7. Verify Optional Shared Ollama Connection
- If `edkart-ollama` was recreated, reconnect it:
  `docker network connect --alias ollama edkart-shared-net edkart-ollama`
- Verify from AI container: `docker exec edkart-<env>-ai-service curl -sf http://ollama:11434/api/tags`
