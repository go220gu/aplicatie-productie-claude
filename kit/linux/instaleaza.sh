#!/usr/bin/env bash
# Instalează Craftelis ca serviciu care pornește odată cu serverul. Nu are nevoie de internet.
# Folosire: sudo ./instaleaza.sh            Dezinstalare (datele rămân): sudo ./instaleaza.sh --dezinstaleaza
set -euo pipefail
# Până la 1.1 produsul s-a numit „Vertex”; o instalare veche își păstrează serviciul și dosarele.
N=craftelis; if [ ! -d /var/lib/craftelis ] && [ -d /var/lib/vertex ]; then N=vertex; fi
TINTA=/opt/$N; DATE=/var/lib/$N; SERVICIU=/etc/systemd/system/$N.service
[ "$(id -u)" = 0 ] || { echo "Rulează cu sudo."; exit 1; }
[ "$(uname -m)" = x86_64 ] || { echo "Kitul este pentru servere x86_64."; exit 1; }
AICI="$(cd "$(dirname "$0")" && pwd)"
if [ "${1:-}" = --dezinstaleaza ]; then
  systemctl disable --now "$N" 2>/dev/null || true; rm -f "$SERVICIU"; systemctl daemon-reload; rm -rf "$TINTA"
  echo "Craftelis a fost dezinstalat. Datele au rămas în $DATE."; exit 0
fi
command -v systemctl >/dev/null || { echo "Lipsește systemd. Pentru o probă fără instalare: ./porneste.sh"; exit 1; }
versiune() { "$AICI/node" -p 'JSON.parse(fs.readFileSync(process.argv[1])).versiune' "$1"; }
if [ -f "$TINTA/versiuni/curent.json" ] && [ "$(versiune "$TINTA/versiuni/curent.json")" != "$(versiune "$AICI/versiuni/curent.json")" ]; then
  echo "Este instalată versiunea $(versiune "$TINTA/versiuni/curent.json"). Actualizează din aplicație: Administrare, Instalare și copii."; exit 1
fi
id "$N" >/dev/null 2>&1 || useradd --system --home-dir "$DATE" --shell /usr/sbin/nologin "$N"
systemctl stop "$N" 2>/dev/null || true
install -d -o root -g root -m 755 "$TINTA"; install -d -o "$N" -g "$N" -m 700 "$DATE"
rm -rf "$TINTA/versiuni"; cp -r "$AICI/node" "$AICI/porneste.mjs" "$AICI/instaleaza.sh" "$AICI/GHID-INSTALARE.md" "$AICI/LICENTA-NODE.txt" "$AICI/versiuni" "$TINTA/"
echo "$DATE" > "$TINTA/dosar-date.txt"; chown -R root:root "$TINTA"; chown -R "$N:$N" "$TINTA/versiuni"
if [ ! -f "$DATE/config.json" ]; then
  liber() { "$TINTA/node" -e 'const s=require("net").createServer();s.on("error",()=>process.exit(1));s.listen(+process.argv[1],()=>process.exit(0))' "$1"; }
  PORT=8080; until liber "$PORT" && liber "$((PORT + 363))"; do PORT=$((PORT + 1)); [ "$PORT" -lt 8180 ] || { echo "Nu există un port liber între 8080 și 8180."; exit 1; }; done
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
PORT=$(citeste port); echo -n "Pornesc aplicația"
for _ in $(seq 1 120); do
  if "$TINTA/node" -e "fetch('http://127.0.0.1:$PORT/__kit/viu').then(r=>r.json()).then(j=>process.exit(j.pregatit?0:1)).catch(()=>process.exit(1))"; then
    echo; echo "Craftelis este pornit. Continuă configurarea dintr-un browser:"
    for a in $(hostname -I 2>/dev/null); do case "$a" in *:*) ;; *) echo "  http://$a:$PORT" ;; esac; done
    echo "Cod de instalare: $(citeste codInstalare)"; exit 0
  fi; echo -n .; sleep 1
done
echo; echo "Aplicația nu a pornit. Vezi $DATE/jurnale/craftelis.log"; exit 1
