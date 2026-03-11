#!/bin/bash
# ─────────────────────────────────────────────────────────
# Build & push Docker images to GitLab Container Registry
# Builds on macOS for linux/amd64 using Docker Buildx
#
# Usage:
#   ./build.sh                  # build & push all
#   ./build.sh backend          # build & push one service
#   ./build.sh frontend admin   # build & push selected
#
# Prerequisites:
#   docker login registry.gitlab.com
# ─────────────────────────────────────────────────────────

set -euo pipefail

REGISTRY="registry.gitlab.com/wizico/crypto-ticketing"
PLATFORM="linux/amd64"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"
TAG="${TAG:-latest}"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
NC='\033[0m'

log()  { echo -e "${CYAN}▸ $1${NC}"; }
ok()   { echo -e "${GREEN}✓ $1${NC}"; }
fail() { echo -e "${RED}✗ $1${NC}"; exit 1; }

# ── Ensure buildx builder exists ────────────────────────
ensure_builder() {
  if ! docker buildx inspect multiarch > /dev/null 2>&1; then
    log "Creating buildx builder 'multiarch'..."
    docker buildx create --name multiarch --use
    docker buildx inspect --bootstrap
  else
    docker buildx use multiarch
  fi
}

# ── Build & push a single service ───────────────────────
build_service() {
  local service="$1"
  local context="${ROOT_DIR}/${service}"
  local image="${REGISTRY}/${service}:${TAG}"

  if [ ! -f "${context}/Dockerfile" ]; then
    fail "No Dockerfile found at ${context}/Dockerfile"
  fi

  log "Building ${image} (platform: ${PLATFORM})..."

  # Build args for Next.js (baked at build time)
  local BUILD_ARGS=""
  if [ "$service" = "frontend" ]; then
    BUILD_ARGS="--build-arg NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL:-https://events.wizico.tech/api/v1}"
    BUILD_ARGS="$BUILD_ARGS --build-arg NEXT_PUBLIC_SOLANA_NETWORK=${NEXT_PUBLIC_SOLANA_NETWORK:-devnet}"
    BUILD_ARGS="$BUILD_ARGS --build-arg NEXT_PUBLIC_SOLANA_RPC_URL=${NEXT_PUBLIC_SOLANA_RPC_URL:-https://api.devnet.solana.com}"
  elif [ "$service" = "admin" ]; then
    BUILD_ARGS="--build-arg NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL_ADMIN:-https://events.wizico.tech/api/v1}"
  fi

  docker buildx build \
    --platform "${PLATFORM}" \
    --tag "${image}" \
    ${BUILD_ARGS} \
    --push \
    "${context}"

  ok "Pushed ${image}"
}

# ── Main ────────────────────────────────────────────────
SERVICES=("${@:-backend frontend admin}")

# If no args, default to all three
if [ $# -eq 0 ]; then
  SERVICES=(backend frontend admin)
fi

echo ""
log "Registry: ${REGISTRY}"
log "Tag:      ${TAG}"
log "Platform: ${PLATFORM}"
log "Services: ${SERVICES[*]}"
echo ""

# Check docker login
if ! docker pull "${REGISTRY}/backend:latest" > /dev/null 2>&1; then
  log "Hint: run 'docker login registry.gitlab.com' if not authenticated"
fi

ensure_builder

for svc in "${SERVICES[@]}"; do
  build_service "$svc"
done

echo ""
ok "All done! Images pushed to ${REGISTRY}"
echo ""
echo "  Deploy on server:"
echo "    cd devops && docker compose pull && docker compose up -d"
echo ""
