# The Linux sandbox

The command-line lessons run on a small Linux computer inside the app: the [v86](https://github.com/copy/v86) PC emulator (BSD-2-Clause) running a kernel with a tiny built-in system. Nothing in it can reach the learner's real files, and Reset restores it exactly. This folder holds everything needed to rebuild that system.

## What is in it

`public/sandbox/linux.bin` is one file: a Linux 6.19.14 kernel (i686) with an initramfs holding BusyBox 1.37, bash 5.2 (with readline), nano, git 2.53, ncurses, the Tiny C Compiler with the C library's headers, strace, util-linux's `unshare`, networking tools (iproute2, iptables, tcpdump, dnsmasq) and the musl C library, built by [Buildroot](https://buildroot.org) 2026.02.3 with the Bootlin musl toolchain. `public/sandbox/seabios.bin` and `vgabios.bin` are the PC firmware, taken unchanged from v86's repository (`bios/`).

At boot, the learner is logged in as `learner` on the first serial port, which the app shows in its terminal. A root-only checker, `overlay/sbin/checkd`, listens on the second serial port: the app sends `<id> <base64 script>`, and it answers `@@ <id> <exit code> <base64 output>`. C programs from cards run through it too, as the user `runner`, in a control group with little memory and few processes (`etc/inittab`). Task checks run through it, with `$SHELL_CWD` set to the folder the learner's shell is in (see `src/sandbox/machine.ts`).

The practice internet of Course 17 is made by `lab` (`overlay/usr/libexec/lab`), a shell script that gives each pretend computer a network namespace of its own and joins them with virtual cables. `on NAME COMMAND` (`package/on/`, a small C program that runs as root, because only root may enter a namespace) starts a command on one of them. Both work only inside this pretend Linux and never touch a real network.

## Files

`build.sh` downloads Buildroot and builds the image. `configs/sandbox_defconfig` is the Buildroot configuration, `linux.fragment` the kernel options it starts from (`linux.config` is generated from it by `build.sh --kernel-config`), `busybox.fragment` the extra BusyBox commands, `users.table` the accounts of the learner and of the runner, `package/tinycc/` the recipe for the C compiler, `package/on/` the program `on` and its recipe, `headers.txt` the C library's headers that go with it, `trim.sh` a step after the build that puts those headers in, takes out the parts of git that need Perl or a network and keeps one copy of the rest, and `overlay/` the files laid on top (start-up, login, the checker, the shell profile and the welcome note). `legal/` is described below.

## Rebuilding

On a Linux machine with the usual build tools (gcc, make, cpio, rsync, flex, bison, bc, perl, python3, file, wget or curl):

```bash
sandbox/build.sh
```

The first build takes about half an hour on four cores and writes `public/sandbox/linux.bin`. After changing `linux.fragment`, run `sandbox/build.sh --kernel-config`. After any new image, bump `IMAGE_VERSION` in `src/sandbox/useMachine.ts` so browsers throw away their saved copy of the old machine, then run `npm run check`: `tests/sandbox.test.ts` boots the new image and runs every task.

Two settings are not obvious. `CONFIG_COMPAT_32BIT_TIME` must stay on: musl still makes the 32-bit time system calls for some functions, and without them bash's line editor gets an error on its first keypress and logs out. `CONFIG_NET` and `CONFIG_UNIX` must stay on too, or `login` fails while setting up the learner's groups.

## Licences and source code

The image contains free software under these licences (from Buildroot's `make legal-info`; `legal/manifest.csv` has the full list):

| Package | Version | Licence |
|---|---|---|
| Linux | 6.19.14 | GPL-2.0 (with the syscall note) |
| BusyBox | 1.37.0 | GPL-2.0 |
| bash | 5.2.37 | GPL-3.0-or-later |
| readline | 8.3 | GPL-3.0-or-later |
| nano | 8.7 | GPL-3.0-or-later |
| ncurses | 6.6-20251231 | MIT-style |
| git | 2.53.0 | GPL-2.0 and LGPL-2.1-or-later |
| Tiny C Compiler | git 99bb05f (2026-12-26) | LGPL-2.1-or-later |
| strace | 6.19 | LGPL-2.1-or-later |
| util-linux (`unshare`) | 2.41.4 | GPL-2.0-or-later |
| iproute2 (`ip`, `bridge`, `tc`, `ss`) | 6.17.0 | GPL-2.0-or-later |
| iptables | 1.8.11 | GPL-2.0 |
| tcpdump and libpcap | 4.99.5 and 1.10.6 | BSD-3-Clause |
| dnsmasq | 2.92rel2 | GPL-2.0 or GPL-3.0 |
| `on` and `lab` | | part of this repository |
| zlib | 1.3.2 | Zlib |
| musl and the GCC runtime libraries (from the Bootlin toolchain 2025.08-1) | | MIT; GPL-3.0 with the GCC Runtime Library Exception |
| SeaBIOS and the VGA BIOS (from v86) | | LGPL-3.0 |

`legal/licenses/` holds each package's licence text. The complete corresponding source code is: the original source archives named in `legal/manifest.csv`, which `legal/sources.sha256` identifies exactly by SHA-256; the patches Buildroot applied, in `legal/patches/` (applied in the order of each `series` file); and the build configuration in this folder (including `linux.config` and `legal/busybox.config`). Running `make legal-info` in Buildroot's output folder after a build collects all of it in one place. SeaBIOS's source is at <https://www.seabios.org>, and v86's repository documents how its BIOS files are built.

Whoever receives the app may ask the repository owner for a copy of that source; it will be provided for at least three years from when this image was last published.
