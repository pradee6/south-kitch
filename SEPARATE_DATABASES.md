# High-level setup: 1 service = 1 database = 1 MySQL server

| Service | MySQL server | Database | Volume | Private network |
|---|---|---|---|---|
| auth  | auth-db  | auth_db  | auth_dbdata  | auth_net  |
| menu  | menu-db  | menu_db  | menu_dbdata  | menu_net  |
| order | order-db | order_db | order_dbdata | order_net |

Each MySQL server is only reachable by its own service. The gateway, frontend and other services cannot connect to it.
Changed: docker-compose.yml. Added: scripts/ and this file. No service code or frontend file was modified.

## A. Fresh start
    docker compose down
    docker compose up -d --build
    docker compose ps                      # auth-db, menu-db, order-db = healthy


## C. Automated test (after A or B, wait ~30 seconds)
    bash scripts/verify-databases.sh       # must end with: ALL CHECKS PASSED

## D. Manual functional test
1. http://localhost:8080 -> Login -> Customer Login -> Continue with Google (or register with email).
2. Admin portal http://localhost:8080/admin.html  (admin@southkitch.local / Admin@12345).
3. Restaurant portal: register, then approve it in admin. Add a dish.
4. Customer: add the dish to the cart, place a COD order, open My orders.
5. Restaurant: accept the order. Admin: check Orders and Dispatch.
6. Isolation: `docker compose stop menu-db` -> login still works, menu pages fail. `docker compose start menu-db`.
7. Persistence: `docker compose down && docker compose up -d` -> users and orders are still there.

## E. Backup
    bash scripts/backup-dbs.sh             # writes backups/<time>/auth_db.sql, menu_db.sql, order_db.sql

## Rollback
    docker compose down
    put back the original docker-compose.yml
    docker compose up -d                   # uses the old volume dbdata, never deleted

## Production note
Move each MySQL server to a managed service (for example AWS RDS) later. Only DB_HOST, DB_USER and DB_PASSWORD change per service.
