#!/usr/bin/env bash
set -euo pipefail
out="$1"
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
sha='309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'
# Same-origin deployment avoids cross-origin WebAssembly/worker load failures.
curl --fail --location --retry 3 --max-time 90 'https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.20.1.tgz' -o "$tmp/ort.tgz"
tar -xzf "$tmp/ort.tgz" -C "$tmp"
for f in ort.wasm.min.js ort-wasm-simd-threaded.mjs ort-wasm-simd-threaded.wasm; do
  cp "$tmp/package/dist/$f" "$out/$f"
  test -s "$out/$f"
done
cp "$tmp/package/LICENSE" "$out/ONNX-Runtime-LICENSE.txt" 2>/dev/null || true
for url in 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx' 'https://huggingface.co/edgetools/u2netp/resolve/25dee37ab19c5b6ad64ba6578eba63f1ae07720c/u2netp.onnx'; do
  if curl --fail --location --retry 2 --max-time 90 "$url" -o "$tmp/model.onnx" && printf '%s  %s\n' "$sha" "$tmp/model.onnx" | sha256sum --check; then
    cp "$tmp/model.onnx" "$out/u2netp.onnx"
    break
  fi
done
test -s "$out/u2netp.onnx"
printf '%s  %s\n' "$sha" "$out/u2netp.onnx" | sha256sum --check
printf '%s\n' 'U2-Net-p: https://github.com/xuebinqin/U-2-Net (Apache-2.0)' 'Model mirror: https://github.com/danielgatis/rembg (MIT)' 'ONNX Runtime Web 1.20.1: https://github.com/microsoft/onnxruntime (MIT)' > "$out/NOTICE.txt"
