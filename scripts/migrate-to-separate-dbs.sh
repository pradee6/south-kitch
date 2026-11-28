#!/usr/bin/env bash
# Copies existing data from the old single MySQL (volume "dbdata") into the three new MySQL servers.
# Run ONCE from the project root (next to docker-compose.yml). Safe to re-run: it replaces the target data.
set -euo pipefail
cd "$(dirname "$0")/.."
DC="docker compose"

echo "1/4 Starting old database and the three new databases..."
$DC --profile legacy up -d mysql auth-db menu-db order-db
wait_for() { until $DC exec -T "$1" mysqladmin ping -h localhost -p"$2" --silent >/dev/null 2>&1; do sleep 2; done; }
wait_for mysql rootpass; wait_for auth-db authrootpass; wait_for menu-db menurootpass; wait_for order-db orderrootpass

echo "2/4 Stopping app services so nothing writes during the copy..."
$DC stop auth menu order gateway frontend >/dev/null 2>&1 || true

echo "3/4 Copying data..."
copy() { # db  target-container  target-root-password
  echo "   $1 -> $2"
  $DC exec -T mysql mysqldump -uroot -prootpass --single-transaction --routines --triggers --add-drop-table "$1" 2>/dev/null \
    | $DC exec -T "$2" mysql -uroot -p"$3" "$1" 2>/dev/null
}
copy auth_db  auth-db  authrootpass
copy menu_db  menu-db  menurootpass
copy order_db order-db orderrootpass

echo "4/4 Starting everything on the new databases..."
$DC up -d
echo "Done. Old data is still in the 'dbdata' volume (nothing deleted)."
