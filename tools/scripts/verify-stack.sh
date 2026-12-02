#!/usr/bin/env bash
#
# Verify every layer of a stacked branch series.
#
# A stack is only as good as its weakest layer: a red commit in the middle
# bisects badly and blocks every review above it. Testing the tip alone hides
# that, because the tip contains all the fixes.
#
# For each branch this checks the gates CI applies to a single PR:
#
#   * ruff check + format (backend)
#   * graphql codegen is up to date (the check that catches a stale
#     __generated__ file — it is easy to regenerate only some projects by hand)
#   * tsc for the expo lib and the app
#   * the backend test suite
#
# Usage:
#   tools/scripts/verify-stack.sh branch-a branch-b     # oldest (base) first
#
# The backend runs inside the dev container, which owns the venv. Override with
# BA_CONTAINER=... when your compose project is named differently.
#
# Leaves you on the branch you started on, and exits non-zero if any layer
# failed.

set -uo pipefail

CONTAINER="${BA_CONTAINER:-monorepo-better-angels-1}"
BACKEND_DIR=/workspace/apps/betterangels-backend
ORIGINAL_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
FAILED=0

# This checks out every branch in turn, so uncommitted work would be carried
# across branches or discarded. Refuse rather than risk it.
if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree is dirty — commit or stash before verifying a stack." >&2
  git status --short >&2
  exit 2
fi

# CI uses whatever `uv` resolves; locally the venv already exists.
PYTEST="/workspace/.venv/bin/pytest"
RUFF="/workspace/.venv/bin/ruff"
PYTHON="/workspace/.venv/bin/python"

# node/yarn are frequently off PATH in a plain shell (nvm).
if ! command -v node >/dev/null 2>&1; then
  for candidate in "$HOME"/.nvm/versions/node/*/bin; do
    [ -d "$candidate" ] && PATH="$candidate:$PATH"
  done
fi
PATH="$PWD/node_modules/.bin:$PATH"
export PATH

if [ "$#" -eq 0 ]; then
  echo "usage: $0 <branch> [branch...]   (oldest first)" >&2
  exit 2
fi

BRANCHES=("$@")

echo "Verifying ${#BRANCHES[@]} layer(s) against $(git rev-parse --short main)"
echo

for branch in "${BRANCHES[@]}"; do
  if ! git rev-parse --verify --quiet "$branch" >/dev/null; then
    echo "  ✗ $branch (no such branch)"
    FAILED=1
    continue
  fi

  git checkout --quiet "$branch" || {
    echo "  ✗ $branch (checkout failed — dirty tree?)"
    FAILED=1
    continue
  }

  problems=()

  if ! docker exec "$CONTAINER" bash -lc "cd $BACKEND_DIR && $RUFF check . >/dev/null 2>&1"; then
    problems+=("ruff")
  fi

  if ! docker exec "$CONTAINER" bash -lc "cd $BACKEND_DIR && $RUFF format --check . >/dev/null 2>&1"; then
    problems+=("format")
  fi

  if ! docker exec "$CONTAINER" bash -lc "cd $BACKEND_DIR && $PYTHON manage.py export_schema betterangels_backend.schema 2>/dev/null | diff -q - schema.graphql >/dev/null"; then
    problems+=("schema-drift")
  fi

  if ! npx nx run-many -t generate-graphql-types --exclude=ba-platform-permissions >/dev/null 2>&1; then
    problems+=("codegen-failed")
  elif [ -n "$(git status --porcelain)" ]; then
    problems+=("codegen-drift")
    # Restore only the generated files, never anything else that may have
    # appeared in the tree while this ran.
    git diff --name-only | grep -E '__generated__|schema\.graphql$' | while read -r f; do
      git checkout --quiet -- "$f" 2>/dev/null || true
    done
  fi

  if ! (cd libs/expo/betterangels && npx tsc --noEmit -p tsconfig.lib.json >/dev/null 2>&1); then
    problems+=("tsc-lib")
  fi

  if ! (cd apps/betterangels && npx tsc --noEmit -p tsconfig.app.json >/dev/null 2>&1); then
    problems+=("tsc-app")
  fi

  test_summary="$(docker exec "$CONTAINER" bash -lc "cd $BACKEND_DIR && $PYTEST accounts hmis -q 2>&1 | tail -1" | tr -d '\r')"
  if ! printf '%s' "$test_summary" | grep -qE '^[0-9]+ passed'; then
    problems+=("backend-tests")
  fi

  if [ "${#problems[@]}" -eq 0 ]; then
    printf '  ✓ %-40s %s\n' "$branch" "$test_summary"
  else
    printf '  ✗ %-40s %s | %s\n' "$branch" "${problems[*]}" "$test_summary"
    FAILED=1
  fi
done

git checkout --quiet "$ORIGINAL_BRANCH" 2>/dev/null || true

echo
if [ "$FAILED" -ne 0 ]; then
  echo "At least one layer is not green." >&2
  exit 1
fi

echo "All layers green."
