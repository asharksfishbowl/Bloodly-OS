#!/bin/bash
set -euo pipefail

target="${1:-}"
if [[ ! "$target" =~ ^/dev/(sd[a-z]|vd[a-z]|nvme[0-9]+n[0-9]+)$ ]]; then
  echo "refusing disk name: ${target:-empty}"
  exit 1
fi
if [ ! -b "$target" ]; then
  echo "not a disk: $target"
  exit 1
fi

live_source="$(findmnt -n -o SOURCE / || true)"
if [[ "$live_source" == "$target"* ]]; then
  echo "refusing to install onto the disk Bloody is running from"
  exit 1
fi

echo "writing Bloody OS to $target"
if [[ "$target" == *"nvme"* ]]; then
  part_prefix="${target}p"
else
  part_prefix="$target"
fi

wipefs -a "$target"
parted -s "$target" mklabel gpt
parted -s "$target" mkpart ESP fat32 1MiB 513MiB
parted -s "$target" set 1 esp on
parted -s "$target" mkpart BLOODY ext4 513MiB 100%
sleep 1

mkfs.vfat -F 32 "${part_prefix}1"
mkfs.ext4 -F "${part_prefix}2"

mount "${part_prefix}2" /mnt
mkdir -p /mnt/boot/efi
mount "${part_prefix}1" /mnt/boot/efi

rsync -aHAX --numeric-ids \
  --exclude /proc --exclude /sys --exclude /dev --exclude /run \
  --exclude /tmp --exclude /mnt --exclude /media --exclude /live \
  / /mnt/

root_uuid="$(blkid -s UUID -o value "${part_prefix}2")"
efi_uuid="$(blkid -s UUID -o value "${part_prefix}1")"
cat >/mnt/etc/fstab <<EOF
UUID=$root_uuid / ext4 errors=remount-ro 0 1
UUID=$efi_uuid /boot/efi vfat umask=0077 0 1
EOF

mount --bind /dev /mnt/dev
mount --bind /proc /mnt/proc
mount --bind /sys /mnt/sys
chroot /mnt grub-install --target=x86_64-efi --efi-directory=/boot/efi --bootloader-id=Bloody --removable
chroot /mnt grub-install --target=i386-pc "$target"
chroot /mnt update-grub

umount /mnt/boot/efi /mnt/dev /mnt/proc /mnt/sys /mnt
echo "Bloody is installed on $target"
