# Bloody OS

Bloody is an installable operating system. The machine boots a Linux kernel, then hands the system to **Blood**. Boot, the console, the graphical session, and the installer are Blood programs. **PinHead** is the helper on the liquid desktop.

The TypeScript in this repository is the Blood runtime and the desktop surface. The operating system the machine runs is the Blood in `blood/os/`.

## Install

1. Build or obtain `bloody-os.iso`.
2. Write it to a USB stick, or attach it as the CD/DVD of a virtual machine.
3. Boot from that media.
4. Bloody starts the liquid desktop and a Blood console.
5. At the `blood>` prompt, type `install`.
6. Choose a disk such as `/dev/sda`, then type `INSTALL`.

The live user is `blood` with password `bloody`. That account can use sudo.

The installer erases the chosen disk.

## Blood on the machine

```blood
drip "BLOODY OS"
when live() {
  session()
}
```

| Program | Role |
| --- | --- |
| `blood/os/ignite.blood` | First rite after the kernel |
| `blood/os/session.blood` | Starts the desktop, then the shell |
| `blood/os/shell.blood` | Interactive Blood console |
| `blood/os/install.blood` | Install dialogue |

Console commands: `help`, `pinhead`, `install`, `desktop`, `halt`. Anything else is run as Blood. PinHead is the helper for this machine and for the AI conversation on it.

## Build the ISO

On a Debian or Ubuntu machine with sudo:

```bash
sudo apt-get install -y debootstrap squashfs-tools xorriso grub-pc-bin grub-efi-amd64-bin mtools
./os/build-iso.sh
```

The image is written to `os/out/bloody-os.iso`.

## Desktop preview

The same desktop can be previewed in a browser while working on the Blood programs:

```bash
npm install
npm run dev
```

```bash
npm test
npm run build
```
