#!/bin/sh
set -eu

docker compose -f compose.yml up -d --wait

# Keep the token in this process and its children, never in the caller's shell.
HATCHET_CLIENT_TOKEN="$(docker compose -f compose.yml exec -T hatchet /hatchet-admin token create \
  --config /config --tenant-id 707d0855-80ab-4e1f-a156-f1c4546cbf52 \
  --name nestjs-local --expiresIn 24h)"
: "${HATCHET_CLIENT_TOKEN:?Hatchet did not return a local token}"
export HATCHET_CLIENT_TOKEN
export HATCHET_TEST_CLOUD=0
export HATCHET_CLIENT_HOST_PORT=127.0.0.1:7077
export HATCHET_CLIENT_API_URL=http://127.0.0.1:8888
export HATCHET_CLIENT_TLS_STRATEGY=none

exec "$@"
