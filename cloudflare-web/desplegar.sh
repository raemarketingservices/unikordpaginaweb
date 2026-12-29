#!/usr/bin/env bash
# Publica la web estática de UNIKO-RD en Cloudflare (Worker «uniko-web-static»).
# Uso (Git Bash, desde la raíz del repo):
#   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... VITE_SUPABASE_PUBLISHABLE_KEY=<anon> \
#   VITE_ADMIN_EMAIL=<correo admin> bash cloudflare-web/desplegar.sh
# Las rutas /rest /auth /storage /realtime /functions /api /graphql /pg de uniko-rd.com,
# www. y app. están excluidas del Worker y siguen yendo al homelab por el túnel.
# Los cambios en src/routes/api/* (WhatsApp, Uniko Helper) se despliegan además en el homelab.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${CLOUDFLARE_API_TOKEN:?falta}" "${CLOUDFLARE_ACCOUNT_ID:?falta}" "${VITE_SUPABASE_PUBLISHABLE_KEY:?falta}"

# Se conservan 30 días los JS/CSS de versiones anteriores: quien tenga la página abierta (o reciba
# el HTML viejo mientras Cloudflare cambia de versión) los sigue encontrando.
VIEJOS=.wrangler/assets-previos
mkdir -p "$VIEJOS"
[ -d .output/public/assets ] && cp -p .output/public/assets/* "$VIEJOS/"
find "$VIEJOS" -type f -mtime +30 -delete

rm -rf .output
# El prerender del shell de TanStack falla (y a veces se queda colgado): cuando arranca, el
# build ya está completo, así que le damos 30 s y lo cortamos. El shell lo pintamos abajo.
LOG=$(mktemp)
UNIKO_SPA=true NITRO_PRESET=node-server VITE_DATA_SOURCE=supabase \
  VITE_SUPABASE_URL=https://uniko-rd.com npm run build > "$LOG" 2>&1 &
B=$!
until grep -q "\[prerender\] Prerendering" "$LOG" || ! kill -0 $B 2>/dev/null; do sleep 5; done
for _ in $(seq 1 6); do kill -0 $B 2>/dev/null || break; sleep 5; done
if kill -0 $B 2>/dev/null; then
  W=$(cat /proc/$B/winpid 2>/dev/null || true)
  [ -n "$W" ] && taskkill //T //F //PID "$W" >/dev/null 2>&1 || kill $B
fi
grep -E "error TS|Build failed" "$LOG" && exit 1
test -f .output/server/index.mjs

# Caparazón SPA: el servidor con TSS_SHELL=true pinta solo la raíz.
TSS_SHELL=true PORT=5099 HOST=127.0.0.1 node .output/server/index.mjs & SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT
for _ in $(seq 1 30); do curl -sf -o .output/public/index.html http://127.0.0.1:5099/ && break; sleep 1; done
grep -q '<html' .output/public/index.html
cp -pn "$VIEJOS"/* .output/public/assets/ 2>/dev/null || true

(cd cloudflare-web && npx -y wrangler@4.45.0 deploy --config wrangler.jsonc)
