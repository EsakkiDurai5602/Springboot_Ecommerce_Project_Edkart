# EdKart Blue-Green Rollback Guide

## Instant Manual Rollback
To immediately return all production traffic (frontend, backend API, uploads, WebSocket sync, AI service) to the retained previous environment:

```bash
cd ~/Springboot_Ecommerce_Project_Edkart
./deployment/rollback.sh --reason "Observed issue after release"
```

You can also target a specific color explicitly:
```bash
./deployment/rollback.sh --to blue --reason "Manual revert to blue"
```

## Automatic Rollback
`deployment/deploy.sh` automatically invokes `rollback.sh --auto` when:
- Post-switch `health-check.sh public <target>` fails (wrong `X-EdKart-Release` header, storefront `!= 200`, JS asset error, `/api/products` DB query error, `/api/ai/health` error, auth guard bypass, or `/ws/sync` `404`/`502`/`503`/`504`).

If a release fails **before** switching Nginx (unhealthy container, readiness failure, DNS isolation breach, integration test failure, or `nginx -t` error), traffic is **never** switched at all.

## Rollback to Legacy Caddy (During Initial Cutover Only)
If you ever need to revert the initial `edkart-caddy` → `edkart-nginx` cutover:
```bash
docker compose -p edkart-shared -f docker-compose.shared.yml stop nginx
docker start edkart-caddy
```

## Critical Database Warning
> Application rollback switches containers and Nginx routing ONLY.
> It does **NOT** automatically undo applied Flyway database migrations or restore AWS RDS data.
> Always fix schema problems via a forward-compatible migration rather than destructive restores.
