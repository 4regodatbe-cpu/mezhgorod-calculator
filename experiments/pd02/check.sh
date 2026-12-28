set -eu
D=experiments/pd02
(cd "$D/pd01" && sha256sum --quiet -c SHA256SUMS)
node "$D/build.mjs"
node "$D/verify-data.mjs"
node "$D/replay.mjs"
node --import ./scripts/register-ts-paths.mjs "$D/holdout.mjs"
node "$D/summary.mjs"
node --test "$D/test.mjs"
bash "$D/regression.sh"
