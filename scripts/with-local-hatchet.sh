#!/bin/sh
set -eu

tenant=707d0855-80ab-4e1f-a156-f1c4546cbf52

# Stream the token directly to the sample. Never put it in argv or the environment.
if [ "${1:-}" = "--lite" ]; then
  shift
  docker compose -f compose.lite.yml up -d --wait
  docker compose -f compose.lite.yml exec -T hatchet /hatchet-admin token create \
    --config /config --tenant-id "$tenant" --name nestjs-local --expiresIn 24h | "$@"
else
  docker compose -f compose.yml up -d --wait
  docker compose -f compose.yml run --rm --no-deps -T setup-config \
    /hatchet/hatchet-admin token create --config /hatchet/config \
    --tenant-id "$tenant" --name nestjs-local --expiresIn 24h | "$@"
fi
