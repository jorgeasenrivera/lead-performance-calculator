#!/usr/bin/env bash
# Local disposable cluster only. Run unprivileged with PostgreSQL 17 on PATH.
set -euo pipefail
cd "$(dirname "$0")"
test "$(id -u)" != 0
export USER="$(id -un)"
[[ "$USER" =~ ^[a-z_][a-z0-9_-]*$ ]]
root="$(mktemp -d /tmp/phone-lab.XXXXXXXX)"
mkdir -m 700 "$root/socket"
initdb -D "$root/data" --auth-local=peer --auth-host=reject --no-locale -E UTF8 > "$root/init.log"
test "$(cat "$root/data/PG_VERSION")" = 17
for role in phone_issue phone_accept phone_read authenticated anon lab_legacy; do
  echo "lab $USER $role" >> "$root/data/pg_ident.conf"
  echo "local all $role peer map=lab" >> "$root/hba"
done
cat "$root/data/pg_hba.conf" >> "$root/hba"
mv "$root/hba" "$root/data/pg_hba.conf"
od -An -tu8 -N8 "$root/data/global/pg_control" > "$root/socket/scratch-id"
pg_ctl -D "$root/data" -l "$root/db.log" -o "-c listen_addresses='' -k $root/socket -p 54663 -c unix_socket_permissions=0700" start
trap 'pg_ctl -D "$root/data" -m fast stop && echo "Stopped isolated cluster $root"' EXIT
node --test attempt.test.mjs
node run.local.mjs "$root/socket"
