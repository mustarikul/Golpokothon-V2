#!/data/data/com.termux/files/usr/bin/bash
# One-time: rename the GitHub repo and this folder from gollokothon to golpokothon.
# Run from inside the project folder:  bash tools/rename.sh
set -euo pipefail
cd "$(dirname "$0")/.."
NEW="golpokothon"
HERE="$(basename "$PWD")"

echo "==> Renaming the GitHub repo to $NEW (old links keep redirecting)"
gh repo rename "$NEW" --yes || echo "(already renamed?)"
git remote set-url origin "https://github.com/$(gh api user -q .login)/$NEW.git"

if [ "$HERE" != "$NEW" ]; then
  cd ..
  [ -e "$NEW" ] || mv "$HERE" "$NEW"
fi
echo
echo "Done. From now on use:  cd ~/$NEW"
