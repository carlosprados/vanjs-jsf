#!/bin/bash
# Manual fallback: releases normally publish from CI when a vX.Y.Z tag is pushed (release.yml).
if [ -z "$1" ]; then
  echo "Usage: ./publish.sh <otp>"
  exit 1
fi
if ! npm whoami &>/dev/null; then
  echo "Not logged in to npm. Run 'npm login' first."
  exit 1
fi
rm -rf dist
npm run build
npm publish --access public --otp="$1"
