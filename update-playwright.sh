#!/bin/sh
set -e

LATEST=$(npm show playwright version)
CURRENT=$(grep -oE 'PW_VERSION=[0-9]+\.[0-9]+\.[0-9]+' Dockerfile | cut -d= -f2)

if [ "$LATEST" = "$CURRENT" ]; then
  echo "Playwright $CURRENT is up to date, rebuilding..."
else
  echo "Updating Playwright $CURRENT → $LATEST"
  sed -i.bak "s/PW_VERSION=$CURRENT/PW_VERSION=$LATEST/" Dockerfile && rm Dockerfile.bak
fi

docker compose build
