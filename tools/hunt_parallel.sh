#!/usr/bin/env bash
# Dev-only: run N sudoku_hunt.js workers in parallel. Usage: tools/hunt_parallel.sh <minutes> <out.jsonl> [workers=7]
cd "$(dirname "$0")/.."
for i in $(seq 1 "${3:-7}"); do node tools/sudoku_hunt.js "$1" "$2" > "$2.log$i" 2>&1 & done
wait
cat "$2".log* | grep -h '^done'
