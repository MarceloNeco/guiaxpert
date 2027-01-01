#!/usr/bin/env bash
# teste/funcoes/rodar.sh — tests of the server functions, with a fake database and fake outside services.
# Needs Deno (https://deno.com). DENO=/path/to/deno picks another binary. Exit 0 = everything passed.
set -u
cd "$(dirname "$0")/../.." || exit 2
DENO="${DENO:-deno}"
command -v "$DENO" >/dev/null 2>&1 || { echo "FALHOU: não achei o Deno (defina DENO=/caminho/do/deno)."; exit 2; }
rc=0
for t in "google-lugares.ts" "lugares.ts" "lugares.ts sem-chaves" "lugares.ts so-foursquare" "voo-status.ts" "ia.ts"; do
  # shellcheck disable=SC2086
  "$DENO" run -A --quiet teste/funcoes/$t 2>&1 || rc=1
done
[ $rc -eq 0 ] && echo "FUNÇÕES: tudo passou" || echo "FUNÇÕES: houve falha"
exit $rc
