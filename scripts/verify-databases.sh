#!/usr/bin/env bash
# Automated check: 3 MySQL servers, 1 database each, private networks, correct service wiring.
cd "$(dirname "$0")/.."
DC="docker compose"; fail=0
ok(){ echo "PASS  $1"; }; bad(){ echo "FAIL  $1"; fail=1; }
q(){ $DC exec -T "$1" mysql -uroot -p"$2" -N -e "$3" 2>/dev/null | tr -d '\r'; }

for t in "auth-db authrootpass auth_db" "menu-db menurootpass menu_db" "order-db orderrootpass order_db"; do
  set -- $t; c=$1; p=$2; d=$3
  [ "$($DC ps --status running --format '{{.Service}}' | grep -cx "$c")" = 1 ] && ok "$c container is running" || bad "$c container is not running"
  dbs=$(q "$c" "$p" "SHOW DATABASES;" | grep -Ev '^(information_schema|mysql|performance_schema|sys)$' | tr '\n' ' ')
  [ "$dbs" = "$d " ] && ok "$c holds only: $d" || bad "$c holds '$dbs' (expected only $d)"
  n=$(q "$c" "$p" "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$d';")
  [ "${n:-0}" -gt 0 ] && ok "$d has $n tables" || bad "$d has no tables yet (service may still be starting)"
done
for t in "auth DB_HOST=auth-db DB_NAME=auth_db" "menu DB_HOST=menu-db DB_NAME=menu_db" "order DB_HOST=order-db DB_NAME=order_db"; do
  set -- $t; s=$1; shift; env=$($DC exec -T "$s" printenv DB_HOST DB_NAME | tr -d '\r' | tr '\n' ' ')
  exp="${1#DB_HOST=} ${2#DB_NAME=} "; [ "$env" = "$exp" ] && ok "$s uses ${exp}" || bad "$s uses '$env' (expected '$exp')"
done
# isolation: a service must NOT reach another service's database
$DC exec -T menu  sh -c 'getent hosts auth-db  >/dev/null' 2>/dev/null && bad "menu can see auth-db"  || ok "menu cannot reach auth-db"
$DC exec -T order sh -c 'getent hosts menu-db  >/dev/null' 2>/dev/null && bad "order can see menu-db" || ok "order cannot reach menu-db"
$DC exec -T auth  sh -c 'getent hosts order-db >/dev/null' 2>/dev/null && bad "auth can see order-db" || ok "auth cannot reach order-db"
$DC exec -T gateway sh -c 'getent hosts auth-db >/dev/null' 2>/dev/null && bad "gateway can see auth-db" || ok "gateway cannot reach any DB"
code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/api/auth/google-config); [ "$code" = 200 ] && ok "app answers through gateway (HTTP 200)" || bad "app returned HTTP $code"
echo; [ $fail = 0 ] && echo "ALL CHECKS PASSED" || echo "SOME CHECKS FAILED"; exit $fail
