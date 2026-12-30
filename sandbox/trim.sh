#!/bin/sh
# Run by Buildroot before the image is packed. Keeps one copy of git (every built-in command is the
# same program under another name) and drops what the sandbox can't use: servers, mail, network
# helpers and the scripts that need Perl or Python.
set -eu
HERE=$(dirname "$0")
# The C compiler's other half: the C library's headers (headers.txt names them) and start files, which
# Buildroot takes out of a finished system, and empty libraries for old habits such as -lpthread.
TCC=$(ls -d "$BUILD_DIR"/tinycc-*)
mkdir -p "$1/usr/include" "$1/usr/lib/tcc/include"
while read -r name; do cp -r "$STAGING_DIR/usr/include/$name" "$1/usr/include/"; done < "$HERE/headers.txt"
cp "$STAGING_DIR/lib/crt1.o" "$STAGING_DIR/lib/crti.o" "$STAGING_DIR/lib/crtn.o" "$1/usr/lib/"
cp "$TCC/libtcc1.a" "$TCC/lib/runmain.o" "$TCC/lib/bt-exe.o" "$TCC/lib/bt-log.o" "$TCC/lib/bcheck.o" "$1/usr/lib/tcc/"
cp "$TCC"/include/*.h "$1/usr/lib/tcc/include/"
for name in m dl pthread rt; do cp "$STAGING_DIR/lib/lib$name.a" "$1/usr/lib/"; done
# Libraries that nothing here uses.
for name in libstdc++ libgomp libatomic libform libmenu libpanel; do rm -f "$1/usr/lib/$name."* "$1/lib/$name."*; done

# Of the network tools: ip, tc, ss, bridge, tcpdump, dnsmasq and iptables with a few of its rules.
for name in genl rtmon ifstat rtacct nstat lnstat ctstat rtstat routel devlink dcb rdma tipc vdpa; do rm -f "$1/sbin/$name" "$1/usr/sbin/$name"; done
rm -rf "$1/usr/lib/tc"
for f in "$1"/usr/lib/xtables/*.so; do
  case $(basename "$f") in
    libxt_standard.so|libxt_NAT.so|libxt_tcp.so|libxt_udp.so|libxt_conntrack.so|libxt_limit.so|libxt_multiport.so|libxt_state.so|libipt_REJECT.so|libipt_icmp.so|libxt_DNAT.so|libxt_SNAT.so|libxt_MASQUERADE.so|libxt_REDIRECT.so|libipt_DNAT.so|libipt_SNAT.so|libipt_MASQUERADE.so) ;;
    *) rm -f "$f" ;;
  esac
done
rm -f "$1"/etc/init.d/S35iptables "$1"/etc/init.d/S80dnsmasq

CORE=$1/usr/libexec/git-core
[ -d "$CORE" ] || exit 0
for f in "$CORE"/*; do
  name=$(basename "$f")
  case $name in
    git-sh-setup|git-sh-i18n|git-merge-one-file) ;;
    git) ln -sf ../../bin/git "$f" ;;
    git-upload-pack|git-receive-pack|git-upload-archive) rm -f "$f"; ln -s ../../bin/git "$f" ;;
    *) rm -rf "$f" ;;
  esac
done
for name in git-upload-pack git-receive-pack git-upload-archive; do rm -f "$1/usr/bin/$name"; ln -s git "$1/usr/bin/$name"; done
rm -rf "$1/usr/bin/scalar" "$1/usr/bin/git-shell" "$1/usr/bin/git-cvsserver" "$1/usr/bin/gitk" \
  "$1/usr/share/gitweb" "$1/usr/share/git-gui" "$1/usr/share/gitk" "$1/usr/share/perl5" \
  "$1/usr/share/git-core/templates/hooks" "$1/usr/share/bash-completion"
