#!/bin/sh
set -e

# Honcho Dashboard — nginx entrypoint
#
# Substitutes ${CORS_ORIGINS} in the nginx template before starting nginx.
# Whitelist-style: only CORS_ORIGINS is substituted, so nginx's own
# $variable references ($http_origin, $request_method, etc.) are preserved.
#
# CORS_ORIGINS — regex pattern of allowed origins (required, no default fallback)
#   Default env var: ^https?://localhost(:\d+)?$
#   Example (LAN + Dynu):
#     ^https?://localhost(:\d+)?$|^https?://192\.168\.\d+\.\d+(:\d+)?$|^https?://.+\.dynu\.net(:\d+)?$
#
# Usage:
#   CORS_ORIGINS="..." docker run ...

TEMPLATE="/etc/nginx/templates/default.conf.template"
OUTPUT="/etc/nginx/conf.d/default.conf"

if [ ! -f "$TEMPLATE" ]; then
    echo "ERROR: nginx template not found at $TEMPLATE"
    exit 1
fi

# Substitute only CORS_ORIGINS — protects nginx's own $var references
envsubst '${CORS_ORIGINS}' < "$TEMPLATE" > "$OUTPUT"

echo "nginx config generated: CORS_ORIGINS pattern applied"

# Start nginx in foreground
exec nginx -g 'daemon off;'
