set -eu
f=experiments/toll-estimates/checks/2026-10-30-integration/f4-cases.json
tmp=$(mktemp -d)
cp "$f" "$tmp/before"
trap 'cp "$tmp/before" "$f"; rm -f "$tmp/before" "$tmp/suite1" "$tmp/suite2"; rmdir "$tmp"' EXIT
node --test experiments/toll-od-matrix/*.test.mjs experiments/nationwide-tolls/engine/*.test.mjs experiments/tariff-proof-selection/*test.mjs experiments/road-ref-boundaries/*.test.mjs >"$tmp/suite1"
node --import ./scripts/register-ts-paths.mjs --test $(ls scripts/*test*|grep -E 'road-|m4-|a289|toll-') experiments/toll-estimates/*.test.ts lib/v3-calculation/*toll*test.ts >"$tmp/suite2"
for log in "$tmp/suite1" "$tmp/suite2"; do tail -8 "$log"; done
grep -q 'pass 261' "$tmp/suite1"
grep -q 'pass 172' "$tmp/suite2"
