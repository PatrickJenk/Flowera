#!/bin/sh
# Einmalige Initialisierung eines leeren PostgreSQL-Containers (docker-entrypoint-initdb.d).
# Entspricht bootstrapDatabase() in scripts/lib.mjs: drei Rollen ohne Superuser-Rechte,
# Datenbank im Besitz von flowera_owner, Schema nur mit USAGE für die Laufzeitrollen.
set -eu
: "${FLOWERA_DB:=flowera}"
: "${DB_OWNER_PASSWORD:?DB_OWNER_PASSWORD fehlt}"
: "${DB_APP_PASSWORD:?DB_APP_PASSWORD fehlt}"
: "${DB_PLATFORM_PASSWORD:?DB_PLATFORM_PASSWORD fehlt}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  -v owner_pw="$DB_OWNER_PASSWORD" -v app_pw="$DB_APP_PASSWORD" -v platform_pw="$DB_PLATFORM_PASSWORD" -v db="$FLOWERA_DB" <<'SQL'
CREATE ROLE flowera_owner LOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS PASSWORD :'owner_pw';
CREATE ROLE flowera_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD :'app_pw';
CREATE ROLE flowera_platform LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD :'platform_pw';
CREATE DATABASE :"db" OWNER flowera_owner ENCODING 'UTF8' TEMPLATE template0;
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO flowera_app, flowera_platform;
SQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$FLOWERA_DB" <<'SQL'
ALTER SCHEMA public OWNER TO flowera_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO flowera_app, flowera_platform;
SQL
