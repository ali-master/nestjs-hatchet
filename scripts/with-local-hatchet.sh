#!/bin/sh
set -eu

docker compose -f compose.yml up -d --wait

# Stream the token directly to the sample. Never put it in argv or the environment.
docker compose -f compose.yml exec -T hatchet /hatchet-admin token create \
  --config /config --tenant-id 707d0855-80ab-4e1f-a156-f1c4546cbf52 \
  --name nestjs-local --expiresIn 24h | "$@"
