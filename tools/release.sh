#!/data/data/com.termux/files/usr/bin/bash
# Commit everything, bump the version, tag, push. GitHub Actions builds the APK and attaches it to the release.
# Usage: bash tools/release.sh [patch|minor|major] ["commit message"]
set -euo pipefail
cd "$(dirname "$0")/.."

bump="${1:-patch}"
msg="${2:-}"

IFS=. read -r MA MI PA < VERSION
case "$bump" in
  major) MA=$((MA+1)); MI=0; PA=0 ;;
  minor) MI=$((MI+1)); PA=0 ;;
  patch) PA=$((PA+1)) ;;
  *) echo "Usage: $0 [patch|minor|major] [message]"; exit 1 ;;
esac
NEW="$MA.$MI.$PA"
echo "$NEW" > VERSION

git add -A
git commit -m "${msg:-Release v$NEW}"
git tag -a "v$NEW" -m "${msg:-Release v$NEW}"
git push origin HEAD "v$NEW"

echo
echo "Pushed v$NEW. Watching the build (Ctrl+C is safe, it keeps running on GitHub)..."
sleep 5
gh run watch "$(gh run list --workflow release.yml --limit 1 --json databaseId -q '.[0].databaseId')" --exit-status || true
echo
echo "Release page: $(gh release view "v$NEW" --json url -q .url 2>/dev/null || echo 'not published yet - check the Actions tab')"
