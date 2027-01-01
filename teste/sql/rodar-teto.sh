#!/usr/bin/env bash
# =====================================================================
# teste/sql/rodar-teto.sh — tests of the spending-ceiling change on a THROWAWAY LOCAL Postgres. Never Supabase.
# Spec: docs/specs/2026-12-31-teto-de-gasto-servicos-pagos.md (criteria T1 to T15).
#
#   teste/sql/rodar-teto.sh            fresh database, applies the change twice and runs every test
#   teste/sql/rodar-teto.sh --prova    the same, then applies teto-errado-de-proposito.sql and demands that the
#                                      tests reject it exactly where they should
#
# Needs psql, createdb, dropdb, pg_dump and awk. Connection: PGHOST (local socket folder or localhost), PGPORT,
# PGUSER. MIGRACAO = file under test; MANTER=1 keeps the database.
# Exit 0 = every criterion passed. 1 = some test failed. 2 = could not prepare the database.
# =====================================================================
set -u
cd "$(dirname "$0")/../.." || exit 2

PADRAO="supabase/2026-12-31-teto-de-gasto.sql"
CRITERIOS="T1 T2 T3 T4 T5 T6 T7 T8 T9 T10 T11 T12 T13 T14 T15"
ERRADO_REPROVA="T2 T3 T4 T5 T6 T7 T8 T9 T10 T11 T12 T13 T14"
ERRADO_APROVA="T1 T15"

case "${PGHOST:-}" in
  /*|localhost|127.0.0.1|"") ;;
  *) echo "FALHOU: PGHOST=${PGHOST} não é um banco local. Este teste nunca roda em banco de verdade."; exit 2 ;;
esac

BASE="2026-10-30-acesso-por-app-e-codigos 2026-10-30-nuvem-guiaxpert 2026-10-31-familia-membros-convites
2026-10-31-ia-cota 2026-11-02-digital-no-servidor 2026-11-03-chave-da-viagem 2026-11-03-reservas-membros
2026-11-03-segredo-cofre 2026-11-11-convite-email-codigo 2026-11-11-convite-qualquer-login 2026-11-22-voos-estado
2026-11-28-intake-remetentes"

uma_rodada() {
  local migracao="$1" saida_reprovados="$2"
  local banco="gx_teto_$$_$RANDOM" tmp; tmp="$(mktemp -d)"
  local P="psql -X -q -d $banco -v ON_ERROR_STOP=1"
  local esquema="pg_dump -s -d $banco"

  dropdb --if-exists "$banco" 2>/dev/null
  createdb "$banco" || { echo "FALHOU: não consegui criar o banco de teste local."; return 2; }
  # the rule "who may spend the keys" lives in a file that needs the secrets vault, which this bench does not have:
  # only that one function is taken from it, as it is written there
  awk '/^create or replace function public.pode_usar_chaves_servico/,/^grant execute on function public.pode_usar_chaves_servico/' \
    supabase/2026-11-01-chaves-do-servico.sql >"$tmp/pode-usar.sql"
  {
    $P -f teste/sql/stub-plataforma.sql &&
    for f in $BASE; do $P -f "supabase/$f.sql" || exit 1; done &&
    $P -f teste/sql/igualar-ao-banco.sql &&
    $P -f teste/sql/antes.sql &&
    $P -f supabase/2026-12-30-privacidade-contrato.sql &&
    [ -s "$tmp/pode-usar.sql" ] && $P -f "$tmp/pode-usar.sql"
  } >"$tmp/preparo.log" 2>&1 || { echo "FALHOU: preparação do banco de teste."; grep -E "ERROR|FATAL" "$tmp/preparo.log" | head -5; dropdb "$banco"; return 2; }

  nota() { psql -X -q -d "$banco" -v c="$1" -v n="$2" -v p="$3" -v d="$4" >/dev/null <<'SQL'
select t.anota(:'c', :'n', :'p'::boolean, nullif(:'d', ''));
SQL
  }
  confere() { psql -X -q -At -d "$banco" -v c="$1" -v n="$2" -v s="$3" >/dev/null <<'SQL'
select t.confere(:'c', :'n', :'s');
SQL
  }
  local aplicou=1
  if [ ! -f "$migracao" ]; then
    nota T13 "o arquivo da mudança existe e aplica sem erro" false "não existe: $migracao"; aplicou=0
  else
    # busy database: someone is in the middle of a change to the accounts table for 8 s. The file must give up in
    # about 5 s and leave nothing behind, instead of queueing in front of every login of the platform
    psql -X -q -d "$banco" -c "begin; lock table auth.users in share row exclusive mode; select pg_sleep(8); commit;" >/dev/null 2>&1 &
    sleep 0.5
    $esquema 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquemaLa.sql"
    local t0=$SECONDS; $P -f "$migracao" >"$tmp/aplicaL.log" 2>&1; local rcL=$?; local durou=$((SECONDS - t0))
    wait
    $esquema 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquemaLb.sql"
    if [ $rcL -ne 0 ] && [ $durou -le 7 ] && [ -s "$tmp/esquemaLa.sql" ] && cmp -s "$tmp/esquemaLa.sql" "$tmp/esquemaLb.sql"; then
      nota T13 "banco ocupado: a mudança desiste em cerca de 5 segundos e nada fica aplicado" true "desistiu em ${durou} s"
    else
      nota T13 "banco ocupado: a mudança desiste em cerca de 5 segundos e nada fica aplicado" false "aplicou=$([ $rcL -eq 0 ] && echo sim || echo não); esperou ${durou} s"
    fi
    if $P -f "$migracao" >"$tmp/aplica1.log" 2>&1; then
      nota T13 "o arquivo da mudança aplica sem erro" true ""
      # the owner changes a ceiling; applying the file again must keep his number and change nothing else
      psql -X -q -d "$banco" -c "update public.guiaxpert_tetos set por_pessoa_dia = 7, total_mes = 77 where servico = 'google-lugares'" >/dev/null 2>&1
      $esquema 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquema1.sql"
      psql -X -q -At -d "$banco" -c "select coalesce(string_agg(row_to_json(r)::text, E'\n' order by servico), '') from (select servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes, ativo from public.guiaxpert_tetos) r" >"$tmp/tetos1.txt" 2>&1
      if $P -f "$migracao" >"$tmp/aplica2.log" 2>&1; then
        $esquema 2>/dev/null | grep -v -E '^\\(un)?restrict ' >"$tmp/esquema2.sql"
        psql -X -q -At -d "$banco" -c "select coalesce(string_agg(row_to_json(r)::text, E'\n' order by servico), '') from (select servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes, ativo from public.guiaxpert_tetos) r" >"$tmp/tetos2.txt" 2>&1
        cmp -s "$tmp/esquema1.sql" "$tmp/esquema2.sql" && nota T13 "aplicar de novo não muda a estrutura do banco" true "" || nota T13 "aplicar de novo não muda a estrutura do banco" false "a estrutura mudou"
        if grep -q '"por_pessoa_dia":7' "$tmp/tetos1.txt" && cmp -s "$tmp/tetos1.txt" "$tmp/tetos2.txt"; then nota T13 "aplicar de novo mantém o teto que o dono mudou" true ""; else nota T13 "aplicar de novo mantém o teto que o dono mudou" false "o teto voltou ao número de partida ou a tabela não existe"; fi
        psql -X -q -d "$banco" -c "update public.guiaxpert_tetos set por_pessoa_dia = 60, total_mes = 3000 where servico = 'google-lugares'" >/dev/null 2>&1
      else
        nota T13 "aplicar de novo não dá erro" false "$(grep -m1 ERROR "$tmp/aplica2.log")"
      fi
      # the owner switches a service off; applying the file again must still work, and keep it off
      for desligado in ia voo; do
        psql -X -q -d "$banco" -c "update public.guiaxpert_tetos set ativo = false where servico = '$desligado'" >/dev/null 2>&1
        if $P -f "$migracao" >"$tmp/aplica3.log" 2>&1 && [ "$(psql -X -q -At -d "$banco" -c "select ativo from public.guiaxpert_tetos where servico = '$desligado'")" = "f" ]; then nota T13 "com o serviço $desligado desligado pelo dono, aplicar de novo funciona e ele continua desligado" true ""; else nota T13 "com o serviço $desligado desligado pelo dono, aplicar de novo funciona e ele continua desligado" false "$(grep -m1 ERROR "$tmp/aplica3.log")"; fi
        psql -X -q -d "$banco" -c "update public.guiaxpert_tetos set ativo = true where servico = '$desligado'" >/dev/null 2>&1
      done
      # the day and the month are Brasília's, everywhere in the file: no other clock may appear
      local relogios; relogios=$(grep -v '^ *--' "$migracao" | grep -c -i -E "current_date|current_timestamp|localtimestamp|now\(\)::date|at time zone '(UTC|GMT|America/[A-RT-Z]|America/S[b-z]|Europe|Asia|US/)" )
      local brasilia; brasilia=$(grep -v '^ *--' "$migracao" | grep -c "at time zone 'America/Sao_Paulo'")
      if [ "$relogios" = "0" ] && [ "$brasilia" -ge 3 ]; then nota T10 "o dia e o mês são sempre os de Brasília (nenhum outro relógio no arquivo)" true ""; else nota T10 "o dia e o mês são sempre os de Brasília (nenhum outro relógio no arquivo)" false "outros relógios: $relogios; Brasília: $brasilia"; fi
      if node teste/sql-grants.js "$migracao" >"$tmp/grants.log" 2>&1; then nota T13 "o verificador de permissões aprova o arquivo" true ""; else nota T13 "o verificador de permissões aprova o arquivo" false "$(grep -m1 -i -E 'sem grant|falta|reprov' "$tmp/grants.log")"; fi
    else
      nota T13 "o arquivo da mudança aplica sem erro" false "$(grep -m1 ERROR "$tmp/aplica1.log")"; aplicou=0
    fi
  fi

  psql -X -q -d "$banco" -f teste/sql/teste-teto.sql >"$tmp/teste.log" 2>&1

  # T11: two requests of the same person at the same instant, one left before the ceiling. Session A spends and
  # holds its transaction for 1.5 s; session B asks half a second in. Exactly one may pass.
  psql -X -q -d "$banco" -c "insert into public.guiaxpert_tetos (servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes) values ('t-corrida', 'chaves', 1, 100, 100, 1000), ('t-corrida-geral', 'chaves', 5, 100, 1, 1000)" >/dev/null 2>&1
  psql -X -q -At -d "$banco" >"$tmp/corrida-a.txt" 2>&1 <<'SQL' &
begin;
select set_config('request.jwt.claim.sub', t.a()::text, true);
set local role authenticated;
select public.guiaxpert_gastar('t-corrida') ->> 'ok';
reset role;
select pg_sleep(1.5);
commit;
SQL
  sleep 0.5
  psql -X -q -At -d "$banco" >"$tmp/corrida-b.txt" 2>&1 <<'SQL'
begin;
select set_config('request.jwt.claim.sub', t.a()::text, true);
set local role authenticated;
select public.guiaxpert_gastar('t-corrida') ->> 'ok';
commit;
SQL
  wait
  local passaram; passaram=$(cat "$tmp/corrida-a.txt" "$tmp/corrida-b.txt" | grep -c '^true$')
  local recusados; recusados=$(cat "$tmp/corrida-a.txt" "$tmp/corrida-b.txt" | grep -c '^false$')
  if [ "$passaram" = "1" ] && [ "$recusados" = "1" ]; then nota T11 "dois pedidos no mesmo instante, faltando 1 para o teto: um passa e o outro é recusado" true ""; else nota T11 "dois pedidos no mesmo instante, faltando 1 para o teto: um passa e o outro é recusado" false "passaram=$passaram recusados=$recusados"; fi
  confere T11 "depois da corrida, o banco tem 1 pedido contado, não 2" "select coalesce(sum(n), 0) = 1 from public.guiaxpert_uso_servico where servico = 't-corrida'"
  # the same, with two DIFFERENT people and one place left in the ceiling of everybody together (Ana and Davi may both spend the keys)
  psql -X -q -At -d "$banco" >"$tmp/corrida-c.txt" 2>&1 <<'SQL' &
begin;
select set_config('request.jwt.claim.sub', t.a()::text, true);
set local role authenticated;
select public.guiaxpert_gastar('t-corrida-geral') ->> 'ok';
reset role;
select pg_sleep(1.5);
commit;
SQL
  sleep 0.5
  psql -X -q -At -d "$banco" >"$tmp/corrida-d.txt" 2>&1 <<'SQL'
begin;
select set_config('request.jwt.claim.sub', t.d()::text, true);
set local role authenticated;
select public.guiaxpert_gastar('t-corrida-geral') ->> 'ok';
commit;
SQL
  wait
  passaram=$(cat "$tmp/corrida-c.txt" "$tmp/corrida-d.txt" | grep -c '^true$'); recusados=$(cat "$tmp/corrida-c.txt" "$tmp/corrida-d.txt" | grep -c '^false$')
  if [ "$passaram" = "1" ] && [ "$recusados" = "1" ]; then nota T11 "duas pessoas diferentes no mesmo instante, faltando 1 para o teto de todos: só uma passa" true ""; else nota T11 "duas pessoas diferentes no mesmo instante, faltando 1 para o teto de todos: só uma passa" false "passaram=$passaram recusados=$recusados"; fi

  # T15: three years of use (500 accounts, 4 services, every day) and one more request
  psql -X -q -d "$banco" >"$tmp/volume.log" 2>&1 <<'SQL'
insert into auth.users (id, email) select md5('vol-' || g)::uuid, 'vol' || g || '@teste.example' from generate_series(1, 500) g;
insert into public.guiaxpert_tetos (servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes)
  select 'v-' || s, 'logado', 1000000, 100000000, 100000000, 2000000000 from generate_series(1, 4) s;
insert into public.guiaxpert_uso_servico (servico, dia, user_id, n)
  select 'v-' || s, t.hoje() - d, md5('vol-' || g)::uuid, 3
    from generate_series(1, 4) s, generate_series(0, 1094) d, generate_series(1, 500) g;
analyze public.guiaxpert_uso_servico;
do $$
declare t0 timestamptz; ms numeric; pior numeric := 0; i int; r jsonb;
begin
  for i in 1..20 loop
    perform set_config('request.jwt.claim.sub', md5('vol-' || (i * 7))::text, true);
    t0 := clock_timestamp();
    r := public._guiaxpert_gastar('v-' || (1 + i % 4), md5('vol-' || (i * 7))::uuid);
    ms := extract(epoch from clock_timestamp() - t0) * 1000;
    if ms > pior then pior := ms; end if;
    if not (r ->> 'ok')::boolean then raise exception 'pedido de volume recusado: %', r; end if;
  end loop;
  perform set_config('request.jwt.claim.sub', '', true);
  perform t.anota('T15', 'com 3 anos de uso (2,19 milhões de linhas), a porta responde em menos de 50 ms', pior < 50,
                  'pior de 20 pedidos: ' || round(pior, 1) || ' ms');
end $$;
SQL
  grep -q "ERROR" "$tmp/volume.log" && nota T15 "com 3 anos de uso (2,19 milhões de linhas), a porta responde em menos de 50 ms" false "$(grep -m1 ERROR "$tmp/volume.log")"

  # the undo file: puts the two counters back exactly as they were before the change, twice without error,
  # keeps the tables and their rows, and the change applies again afterwards
  if [ -f "$migracao" ] && [ "$migracao" = "$PADRAO" ]; then
    local linhas; linhas=$(psql -X -q -At -d "$banco" -c "select count(*) from public.guiaxpert_uso_servico")
    if $P -f supabase/undo/2026-12-31-teto-de-gasto-DESFAZER.sql >"$tmp/desfaz.log" 2>&1 && $P -f supabase/undo/2026-12-31-teto-de-gasto-DESFAZER.sql >>"$tmp/desfaz.log" 2>&1; then
      confere T13 "desfazer: os dois contadores voltam a ser exatamente os de antes, a porta sai e as linhas ficam" "select (select md5(prosrc) from pg_proc where oid = 'public.ia_consumir(text, integer, integer)'::regprocedure) = '6bcd6760feab1d62cf7891793f05705e' and (select md5(prosrc) from pg_proc where oid = 'public.guiaxpert_voo_contar(uuid, integer)'::regprocedure) = '1a92c7bd814a36c5640c93b3fca03568' and to_regprocedure('public.guiaxpert_gastar(text)') is null and to_regprocedure('public._guiaxpert_gastar(text, uuid)') is null and (select count(*) from public.guiaxpert_uso_servico) = $linhas and not has_function_privilege('anon', 'public.ia_consumir(text, integer, integer)', 'execute') and not has_function_privilege('authenticated', 'public.guiaxpert_voo_contar(uuid, integer)', 'execute')"
      if $P -f "$migracao" >"$tmp/reaplica.log" 2>&1; then nota T13 "depois de desfazer, a mudança aplica de novo" true ""; else nota T13 "depois de desfazer, a mudança aplica de novo" false "$(grep -m1 ERROR "$tmp/reaplica.log")"; fi
    else
      nota T13 "o arquivo de desfazer roda duas vezes sem erro" false "$(grep -m1 ERROR "$tmp/desfaz.log")"
    fi
  fi

  # a criterion with no result is a failed criterion
  for c in $CRITERIOS; do
    [ "$(psql -X -q -At -d "$banco" -c "select count(*) from t.resultado where criterio = '$c'")" = "0" ] && nota "$c" "o critério tem pelo menos um teste com resultado" false "nenhum teste rodou"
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
  uma_rodada teste/sql/teto-errado-de-proposito.sql "$REPROVADOS" >/dev/null; [ $? -eq 2 ] && exit 2
  reprovados=" $(tr '\n' ' ' <"$REPROVADOS") "
  prova=0
  for c in $ERRADO_REPROVA; do case "$reprovados" in *" $c "*) echo "ok: prova — $c reprovou a versão errada" ;; *) echo "FALHOU: prova — $c deixou a versão errada passar"; prova=1 ;; esac; done
  for c in $ERRADO_APROVA;  do case "$reprovados" in *" $c "*) echo "FALHOU: prova — $c reprovou o que estava certo na versão errada"; prova=1 ;; *) echo "ok: prova — $c aprovou o que estava certo" ;; esac; done
  [ $prova -ne 0 ] && rc=1
fi
rm -f "$REPROVADOS"
exit $rc
