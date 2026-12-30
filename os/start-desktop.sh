#!/bin/bash
set -euo pipefail

STATE=/run/bloody
sudo mkdir -p "$STATE"
sudo chmod 755 "$STATE"

if [ -f "$STATE/desktop.pid" ] && sudo kill -0 "$(sudo cat "$STATE/desktop.pid")" 2>/dev/null; then
  exit 0
fi

export BLOODY_LIVE=1
cd /opt/bloody/desktop
sudo bash -lc 'PORT=4317 HOSTNAME=127.0.0.1 node server.js >/var/log/bloody-desktop.log 2>&1 & echo $! >/run/bloody/desktop.pid'

ready=0
for _ in $(seq 1 40); do
  if node -e "fetch('http://127.0.0.1:4317/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
    ready=1
    break
  fi
  sleep 0.25
done
if [ "$ready" -ne 1 ]; then
  echo "desktop server did not start"
  exit 1
fi

if [ -e /tmp/.X11-unix/X0 ]; then
  exit 0
fi

sudo tee /tmp/bloody-xinitrc >/dev/null <<'EOF'
#!/bin/sh
firefox-esr --kiosk "http://127.0.0.1:4317/"
EOF
sudo chmod +x /tmp/bloody-xinitrc

# Graphical session on vt7. The Blood console stays on the serial line and tty1.
sudo openvt -c 7 -s -- startx /tmp/bloody-xinitrc -- :0 vt7 >/var/log/bloody-x.log 2>&1 &
for _ in $(seq 1 20); do
  if [ -e /tmp/.X11-unix/X0 ]; then
    exit 0
  fi
  sleep 0.25
done
echo "display did not open"
exit 1
