#!/bin/sh
# Run by Buildroot before the image is packed. Keeps one copy of git (every built-in command is the
# same program under another name) and drops what the sandbox can't use: servers, mail, network
# helpers and the scripts that need Perl or Python.
set -eu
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
