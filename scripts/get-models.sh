#!/usr/bin/env bash
# Downloads the on-device model (Qwen3-VL 2B Instruct, 4-bit) into ./models.
# Run on your Mac before building the iPhone app. About 1.8 GB.
#
#   ./scripts/get-models.sh
#
# Needs the Hugging Face CLI (`hf`): pipx install "huggingface_hub[cli]"
# The model's own page lists its files: https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF
# Note the file names say "Qwen3VL", not "Qwen3-VL". The names are given exactly (not as
# --include patterns): hf 2.7 reads a second --include pattern as a file name and fails.
# The app accepts any language-model .gguf plus one mmproj .gguf in ./models, so if a file
# name differs from src/ai/config.ts the app still finds it.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p models
REPO="Qwen/Qwen3-VL-2B-Instruct-GGUF"
hf download "$REPO" \
  Qwen3VL-2B-Instruct-Q4_K_M.gguf \
  mmproj-Qwen3VL-2B-Instruct-F16.gguf \
  --local-dir models
ls -lh models/*.gguf
