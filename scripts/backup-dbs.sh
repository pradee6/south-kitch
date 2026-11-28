#!/usr/bin/env bash
# Backs up each database from its own MySQL server into ./backups/<timestamp>/
set -euo pipefail
cd "$(dirname "$0")/.."
TS=$(date +%Y%m%d-%H%M%S); OUT="backups/$TS"; mkdir -p "$OUT"
dump() { docker compose exec -T "$1" mysqldump -uroot -p"$2" --single-transaction --routines --triggers "$3" 2>/dev/null > "$OUT/$3.sql"; echo "saved $OUT/$3.sql ($(wc -c < "$OUT/$3.sql") bytes)"; }
dump auth-db  authrootpass  auth_db
dump menu-db  menurootpass  menu_db
dump order-db orderrootpass order_db
