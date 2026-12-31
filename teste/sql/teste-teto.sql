-- =====================================================================
-- teste/sql/teste-teto.sql — LOCAL TEST DATABASE ONLY. Checks of the spec
-- docs/specs/2026-12-31-teto-de-gasto-servicos-pagos.md (criteria T1 to T10, T12 and T14; T11, T13 and T15
-- live in rodar-teto.sh, because they need two sessions, two applications or a clock).
-- Runs after the change is applied. Every check is one line "ok:" or "FALHOU:" in the runner's output.
-- =====================================================================
\set ON_ERROR_STOP 0

-- who is who here: Ana is the team (owner). Bia and Davi are guests of a trip of hers. Caio and Hugo are
-- accounts with no link to the team.
insert into public.equipe (user_id, papel) values (t.a(), 'dono') on conflict (user_id) do update set papel = 'dono';

-- test services with small ceilings (the real ones are too large to reach in a test)
insert into public.guiaxpert_tetos (servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes, ativo) values
  ('t-pessoa',    'chaves', 2,   100, 100, 1000, true),
  ('t-mes',       'chaves', 100, 3,   100, 1000, true),
  ('t-geral',     'chaves', 5,   100, 3,   1000, true),
  ('t-geral-mes', 'chaves', 5,   100, 100, 4,    true),
  ('t-logado',    'logado', 5,   100, 100, 1000, true),
  ('t-acesso',    'chaves', 900, 900, 9000, 9000, true),
  ('t-desligado', 'chaves', 5,   100, 100, 1000, false);

create function t.gasta(p_uid uuid, p_servico text) returns jsonb language sql as $$
  select t.como('authenticated', p_uid, 'x@teste.example', format('select public.guiaxpert_gastar(%L)::text', p_servico))::jsonb $$;
create function t.usado(p_uid uuid, p_servico text) returns int language sql as $$
  select coalesce(sum(n), 0)::int from public.guiaxpert_uso_servico where servico = p_servico and (p_uid is null or user_id = p_uid) $$;
create function t.servidor_gasta(p_uid uuid, p_servico text) returns jsonb language sql as $$
  select t.como('service_role', null, null, format('select public._guiaxpert_gastar(%L, %L::uuid)::text', p_servico, p_uid))::jsonb $$;
create function t.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;

-- ============ T1: inside the ceilings → ok, counts 1, says what is left
insert into t.memo (k, v) values ('t1', t.gasta(t.a(), 't-pessoa')::text);
select t.confere('T1', 'dentro dos tetos: diz ok e devolve quanto resta no dia e no mês', $$
  select (v::jsonb) = '{"ok": true, "restante_dia": 1, "restante_mes": 99}'::jsonb from t.memo where k = 't1' $$);
select t.confere('T1', 'o pedido que passou foi contado, no dia de hoje do Brasil', $$
  select count(*) = 1 from public.guiaxpert_uso_servico where servico = 't-pessoa' and user_id = t.a() and dia = t.hoje() and n = 1 $$);

-- ============ T2: the person's own ceiling
insert into t.memo (k, v) values ('t2-segundo', t.gasta(t.a(), 't-pessoa')::text), ('t2-terceiro', '');
update t.memo set v = t.gasta(t.a(), 't-pessoa')::text where k = 't2-terceiro';
select t.confere('T2', 'no teto do dia: o último pedido passa com resto 0 e o seguinte é recusado com "limite-pessoa"', $$
  select (select (v::jsonb) ->> 'ok' = 'true' and (v::jsonb) ->> 'restante_dia' = '0' from t.memo where k = 't2-segundo')
     and (select (v::jsonb) ->> 'ok' = 'false' and (v::jsonb) ->> 'motivo' = 'limite-pessoa' and (v::jsonb) ->> 'periodo' = 'dia' from t.memo where k = 't2-terceiro') $$);
select t.confere('T2', 'não pode: contar o pedido recusado', $$ select t.usado(t.a(), 't-pessoa') = 2 $$);
insert into t.memo (k, v) select 't2-mes-' || g, t.gasta(t.a(), 't-mes')::text from generate_series(1, 4) g;
select t.confere('T2', 'no teto do mês: o 4º pedido é recusado com "limite-pessoa" do mês e não é contado', $$
  select (select count(*) = 3 from t.memo where k in ('t2-mes-1', 't2-mes-2', 't2-mes-3') and (v::jsonb) ->> 'ok' = 'true')
     and (select (v::jsonb) ->> 'motivo' = 'limite-pessoa' and (v::jsonb) ->> 'periodo' = 'mes' from t.memo where k = 't2-mes-4')
     and t.usado(t.a(), 't-mes') = 3 $$);
-- what the person did last month does not count this month
insert into public.guiaxpert_uso_servico (servico, dia, user_id, n)
  values ('t-acesso', (date_trunc('month', t.hoje()) - interval '1 day')::date, t.b(), 899);
select t.confere('T2', 'o uso do mês passado não entra na conta deste mês', $$
  select t.gasta(t.b(), 't-acesso') ->> 'restante_mes' = '899' $$);

-- ============ T3: the ceiling of everybody together
insert into t.memo (k, v) values ('t3-a1', t.gasta(t.a(), 't-geral')::text), ('t3-a2', t.gasta(t.a(), 't-geral')::text), ('t3-b1', t.gasta(t.b(), 't-geral')::text);
insert into t.memo (k, v) values ('t3-d', t.gasta(t.d(), 't-geral')::text);
select t.confere('T3', 'teto geral do dia: com 3 pedidos de outras pessoas, quem ainda tem teto próprio é recusado com "limite-geral"', $$
  select (select count(*) = 3 from t.memo where k in ('t3-a1', 't3-a2', 't3-b1') and (v::jsonb) ->> 'ok' = 'true')
     and (select (v::jsonb) ->> 'ok' = 'false' and (v::jsonb) ->> 'motivo' = 'limite-geral' and (v::jsonb) ->> 'periodo' = 'dia' from t.memo where k = 't3-d')
     and t.usado(t.d(), 't-geral') = 0 and t.usado(null, 't-geral') = 3 $$);
insert into t.memo (k, v) values ('t3m-a1', t.gasta(t.a(), 't-geral-mes')::text), ('t3m-a2', t.gasta(t.a(), 't-geral-mes')::text),
  ('t3m-b1', t.gasta(t.b(), 't-geral-mes')::text), ('t3m-b2', t.gasta(t.b(), 't-geral-mes')::text);
insert into t.memo (k, v) values ('t3m-d', t.gasta(t.d(), 't-geral-mes')::text);
select t.confere('T3', 'teto geral do mês: o 5º pedido, de qualquer pessoa, é recusado com "limite-geral" do mês', $$
  select (select (v::jsonb) ->> 'motivo' = 'limite-geral' and (v::jsonb) ->> 'periodo' = 'mes' from t.memo where k = 't3m-d') and t.usado(null, 't-geral-mes') = 4 $$);

insert into public.guiaxpert_uso_servico (servico, dia, user_id, n)
  values ('t-geral-mes', (date_trunc('month', t.hoje()) - interval '1 day')::date, t.e(), 500), ('t-mes', (date_trunc('month', t.hoje()) - interval '1 day')::date, t.d(), 2);
select t.confere('T3', 'o uso de todos no mês passado não entra no teto geral deste mês (o 5º pedido segue recusado por este mês, e outro serviço com folga passa)', $$
  select t.gasta(t.d(), 't-geral-mes') ->> 'motivo' = 'limite-geral' and t.gasta(t.d(), 't-mes') ->> 'ok' = 'true' and t.gasta(t.d(), 't-mes') ->> 'restante_mes' = '1' $$);
insert into public.guiaxpert_tetos (servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes) values ('t-geral-virada', 'chaves', 50, 500, 100, 10);
insert into public.guiaxpert_uso_servico (servico, dia, user_id, n) values ('t-geral-virada', (date_trunc('month', t.hoje()) - interval '1 day')::date, t.e(), 10);
select t.confere('T3', 'teto geral do mês: 10 pedidos de outra pessoa no mês passado não fecham este mês', $$ select t.gasta(t.a(), 't-geral-virada') ->> 'ok' = 'true' $$);

-- ============ T4 and T5: who may spend
insert into t.memo (k, v) values ('t4-caio', t.gasta(t.c(), 't-acesso')::text), ('t4-hugo', t.gasta(t.h(), 't-acesso')::text);
select t.confere('T4', 'conta sem ligação com a equipe: recusada com "sem-acesso", sem contar', $$
  select (select count(*) = 2 from t.memo where k in ('t4-caio', 't4-hugo') and (v::jsonb) = '{"ok": false, "motivo": "sem-acesso"}'::jsonb)
     and t.usado(t.c(), 't-acesso') = 0 and t.usado(t.h(), 't-acesso') = 0 $$);
select t.confere('T4', 'a regra de quem pode é a mesma de pode_usar_chaves_servico, para cada conta do teste', $$
  select bool_and((t.gasta(u, 't-acesso') ->> 'motivo' is distinct from 'sem-acesso')
                  = (t.como('authenticated', u, 'x@teste.example', 'select public.pode_usar_chaves_servico()::text') = 'true'))
    from unnest(array[t.a(), t.b(), t.c(), t.d(), t.e(), t.f(), t.h()]) u $$);
select t.confere('T5', 'serviço aberto a toda conta logada: o servidor conta para a conta sem ligação com a equipe', $$
  select t.servidor_gasta(t.c(), 't-logado') ->> 'ok' = 'true' and t.usado(t.c(), 't-logado') = 1 $$);
select t.confere('T5', 'não pode: conta logada gastar direto o teto de um serviço que só o servidor conta (ela derrubaria o serviço de todos sem usar nada)', $$
  select t.gasta(t.c(), 't-logado') = '{"ok": false, "motivo": "sem-acesso"}'::jsonb and t.gasta(t.a(), 't-logado') = '{"ok": false, "motivo": "sem-acesso"}'::jsonb
     and t.gasta(t.c(), 'voo') = '{"ok": false, "motivo": "sem-acesso"}'::jsonb and t.usado(t.c(), 't-logado') = 1 and t.usado(null, 'voo') = 0 $$);

-- ============ T6: nobody without a login; the inner function is not callable by people
select t.confere('T6', 'visitante sem login não consegue chamar a porta', $$
  select t.como('anon', null, null, $q$ select public.guiaxpert_gastar('t-acesso')::text $q$) = 'ERRO 42501' $$);
select t.confere('T6', 'a função de dentro não é chamável por visitante nem por conta logada', $$
  select t.como('anon', null, null, $q$ select public._guiaxpert_gastar('t-logado', t.a())::text $q$) = 'ERRO 42501'
     and t.como('authenticated', t.c(), 'c@teste.example', $q$ select public._guiaxpert_gastar('t-acesso', t.a())::text $q$) = 'ERRO 42501' $$);

-- ============ T7: unknown or switched-off service
select t.confere('T7', 'serviço que não existe, desligado ou vazio: recusado com "servico", sem contar', $$
  select t.gasta(t.a(), 'nao-existe') = '{"ok": false, "motivo": "servico"}'::jsonb
     and t.gasta(t.a(), 't-desligado') = '{"ok": false, "motivo": "servico"}'::jsonb
     and t.como('authenticated', t.a(), 'a@teste.example', 'select public.guiaxpert_gastar(null)::text')::jsonb = '{"ok": false, "motivo": "servico"}'::jsonb
     and t.usado(null, 't-desligado') = 0 $$);

-- ============ T8 and T10: the AI counter of today (ia_consumir) goes through the gate, per person
select t.confere('T8', 'os tetos de partida existem para os quatro serviços', $$
  select count(*) = 4 from public.guiaxpert_tetos
   where (servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes) in (
     ('google-lugares', 'chaves', 60, 600, 300, 3000), ('lugares', 'chaves', 80, 800, 300, 1500),
     ('voo', 'logado', 40, 400, 150, 1200), ('ia', 'chaves', 60, 900, 300, 3000)) and ativo $$);
insert into public.guiaxpert_uso_servico (servico, dia, user_id, n) values ('ia', t.hoje(), t.b(), 59);
insert into t.memo (k, v) values ('t8-ultimo', t.como('authenticated', t.b(), 'b@teste.example', $q$ select public.ia_consumir('guiaxpert', 60, 900)::text $q$));
insert into t.memo (k, v) values ('t8-outro-app', t.como('authenticated', t.b(), 'b@teste.example', $q$ select public.ia_consumir('nome-inventado', 100000, 100000)::text $q$));
select t.confere('T8', 'IA: o 60º pedido do dia passa e o seguinte é recusado, mesmo com outro nome de app e teto maior no pedido', $$
  select (select (v::jsonb) ->> 'ok' = 'true' and (v::jsonb) ->> 'restante_dia' = '0' from t.memo where k = 't8-ultimo')
     and (select (v::jsonb) ->> 'ok' = 'false' and (v::jsonb) ->> 'motivo' = 'cota-dia' from t.memo where k = 't8-outro-app')
     and t.usado(t.b(), 'ia') = 60 $$);
select t.confere('T10', 'ia_consumir devolve a forma de antes: ok, restante_dia e restante_mes', $$
  select (select array_agg(k order by k) from jsonb_object_keys(v::jsonb) k) = array['ok', 'restante_dia', 'restante_mes'] from t.memo where k = 't8-ultimo' $$);
select t.confere('T10', 'recusa por cota traz ok, motivo, restante_dia e restante_mes', $$
  select (v::jsonb) ? 'motivo' and (v::jsonb) ->> 'restante_dia' = '0' and (v::jsonb) ? 'restante_mes' from t.memo where k = 't8-outro-app' $$);
select t.confere('T10', 'a contagem da IA também entra em ia_uso (o relatório de uso lê essa tabela), só para o pedido que passou', $$
  select coalesce(sum(chamadas), 0) = 1 from public.ia_uso where user_id = t.b() $$);
select t.confere('T10', 'o que entra em ia_uso leva o dia de Brasília e o app "guiaxpert"', $$
  select count(*) = 1 from public.ia_uso where user_id = t.b() and dia = t.hoje() and app = 'guiaxpert' $$);
select t.confere('T10', 'não pode: gravar em ia_uso o nome de app inventado', $$
  select count(*) = 0 from public.ia_uso where app = 'nome-inventado' $$);
select t.confere('T10', 'IA: conta sem ligação com a equipe é recusada por ia_consumir, sem contar', $$
  select t.como('authenticated', t.c(), 'c@teste.example', $q$ select public.ia_consumir('guiaxpert', 60, 900)::text $q$)::jsonb ->> 'ok' = 'false'
     and t.usado(t.c(), 'ia') = 0 $$);
select t.confere('T10', 'visitante sem login não chama ia_consumir', $$
  select t.como('anon', null, null, $q$ select public.ia_consumir('guiaxpert', 60, 900)::text $q$) = 'ERRO 42501' $$);

insert into public.guiaxpert_uso_servico (servico, dia, user_id, n) values ('ia', t.hoje(), t.e(), 240);
insert into t.memo (k, v) select 't8-antes', coalesce(sum(chamadas), 0)::text from public.ia_uso where user_id = t.a();
insert into t.memo (k, v) values ('t8-geral', t.como('authenticated', t.a(), 'a@teste.example', $q$ select public.ia_consumir('guiaxpert', 60, 900)::text $q$));
select t.confere('T8', 'IA: com o teto de todos no dia atingido por outras pessoas, quem ainda tem cota própria é recusado ("cota-dia"), sem contar', $$
  select (select (v::jsonb) ->> 'ok' = 'false' and (v::jsonb) ->> 'motivo' = 'cota-dia' from t.memo where k = 't8-geral')
     and t.usado(t.a(), 'ia') = 0 and (select coalesce(sum(chamadas), 0)::text = (select v from t.memo where k = 't8-antes') from public.ia_uso where user_id = t.a()) $$);
update public.guiaxpert_uso_servico set dia = t.hoje() - 1 where servico = 'ia' and dia = t.hoje() and date_trunc('month', t.hoje() - 1) = date_trunc('month', t.hoje());
update public.guiaxpert_tetos set por_pessoa_mes = 60, total_dia = 100000 where servico = 'ia';
insert into t.memo (k, v) values ('t8-mes', t.como('authenticated', t.b(), 'b@teste.example', $q$ select public.ia_consumir('guiaxpert', 60, 900)::text $q$));
select t.confere('T8', 'IA: no teto do mês da pessoa, a recusa diz "cota-mes" (para o app não prometer que amanhã volta)', $$
  select date_trunc('month', t.hoje() - 1) <> date_trunc('month', t.hoje())
      or (select (v::jsonb) ->> 'ok' = 'false' and (v::jsonb) ->> 'motivo' = 'cota-mes' from t.memo where k = 't8-mes') $$);
update public.guiaxpert_tetos set por_pessoa_mes = 900, total_dia = 300 where servico = 'ia';
update public.guiaxpert_uso_servico set dia = t.hoje() where servico = 'ia' and dia = t.hoje() - 1;

-- ============ T9: the flight counter of today (guiaxpert_voo_contar) goes through the gate
select t.confere('T9', 'voo: o servidor conta para qualquer conta e recebe "sim"', $$
  select t.como('service_role', null, null, $q$ select public.guiaxpert_voo_contar(t.c(), 40)::text $q$) = 'true' and t.usado(t.c(), 'voo') = 1 $$);
insert into public.guiaxpert_uso_servico (servico, dia, user_id, n) values ('voo', t.hoje(), t.e(), 149);
select t.confere('T9', 'voo: com o teto geral do dia atingido, o servidor recebe "não", e o pedido não é contado', $$
  select t.como('service_role', null, null, $q$ select public.guiaxpert_voo_contar(t.d(), 40)::text $q$) = 'false' and t.usado(t.d(), 'voo') = 0 $$);
select t.confere('T9', 'voo: o teto que vale é o da tabela, não o número que a função manda', $$
  select t.como('service_role', null, null, $q$ select public.guiaxpert_voo_contar(t.d(), 100000)::text $q$) = 'false' $$);
select t.confere('T9', 'não pode: conta logada ou visitante chamar o contador de voo', $$
  select t.como('authenticated', t.c(), 'c@teste.example', $q$ select public.guiaxpert_voo_contar(t.c(), 40)::text $q$) = 'ERRO 42501'
     and t.como('anon', null, null, $q$ select public.guiaxpert_voo_contar(t.c(), 40)::text $q$) = 'ERRO 42501' $$);

delete from public.guiaxpert_uso_servico where servico = 'voo';
update public.guiaxpert_tetos set ativo = false where servico = 'voo';
select t.confere('T9', 'voo desligado: o contador de voo responde "não" e não conta', $$
  select t.como('service_role', null, null, $q$ select public.guiaxpert_voo_contar(t.c(), 40)::text $q$) = 'false' and t.usado(null, 'voo') = 0 $$);
update public.guiaxpert_tetos set ativo = true where servico = 'voo';

-- ============ T12: the two tables are for the server only
select t.confere('T12', 'conta logada e visitante não leem nem mudam as tabelas de tetos e de uso', $$
  select bool_and(t.como(papel, case when papel = 'anon' then null else t.a() end, 'a@teste.example', comando) = 'ERRO 42501')
    from unnest(array['anon', 'authenticated']) papel,
         unnest(array['select count(*)::text from public.guiaxpert_tetos',
                      'select count(*)::text from public.guiaxpert_uso_servico',
                      'update public.guiaxpert_tetos set por_pessoa_dia = 100000',
                      'update public.guiaxpert_uso_servico set n = 0',
                      'delete from public.guiaxpert_uso_servico',
                      $q$ insert into public.guiaxpert_tetos (servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes) values ('meu', 'logado', 9, 9, 9, 9) $q$]) comando $$);
select t.confere('T12', 'as duas tabelas têm a proteção por linha ligada', $$
  select count(*) = 2 from pg_class where oid in ('public.guiaxpert_tetos'::regclass, 'public.guiaxpert_uso_servico'::regclass) and relrowsecurity $$);

-- ============ T14: privacy contract (counters stay; the link to the account refuses)
select t.confere('T14', 'a ligação da tabela de uso com a conta recusa apagar (não é cascata)', $$
  select count(*) = 1 from pg_constraint where conrelid = 'public.guiaxpert_uso_servico'::regclass and contype = 'f'
     and confrelid = 'auth.users'::regclass and confdeltype = 'r' $$);
select t.confere('T14', 'não pode: apagar a conta levar as linhas de uso junto', $$
  select t.como('postgres', null, null, 'delete from auth.users where id = t.b()') like 'ERRO %' and t.usado(t.b(), 'ia') = 60 $$);
insert into t.memo (k, v) values ('t14-anon', t.como('postgres', null, null, 'select public.guiaxpert_anonimizar(t.b())::text'));
select t.confere('T14', 'conta anonimizada: a contagem de uso fica como estava', $$
  select (select v like '{%' from t.memo where k = 't14-anon') and t.usado(t.b(), 'ia') = 60 $$);
