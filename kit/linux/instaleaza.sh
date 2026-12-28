#!/usr/bin/env bash
# Instalează Craftelis ca serviciu care pornește odată cu serverul. Nu are nevoie de internet.
# Usage: sudo ./instaleaza.sh [--fresh]     --fresh sets earlier data aside and starts from zero
#        sudo ./instaleaza.sh --uninstall   the data is kept
#        sudo ./instaleaza.sh --uninstall --delete-everything   the database, settings and local backups are deleted for good
set -euo pipefail
# Până la 1.1 produsul s-a numit „Vertex”; o instalare veche își păstrează serviciul și dosarele.
N=craftelis; if [ ! -d /var/lib/craftelis ] && [ -d /var/lib/vertex ]; then N=vertex; fi
TINTA=/opt/$N; DATE=/var/lib/$N; SERVICIU=/etc/systemd/system/$N.service
[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
[ "$(uname -m)" = x86_64 ] || { echo "This kit is for x86_64 servers."; exit 1; }
AICI="$(cd "$(dirname "$0")" && pwd)"
if [ "${1:-}" = --uninstall ] || [ "${1:-}" = --dezinstaleaza ]; then
  if [ "${2:-}" = --delete-everything ]; then
    echo "All orders, clients, users, settings and local backups will be permanently deleted. Order folders, the second backup location and cloud files are kept."
    if [ -t 0 ]; then read -r -p "Type DELETE to continue: " R; [ "$R" = DELETE ] || { echo "Nothing was changed."; exit 1; }; fi
    for n in craftelis vertex; do
      systemctl disable --now "$n" 2>/dev/null || true
      if systemctl is-active --quiet "$n"; then echo "The application could not be stopped, so nothing was deleted."; exit 1; fi
    done
    COD=0; "$AICI/node" "$AICI/curatenie.mjs" sterge-tot || COD=$?
    for n in craftelis vertex; do rm -f "/etc/systemd/system/$n.service"; rm -rf "/opt/$n"; userdel "$n" 2>/dev/null || true; done
    systemctl daemon-reload; echo "Craftelis was uninstalled."; exit "$COD"
  elif [ -n "${2:-}" ]; then echo "Unknown option: $2"; exit 1; fi
  systemctl disable --now "$N" 2>/dev/null || true; rm -f "$SERVICIU"; systemctl daemon-reload; rm -rf "$TINTA"
  echo "Craftelis was uninstalled. The data was kept in $DATE."; exit 0
fi
command -v systemctl >/dev/null || { echo "systemd is missing. To try it without installing: ./porneste.sh"; exit 1; }
versiune() { "$AICI/node" -p 'JSON.parse(fs.readFileSync(process.argv[1])).versiune' "$1"; }
if [ "${1:-}" = --fresh ]; then
  for n in craftelis vertex; do systemctl disable --now "$n" 2>/dev/null || true; done; "$AICI/node" "$AICI/curatenie.mjs" pune-deoparte
  N=craftelis; TINTA=/opt/$N; DATE=/var/lib/$N; SERVICIU=/etc/systemd/system/$N.service
elif [ -f "$TINTA/versiuni/curent.json" ] && [ "$(versiune "$TINTA/versiuni/curent.json")" != "$(versiune "$AICI/versiuni/curent.json")" ]; then
  echo "Version $(versiune "$TINTA/versiuni/curent.json") is already installed. Update it from inside the application: Administrare, Instalare și copii. To start over, use --fresh."; exit 1
fi
id "$N" >/dev/null 2>&1 || useradd --system --home-dir "$DATE" --shell /usr/sbin/nologin "$N"
systemctl stop "$N" 2>/dev/null || true
install -d -o root -g root -m 755 "$TINTA"; install -d -o "$N" -g "$N" -m 700 "$DATE"
rm -rf "$TINTA/versiuni"; cp -r "$AICI/node" "$AICI/porneste.mjs" "$AICI/curatenie.mjs" "$AICI/instaleaza.sh" "$AICI/GHID-INSTALARE.md" "$AICI/LICENTA-NODE.txt" "$AICI/versiuni" "$TINTA/"
echo "$DATE" > "$TINTA/dosar-date.txt"; chown -R root:root "$TINTA"; chown -R "$N:$N" "$TINTA/versiuni"
# The map of Romania is a separate file, next to this archive or inside the unpacked folder.
HARTA=$(ls -1 "$AICI"/*.harta "$AICI"/../*.harta 2>/dev/null | sort | tail -1 || true)
if [ -n "$HARTA" ]; then install -o "$N" -g "$N" -m 600 "$HARTA" "$DATE/noua.harta"; fi
if [ ! -f "$DATE/config.json" ]; then
  liber() { "$TINTA/node" -e 'const s=require("net").createServer();s.on("error",()=>process.exit(1));s.listen(+process.argv[1],()=>process.exit(0))' "$1"; }
  PORT=8080; until liber "$PORT" && liber "$((PORT + 363))"; do PORT=$((PORT + 1)); [ "$PORT" -lt 8180 ] || { echo "No free port between 8080 and 8180."; exit 1; }; done
  echo "{\"port\":$PORT,\"portSigur\":$((PORT + 363))}" > "$DATE/config.json"; chown "$N:$N" "$DATE/config.json"; chmod 600 "$DATE/config.json"
fi
cat > "$SERVICIU" <<U
[Unit]
Description=Craftelis
After=network.target
[Service]
User=$N
WorkingDirectory=$TINTA
ExecStart=$TINTA/node $TINTA/porneste.mjs
Restart=on-failure
RestartSec=10
TimeoutStopSec=45
AmbientCapabilities=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
PrivateTmp=true
StandardOutput=null
[Install]
WantedBy=multi-user.target
U
systemctl daemon-reload; systemctl enable "$N" >/dev/null 2>&1; systemctl start "$N"
citeste() { "$TINTA/node" -p "JSON.parse(fs.readFileSync('$DATE/config.json')).$1"; }
PORT=$(citeste port); echo -n "Starting the application"
for _ in $(seq 1 120); do
  if "$TINTA/node" -e "fetch('http://127.0.0.1:$PORT/__kit/viu').then(r=>r.json()).then(j=>process.exit(j.pregatit?0:1)).catch(()=>process.exit(1))"; then
    echo; echo "Craftelis is running. Continue the setup in a browser:"
    for a in $(hostname -I 2>/dev/null); do case "$a" in *:*) ;; *) echo "  http://$a:$PORT" ;; esac; done
    echo "Installation code: $(citeste codInstalare)"; exit 0
  fi; echo -n .; sleep 1
done
echo; echo "The application did not start. See $DATE/jurnale/craftelis.log"; exit 1
