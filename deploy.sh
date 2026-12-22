#!/usr/bin/env bash
# Deploy the site to the client's hosting (ukraine.com.ua / adm.tools, account "topcargo").
#
# The same SSH account hosts several other sites of the client, so this script only
# ever writes to REMOTE_DIR, and only uploads index.html and assets/ from the last commit.
#
# Usage:
#   ./deploy.sh        # dry run: list what would be uploaded and deleted
#   ./deploy.sh --go   # upload for real
set -euo pipefail

HOST="topcargo@topcargo.ftp.tools"
KEY="$HOME/.ssh/lab_ib_hosting"
REMOTE_DIR="/home/topcargo/lab-ib.com.ua/www/"
SITE_FILES=(index.html send.php assets)

cd "$(dirname "$0")"

mode="dry-run"
if [[ "${1:-}" == "--go" ]]; then
  mode="go"
elif [[ -n "${1:-}" ]]; then
  echo "Unknown argument: $1 (use --go to deploy for real)" >&2
  exit 2
fi

if [[ -n "$(git status --porcelain -- "${SITE_FILES[@]}")" ]]; then
  echo "Warning: uncommitted changes in site files are NOT deployed (only HEAD is):" >&2
  git status --short -- "${SITE_FILES[@]}" >&2
fi

# The profile PDFs are printed from the page, so they go stale when it changes.
# Lines that only bump a "?v=" cache version do not count.
pdf_commit="$(git log -1 --format=%H -- assets/pdf)"
if [[ -n "$(git diff -I '<(script|link) .*[?]v=' "$pdf_commit" HEAD -- index.html assets/css assets/img assets/fonts)" ]]; then
  echo "Warning: the site changed after the profile PDFs were built. Run: node tools/build-pdf.mjs" >&2
fi

ssh_cmd="ssh -i $KEY -o IdentitiesOnly=yes -o BatchMode=yes -o LogLevel=ERROR"

# Refuse to run if the target directory is not there (wrong path or wrong account).
$ssh_cmd "$HOST" "test -d '$REMOTE_DIR'" || {
  echo "Remote directory $REMOTE_DIR not found on $HOST" >&2
  exit 1
}

# Stage exactly the committed public files, nothing else from the repo.
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
git archive HEAD "${SITE_FILES[@]}" | tar -x -C "$stage"
# Same permissions the hosting uses for its own uploads; rsync -p carries them over.
# (Set here rather than with --chmod, which macOS openrsync accepts but ignores.)
find "$stage" -type d -exec chmod 750 {} +
find "$stage" -type f -exec chmod 640 {} +

rsync_args=(
  -rltp -c -i
  --delete
  --max-delete=60     # the old site had ~20 entries; stop if far more would go
  -e "$ssh_cmd"
)
[[ "$mode" == "dry-run" ]] && rsync_args+=(-n)

echo "== $mode: $(git log -1 --format='%h %s') -> $HOST:$REMOTE_DIR"
rsync "${rsync_args[@]}" "$stage/" "$HOST:$REMOTE_DIR"

if [[ "$mode" == "dry-run" ]]; then
  echo "== Dry run only. Run ./deploy.sh --go to upload."
else
  echo "== Deployed. Check https://www.lab-ib.com.ua/"
fi
