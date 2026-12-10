#!/bin/bash
# Runs decode.py once per (model, dtype), twice over (two rounds), sequentially.
# Run from the repository root. Each decode.py is its own process.
rm -f scripts/p10-f4/decode_results.jsonl
for round in 1 2; do
  for m in HuggingFaceTB/SmolLM2-135M-Instruct HuggingFaceTB/SmolLM2-360M-Instruct openai-community/gpt2; do
    for d in float32 bfloat16; do
      echo "round $round $m $d"
      python3 scripts/p10-f4/decode.py "$m" "$d" 2>&1 | grep -v deprecated | cut -c1-200
    done
  done
done
