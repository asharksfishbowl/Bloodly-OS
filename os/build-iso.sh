#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$ROOT/os/work"
ROOTFS="$WORK/rootfs"
ISO="$WORK/iso"
OUT="$ROOT/os/out"
NODE_VERSION="v24.24.0"
SUITE="bookworm"
MIRROR="http://deb.debian.org/debian"

mkdir -p "$WORK" "$OUT"

echo "building desktop and Blood runtime"
(
  cd "$ROOT"
  npx next build --webpack
  npx --yes esbuild os/cli.ts --bundle --platform=node --format=cjs --outfile=os/work/blood.cjs
)

if [ ! -x "$ROOTFS/bin/bash" ]; then
  sudo debootstrap --variant=minbase "$SUITE" "$ROOTFS" "$MIRROR"
fi

sudo mount --bind /dev "$ROOTFS/dev"
sudo mount --bind /proc "$ROOTFS/proc"
sudo mount --bind /sys "$ROOTFS/sys"
cleanup() {
  sudo umount -l "$ROOTFS/dev" "$ROOTFS/proc" "$ROOTFS/sys" || true
}
trap cleanup EXIT

sudo cp /etc/resolv.conf "$ROOTFS/etc/resolv.conf"
echo "bloody" | sudo tee "$ROOTFS/etc/hostname" >/dev/null
printf '127.0.0.1 localhost\n127.0.1.1 bloody\n' | sudo tee "$ROOTFS/etc/hosts" >/dev/null

sudo chroot "$ROOTFS" bash -lc "
  set -euo pipefail
  export DEBIAN_FRONTEND=noninteractive
  apt-get update
  apt-get install -y --no-install-recommends \
    linux-image-amd64 live-boot systemd-sysv dbus \
    ca-certificates curl rsync sudo parted dosfstools e2fsprogs \
    grub-common grub-pc-bin grub-efi-amd64-bin grub2-common \
    xserver-xorg xinit firefox-esr \
    kmod iproute2 iputils-ping less nano \
    console-setup keyboard-configuration
"

if [ ! -x "$ROOTFS/usr/local/bin/node" ]; then
  curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/node-${NODE_VERSION}-linux-x64.tar.xz" -o "$WORK/node.tar.xz"
  sudo tar -xJf "$WORK/node.tar.xz" -C "$WORK"
  sudo cp -a "$WORK/node-${NODE_VERSION}-linux-x64/." "$ROOTFS/usr/local/"
fi

sudo rm -rf "$ROOTFS/opt/bloody/desktop"
sudo mkdir -p "$ROOTFS/opt/bloody/desktop" "$ROOTFS/blood" "$ROOTFS/usr/local/lib/bloody"
sudo cp -a "$ROOT/.next/standalone/." "$ROOTFS/opt/bloody/desktop/"
sudo mkdir -p "$ROOTFS/opt/bloody/desktop/.next"
sudo cp -a "$ROOT/.next/static" "$ROOTFS/opt/bloody/desktop/.next/static"
sudo cp -a "$ROOT/public" "$ROOTFS/opt/bloody/desktop/public"
sudo cp -a "$ROOT/blood/." "$ROOTFS/blood/"
sudo cp "$ROOT/os/work/blood.cjs" "$ROOTFS/usr/local/lib/bloody/blood.cjs"
sudo cp "$ROOT/os/start-desktop.sh" "$ROOTFS/usr/local/lib/bloody/start-desktop.sh"
sudo cp "$ROOT/os/install-to-disk.sh" "$ROOTFS/usr/local/lib/bloody/install-to-disk.sh"
sudo chmod +x "$ROOTFS/usr/local/lib/bloody/"*.sh

sudo tee "$ROOTFS/usr/local/bin/blood" >/dev/null <<'EOF'
#!/bin/sh
export BLOODY_LIVE=1
export BLOODY_ROOT=/blood
exec /usr/local/bin/node /usr/local/lib/bloody/blood.cjs "$@"
EOF
sudo chmod +x "$ROOTFS/usr/local/bin/blood"

sudo chroot "$ROOTFS" bash -lc "
  set -euo pipefail
  id blood >/dev/null 2>&1 || useradd -m -s /bin/bash blood
  usermod -aG sudo,video,input,audio blood
  echo 'blood ALL=(ALL) NOPASSWD:ALL' >/etc/sudoers.d/blood
  chmod 440 /etc/sudoers.d/blood
  printf 'bloody\nbloody\n' | passwd blood
"

sudo tee "$ROOTFS/etc/systemd/system/bloody-console.service" >/dev/null <<'EOF'
[Unit]
Description=Bloody Blood console
After=systemd-user-sessions.service
Conflicts=getty@tty1.service

[Service]
Type=idle
ExecStart=/bin/login -f blood
StandardInput=tty
StandardOutput=tty
TTYPath=/dev/tty1
TTYReset=yes
TTYVHangup=yes
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo tee "$ROOTFS/home/blood/.bash_profile" >/dev/null <<'EOF'
if [ -z "${BLOODY_SESSION:-}" ]; then
  export BLOODY_SESSION=1
  export BLOODY_LIVE=1
  exec blood /blood/os/ignite.blood
fi
EOF
sudo chroot "$ROOTFS" chown blood:blood /home/blood/.bash_profile

sudo mkdir -p "$ROOTFS/etc/systemd/system/multi-user.target.wants"
sudo ln -sf /etc/systemd/system/bloody-console.service "$ROOTFS/etc/systemd/system/multi-user.target.wants/bloody-console.service"

sudo tee "$ROOTFS/etc/systemd/system/bloody-serial.service" >/dev/null <<'EOF'
[Unit]
Description=Bloody Blood console on serial
After=systemd-user-sessions.service

[Service]
Type=idle
ExecStart=/usr/local/bin/blood /blood/os/ignite.blood
StandardInput=tty
StandardOutput=tty
TTYPath=/dev/ttyS0
TTYReset=yes
TTYVHangup=yes
Restart=always

[Install]
WantedBy=multi-user.target
EOF
sudo ln -sf /etc/systemd/system/bloody-serial.service "$ROOTFS/etc/systemd/system/multi-user.target.wants/bloody-serial.service"
sudo ln -sf /dev/null "$ROOTFS/etc/systemd/system/getty@tty1.service"
sudo ln -sf /dev/null "$ROOTFS/etc/systemd/system/serial-getty@ttyS0.service"
sudo rm -f "$ROOTFS/etc/systemd/system/getty.target.wants/getty@tty1.service"
sudo ln -sf /lib/systemd/system/systemd-networkd.service "$ROOTFS/etc/systemd/system/multi-user.target.wants/systemd-networkd.service" || true

sudo chroot "$ROOTFS" bash -lc "update-initramfs -u -k all"

cleanup
trap - EXIT

rm -rf "$ISO"
mkdir -p "$ISO/live" "$ISO/boot/grub"
kernel="$(basename "$(ls "$ROOTFS"/boot/vmlinuz-* | head -n 1)")"
initrd="$(basename "$(ls "$ROOTFS"/boot/initrd.img-* | head -n 1)")"
sudo cp "$ROOTFS/boot/$kernel" "$ISO/live/vmlinuz"
sudo cp "$ROOTFS/boot/$initrd" "$ISO/live/initrd"

sudo rm -f "$WORK/filesystem.squashfs"
sudo mksquashfs "$ROOTFS" "$WORK/filesystem.squashfs" -comp xz -noappend
sudo cp "$WORK/filesystem.squashfs" "$ISO/live/filesystem.squashfs"

cat >"$ISO/boot/grub/grub.cfg" <<'EOF'
set timeout=3
set default=0
menuentry "Bloody OS" {
  linux /live/vmlinuz boot=live components quiet console=tty0 console=ttyS0,115200
  initrd /live/initrd
}
menuentry "Bloody OS (Blood console)" {
  linux /live/vmlinuz boot=live components console=ttyS0,115200 console=tty0
  initrd /live/initrd
}
EOF

grub-mkrescue -o "$OUT/bloody-os.iso" "$ISO"
ls -lh "$OUT/bloody-os.iso"
