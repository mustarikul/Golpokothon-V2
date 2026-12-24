#!/data/data/com.termux/files/usr/bin/bash
# One-time setup, run from the project folder in Termux:  bash tools/setup.sh [repo-name]
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="${1:-golpokothon}"
# The signing key keeps its original file names and alias (the same key must sign every release).
KS="$HOME/.gollokothon-release.jks"
PASSFILE="$HOME/.gollokothon-release.pass"
ALIAS="gollokothon"
[ -f "$HOME/.golpokothon-release.jks" ] && { KS="$HOME/.golpokothon-release.jks"; PASSFILE="$HOME/.golpokothon-release.pass"; ALIAS="golpokothon"; }

echo "==> Installing tools"
pkg update -y
pkg install -y git gh openjdk-17 openssl

echo "==> GitHub login"
if ! gh auth status >/dev/null 2>&1; then
  gh auth login --hostname github.com --git-protocol https --web
fi
gh auth setup-git

if [ -z "$(git config --global user.name || true)" ]; then
  read -rp "Git user.name: " n; git config --global user.name "$n"
fi
if [ -z "$(git config --global user.email || true)" ]; then
  read -rp "Git user.email: " m; git config --global user.email "$m"
fi

echo "==> Signing key (same key must sign every release, or updates won't install)"
if [ ! -f "$KS" ]; then
  PASS="$(openssl rand -hex 16)"
  keytool -genkeypair -v -keystore "$KS" -storetype PKCS12 -alias "$ALIAS" \
    -keyalg RSA -keysize 2048 -validity 36500 \
    -storepass "$PASS" -keypass "$PASS" -dname "CN=Golpokothon"
  echo "$PASS" > "$PASSFILE"; chmod 600 "$PASSFILE" "$KS"
  echo "Created $KS  -- BACK THIS FILE AND $PASSFILE UP somewhere safe."
fi
PASS="$(cat "$PASSFILE")"

echo "==> Git repo"
[ -d .git ] || git init -b main
git add -A
git commit -m "Initial commit" || true

# GPLv3 note: NewPipeExtractor is GPL-3.0, so the app must be GPL-3.0 and its source public.
if ! gh repo view "$REPO" >/dev/null 2>&1; then
  gh repo create "$REPO" --public --source . --remote origin --push
else
  git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$(gh api user -q .login)/$REPO.git"
  git push -u origin main
fi

echo "==> Uploading signing secrets to the repo"
base64 -w0 "$KS" | gh secret set KEYSTORE_B64
printf '%s' "$PASS"  | gh secret set KEYSTORE_PASSWORD
printf '%s' "$PASS"  | gh secret set KEY_PASSWORD
printf '%s' "$ALIAS" | gh secret set KEY_ALIAS

echo
echo "Done. Cut your first release with:  bash tools/release.sh"
