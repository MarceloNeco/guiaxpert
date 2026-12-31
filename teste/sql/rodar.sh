#!/usr/bin/env bash
# =====================================================================
# teste/sql/rodar.sh — tests of the GuiaXpert SQL on a THROWAWAY LOCAL Postgres. Never points at Supabase.
#
#   teste/sql/rodar.sh            builds a fresh database, applies the change twice and runs every test
#   teste/sql/rodar.sh --prova    the same, and then tests the tests: applies errado-de-proposito.sql and
#                                 demands that the tests reject it exactly where they should
#
# Needs: psql, createdb, dropdb, pg_dump (Postgres 15+) and node. Connection: PGHOST (a local socket folder or
# localhost), PGPORT, PGUSER. Other knobs: MIGRACAO (file under test), MANTER=1 (keeps the database).
# Exit 0 = every criterion passed. Exit 1 = some test failed. Exit 2 = could not prepare the database.
# =====================================================================
set -u
cd "$(dirname "$0")/../.." || exit 2

PADRAO="supabase/2026-12-30-privacidade-contrato.sql"
CRITERIOS="P1 P2 P3 P4 P5 P6 P7 P8 P9 P10 P11 P12 P13 P14"
# what errado-de-proposito.sql must fail and must pass (see the "wrong:" marks in that file)
ERRADO_REPROVA="P2 P3 P4 P5 P6 P7 P8 P10 P11 P12 P13 P14"
ERRADO_APROVA="P1 P9"

case "${PGHOST:-}" in
  /*|localhost|127.0.0.1|"") ;;
  *) echo "FALHOU: PGHOST=${PGHOST} não é um banco local. Este teste nunca roda em banco de verdade."; exit 2 ;;
esac

BASE="2026-10-30-acesso-por-app-e-codigos 2026-10-30-nuvem-guiaxpert 2026-10-31-familia-membros-convites
2026-10-31-ia-cota 2026-11-02-digital-no-servidor 2026-11-03-chave-da-viagem 2026-11-03-reservas-membros
2026-11-03-segredo-cofre 2026-11-11-convite-email-codigo 2026-11-11-convite-qualquer-login 2026-11-22-voos-estado
2026-11-28-intake-remetentes"

# uma_rodada <arquivo da mudança> <arquivo onde gravar os critérios reprovados>
uma_rodada() {
  local migracao="$1" saida_reprovados="$2"
  local banco="gx_teste_$$_$RANDOM" tmp; tmp="$(mktemp -d)"
  local P="psql -X -q -d $banco -v ON_ERROR_STOP=1"

  dropdb --if-exists "$banco" 2>/dev/null
  createdb "$banco" || { echo "FALHOU: não consegui criar o banco de teste local."; return 2; }
  {
    $P -f teste/sql/stub-plataforma.sql &&
    for f in $BASE; do $P -f "supabase/$f.sql" || exit 1; done &&
    $P -f teste/sql/igualar-ao-banco.sql &&
    $P -f teste/sql/antes.sql
  } >"$tmp/preparo.log" 2>&1 || { echo "FALHOU: preparação do banco de teste."; grep -E "ERROR|FATAL" "$tmp/preparo.log" | head -5; dropdb "$banco"; return 2; }

  $P -At -f teste/sql/retrato.sql >"$tmp/retrato-antes.txt" 2>&1

  # P12: the change applies, applies again, and the second time changes nothing
  local nota
  nota() { psql -X -q -d "$banco" -v c="$1" -v n="$2" -v p="$3" -v d="$4" >/dev/null <<'SQL'
select t.anota(:'c', :'n', :'p'::boolean, nullif(:'d', ''));
SQL
  }
  if [ ! -f "$migracao" ]; then
    nota P12 "o arquivo da mudança existe e aplica sem erro" false "não existe: $migracao"
  else
    # busy database: someone holds a table for 8 s. The change must give up in about 5 s and leave nothing behind,
    # instead of waiting with the accounts table locked (which would stop every app of the platform)
    psql -X -q -d "$banco" -c "begin; select count(*) from public.guiaxpert_membros; select pg_sleep(8); commit;" >/dev/null 2>&1 &
    sleep 0.5
    pg_dump -s -d "$banco" 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquemaLa.sql"
    local t0=$SECONDS
    $P -f "$migracao" >"$tmp/aplicaL.log" 2>&1; local rcL=$?
    local durou=$((SECONDS - t0))
    wait
    pg_dump -s -d "$banco" 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquemaLb.sql"
    if [ $rcL -ne 0 ] && [ $durou -le 7 ] && [ -s "$tmp/esquemaLa.sql" ] && cmp -s "$tmp/esquemaLa.sql" "$tmp/esquemaLb.sql"; then
      nota P12 "banco ocupado: a mudança desiste em cerca de 5 segundos e nada fica aplicado" true "desistiu em ${durou} s"
    else
      nota P12 "banco ocupado: a mudança desiste em cerca de 5 segundos e nada fica aplicado" false "aplicou=$([ $rcL -eq 0 ] && echo sim || echo não); esperou ${durou} s"
    fi
    # all or nothing: an old row hides the field one level down, so the change must stop and leave nothing behind
    psql -X -q -d "$banco" -c "insert into public.guiaxpert_dados (user_id, loja, id, dados, atualizado_em) values (t.c(), 'pessoas', t.id('campo-escondido'), '{\"nome\": \"X\", \"saude\": {\"restricoes\": [\"a\"]}}', now())" >/dev/null
    pg_dump -s -d "$banco" 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquema0a.sql"
    psql -X -q -At -d "$banco" -c "select t.impressao()" >"$tmp/dados0a.txt"
    $P -f "$migracao" >"$tmp/aplica0.log" 2>&1; local rc0=$?
    pg_dump -s -d "$banco" 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquema0b.sql"
    psql -X -q -At -d "$banco" -c "select t.impressao()" >"$tmp/dados0b.txt"
    if [ $rc0 -ne 0 ] && [ -s "$tmp/esquema0a.sql" ] && cmp -s "$tmp/esquema0a.sql" "$tmp/esquema0b.sql" && cmp -s "$tmp/dados0a.txt" "$tmp/dados0b.txt"; then
      nota P12 "linha antiga com o campo escondido: a mudança para e nada fica aplicado" true ""
    else
      nota P12 "linha antiga com o campo escondido: a mudança para e nada fica aplicado" false "aplicou=$([ $rc0 -eq 0 ] && echo sim || echo não); ficou resto no banco"
    fi
    psql -X -q -d "$banco" -c "delete from public.guiaxpert_dados where id = t.id('campo-escondido')" >/dev/null
    if $P -f "$migracao" >"$tmp/aplica1.log" 2>&1; then nota P12 "o arquivo da mudança existe e aplica sem erro" true ""
    else nota P12 "o arquivo da mudança existe e aplica sem erro" false "$(grep -E 'ERROR|FATAL' "$tmp/aplica1.log" | head -2 | tr '\n' ' ')"; fi
    pg_dump -s -d "$banco" 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquema1.sql"
    psql -X -q -At -d "$banco" -c "select t.impressao()" >"$tmp/dados1.txt"
    if $P -f "$migracao" >"$tmp/aplica2.log" 2>&1; then nota P12 "aplicar de novo não dá erro" true ""
    else nota P12 "aplicar de novo não dá erro" false "$(grep -E 'ERROR|FATAL' "$tmp/aplica2.log" | head -2 | tr '\n' ' ')"; fi
    pg_dump -s -d "$banco" 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquema2.sql"
    psql -X -q -At -d "$banco" -c "select t.impressao()" >"$tmp/dados2.txt"
    if [ -s "$tmp/esquema1.sql" ] && cmp -s "$tmp/esquema1.sql" "$tmp/esquema2.sql" && cmp -s "$tmp/dados1.txt" "$tmp/dados2.txt"; then
      nota P12 "aplicar de novo dá o mesmo resultado (estrutura e dados iguais)" true ""
    else nota P12 "aplicar de novo dá o mesmo resultado (estrutura e dados iguais)" false "a segunda aplicação mudou alguma coisa"; fi
    if node teste/sql-grants.js "$migracao" >"$tmp/grants.log" 2>&1; then nota P12 "o verificador de permissões aprova o arquivo" true ""
    else nota P12 "o verificador de permissões aprova o arquivo" false "$(grep -v '^$' "$tmp/grants.log" | tail -3 | tr '\n' ' ')"; fi
  fi

  # P13 (first half): who sees what is the same before and after
  $P -At -f teste/sql/retrato.sql >"$tmp/retrato-depois.txt" 2>&1
  if [ -s "$tmp/retrato-antes.txt" ] && cmp -s "$tmp/retrato-antes.txt" "$tmp/retrato-depois.txt"; then
    nota P13 "regras, permissões, travas e gatilhos que já existiam ficam iguais" true "$(wc -l <"$tmp/retrato-antes.txt" | tr -d ' ') linhas comparadas"
  else
    nota P13 "regras, permissões, travas e gatilhos que já existiam ficam iguais" false "$(diff "$tmp/retrato-antes.txt" "$tmp/retrato-depois.txt" | grep '^[<>]' | head -3 | cut -c1-160 | tr '\n' ' ')"
  fi

  psql -X -q -d "$banco" -f teste/sql/teste-privacidade.sql >"$tmp/teste.log" 2>&1

  # P3, race: a guest who edits saves the itinerary at the very moment the owner is being anonymized.
  # Session A anonymizes Karla and holds the transaction for 2 s; half a second in, session G (Leo) writes.
  psql -X -q -d "$banco" >"$tmp/corrida-a.log" 2>&1 <<'SQL' &
begin;
select public.guiaxpert_anonimizar(t.k());
select pg_sleep(2);
commit;
SQL
  sleep 0.6
  psql -X -q -d "$banco" >"$tmp/corrida-g.log" 2>&1 <<'SQL'
begin;
select set_config('request.jwt.claim.sub', t.l()::text, true);
set local role authenticated;
update public.guiaxpert_dados set dados = '{"dias": [{"titulo": "Dia Segredo regravado na corrida"}]}'::jsonb, apagado = false, atualizado_em = now()
 where loja = 'roteiros' and id = t.id('k-roteiro');
commit;
SQL
  wait
  psql -X -q -At -d "$banco" -c "select t.confere('P3', 'corrida: gravação de convidado feita durante a anonimização não traz o conteúdo de volta', \$\$ select count(*) = 2 and bool_and(dados = '{\"anonimizado\": true}'::jsonb and apagado) from public.guiaxpert_dados where viagem_id = t.id('k-viagem') \$\$)" >/dev/null

  psql -X -q -d "$banco" -f teste/sql/teste-volume.sql >"$tmp/volume.log" 2>&1

  # P12: the undo file runs, runs again, leaves the links refusing, and the change applies again afterwards
  local desfazer="supabase/undo/2026-12-30-privacidade-contrato-DESFAZER.sql"
  if [ -f "$desfazer" ] && $P -f "$desfazer" >"$tmp/desfaz1.log" 2>&1 && $P -f "$desfazer" >"$tmp/desfaz2.log" 2>&1; then
    psql -X -q -At -d "$banco" -c "select t.confere('P12', 'desfazer (duas vezes): sai a função, o registro e a trava; as ligações continuam recusando; a plataforma segue funcionando', \$\$ select to_regprocedure('public.guiaxpert_anonimizar(uuid)') is null and (select count(*) from public.sol_apps where codigo = 'guiaxpert' and funcao_anonimizar is null) = 1 and (select count(*) from pg_constraint where conname = 'guiaxpert_dados_sem_saude') = 0 and (select count(*) from pg_constraint where contype = 'f' and confrelid = 'auth.users'::regclass and confdeltype = 'c') = 0 and array_to_string(public.plataforma_anonimizar_teste(t.n()), ',') = 'aa-outro' \$\$)" >/dev/null
  else
    nota P12 "desfazer (duas vezes): sai a função, o registro e a trava; as ligações continuam recusando; a plataforma segue funcionando" false "o arquivo de desfazer falhou ou não existe"
  fi
  if [ -f "$migracao" ] && $P -f "$migracao" >"$tmp/reaplica.log" 2>&1; then
    psql -X -q -At -d "$banco" -c "select t.confere('P12', 'depois de desfazer, a mudança aplica de novo', \$\$ select to_regprocedure('public.guiaxpert_anonimizar(uuid)') is not null and (select count(*) from public.sol_apps where codigo = 'guiaxpert' and funcao_anonimizar = 'guiaxpert_anonimizar') = 1 \$\$)" >/dev/null
  else
    nota P12 "depois de desfazer, a mudança aplica de novo" false "não aplicou"
  fi

  # a criterion with no result at all is a failure (a test that did not run cannot pass)
  for c in $CRITERIOS; do
    psql -X -q -At -d "$banco" -c "select t.anota('$c', 'o critério tem pelo menos um teste que rodou', false, 'nenhum teste rodou') where not exists (select 1 from t.resultado where criterio = '$c')" >/dev/null
  done

  psql -X -q -At -d "$banco" -c "select case when passou then 'ok: ' else 'FALHOU: ' end || criterio || ' ' || nome || coalesce(' — ' || detalhe, '') from t.resultado order by substring(criterio from 2)::int, n"
  psql -X -q -At -d "$banco" -c "select coalesce(string_agg(distinct criterio, ' ' order by criterio), '') from t.resultado where not passou" >"$saida_reprovados"
  local ok falhou
  ok=$(psql -X -q -At -d "$banco" -c "select count(*) from t.resultado where passou")
  falhou=$(psql -X -q -At -d "$banco" -c "select count(*) from t.resultado where not passou")
  echo "RESUMO ($migracao): $ok ok, $falhou FALHOU"
  [ "${MANTER:-0}" = "1" ] && echo "banco mantido: $banco" || dropdb "$banco"
  rm -rf "$tmp"
  [ "$falhou" = "0" ] && [ "$ok" != "0" ]
}

REPROVADOS="$(mktemp)"
uma_rodada "${MIGRACAO:-$PADRAO}" "$REPROVADOS"; rc=$?
[ $rc -eq 2 ] && exit 2

if [ "${1:-}" = "--prova" ]; then
  echo
  echo "== prova do teste: a versão errada de propósito tem de ser reprovada =="
  uma_rodada teste/sql/errado-de-proposito.sql "$REPROVADOS" >/dev/null; [ $? -eq 2 ] && exit 2
  reprovados=" $(tr '\n' ' ' <"$REPROVADOS") "
  prova=0
  for c in $ERRADO_REPROVA; do case "$reprovados" in *" $c "*) echo "ok: prova — $c reprovou a versão errada" ;; *) echo "FALHOU: prova — $c deixou a versão errada passar"; prova=1 ;; esac; done
  for c in $ERRADO_APROVA;  do case "$reprovados" in *" $c "*) echo "FALHOU: prova — $c reprovou o que estava certo na versão errada"; prova=1 ;; *) echo "ok: prova — $c aprovou o que estava certo" ;; esac; done
  [ $prova -ne 0 ] && rc=1
fi
rm -f "$REPROVADOS"
exit $rc
