#!/usr/bin/env bash
# Downloads the on-device model (Qwen3-VL 2B Instruct, 4-bit) into ./models.
# Run on your Mac before building the iPhone app. About 1.9 GB.
#
#   ./scripts/get-models.sh
#
# Needs the Hugging Face CLI: pip install -U "huggingface_hub[cli]"
# The model's own page lists its files: https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF
# The app accepts any language-model .gguf plus one mmproj .gguf in ./models, so if a file
# name differs from src/ai/config.ts the app still finds it.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p models
REPO="Qwen/Qwen3-VL-2B-Instruct-GGUF"
hf download "$REPO" --include "*Q4_K_M.gguf" "mmproj*F16.gguf" --local-dir models
ls -lh models/*.gguf
