#!/usr/bin/env bash
# One-time local Postgres setup (run as root on a machine with PostgreSQL 16 installed).
set -euo pipefail
pg_ctlcluster 16 main start 2>/dev/null || true
sudo_pg() { su postgres -c "$1"; }
sudo_pg "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='namdental'\" | grep -q 1 || psql -c \"CREATE ROLE namdental LOGIN PASSWORD 'namdental_dev'\""
for db in namdental namdental_test; do
  sudo_pg "psql -tc \"SELECT 1 FROM pg_database WHERE datname='$db'\" | grep -q 1 || psql -c 'CREATE DATABASE $db OWNER namdental'"
  sudo_pg "psql -d $db -c 'CREATE EXTENSION IF NOT EXISTS btree_gist' -c 'CREATE EXTENSION IF NOT EXISTS pgcrypto'"
done
sudo_pg "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='anon'\" | grep -q 1 || psql -c 'CREATE ROLE anon NOLOGIN'"
sudo_pg "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='authenticated'\" | grep -q 1 || psql -c 'CREATE ROLE authenticated NOLOGIN'"
sudo_pg "psql -c \"GRANT anon, authenticated TO namdental\""
echo "Local databases ready."
