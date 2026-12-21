#!/bin/sh
set -e

# Volumes montados (Docker, Fly.io, Render) podem pertencer ao root.
# Ajusta o dono do diretório de dados e executa a aplicação como usuário "node".
if [ "$(id -u)" = "0" ]; then
  mkdir -p "${DATA_DIR:-/data}/uploads"
  chown -R node:node "${DATA_DIR:-/data}"
  if command -v setpriv >/dev/null 2>&1; then
    exec setpriv --reuid=node --regid=node --init-groups "$@"
  fi
  exec su -s /bin/sh node -c 'exec "$0" "$@"' "$@"
fi

exec "$@"
