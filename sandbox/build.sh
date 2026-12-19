#!/usr/bin/env bash
# Builds the sandbox's Linux (kernel with BusyBox, bash and nano built in) with Buildroot, and
# copies it to public/sandbox/linux.bin. Takes about half an hour on 4 cores; nothing in
# `npm run check` runs it. `--kernel-config` first regenerates linux.config from linux.fragment.
# Afterwards `make legal-info` in the work folder collects every source and licence, which is
# what the GPL asks us to offer alongside the binary (see sandbox/README.md).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
BR_VERSION=2026.02.3
WORK=${WORK:-$HERE/.work}
BR=$WORK/buildroot-$BR_VERSION
OUT=$WORK/out
mkdir -p "$WORK"
if [ ! -d "$BR" ]; then
  curl -fsSL "https://buildroot.org/downloads/buildroot-$BR_VERSION.tar.xz" | tar xJ -C "$WORK"
fi
make -C "$BR" O="$OUT" BR2_EXTERNAL="$HERE" sandbox_defconfig
if [ "${1:-}" = "--kernel-config" ]; then
  make -C "$OUT" linux-extract
  KSRC=$(ls -d "$OUT"/build/linux-[0-9]*)
  make -C "$KSRC" ARCH=i386 KCONFIG_ALLCONFIG="$HERE/linux.fragment" allnoconfig
  make -C "$KSRC" ARCH=i386 savedefconfig
  cp "$KSRC/defconfig" "$HERE/linux.config"
  rm -f "$KSRC/.config"
  echo "linux.config regenerated"
fi
make -C "$OUT"
mkdir -p "$HERE/../public/sandbox"
cp "$OUT/images/bzImage" "$HERE/../public/sandbox/linux.bin"
ls -l "$HERE/../public/sandbox/linux.bin"
