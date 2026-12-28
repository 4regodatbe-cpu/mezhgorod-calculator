set -eu
D=experiments/pd03
python "$D/build.py"
node "$D/original.mjs"
node --import ./scripts/register-ts-paths.mjs "$D/run.mjs" --hold
node --import ./scripts/register-ts-paths.mjs "$D/run.mjs"
python "$D/validate.py"
node --test "$D/test.mjs"
