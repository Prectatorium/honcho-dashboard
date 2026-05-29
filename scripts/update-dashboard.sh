#!/bin/bash
set -e
cd ~/honcho-dashboard
pnpm build
tar cf - build/ | docker exec -i honcho-dashboard sh -c '
  rm -rf /usr/share/nginx/html/_app /usr/share/nginx/html/index.html
  cd / && tar xf -
  mv /build/* /usr/share/nginx/html/
  rm -rf /build
'
docker exec honcho-dashboard nginx -s reload
echo "Dashboard updated at http://localhost:3000"
