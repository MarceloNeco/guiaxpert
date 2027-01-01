-- =====================================================================
-- GuiaXpert — spending ceilings for the paid services (item M2 of the security note).
-- Spec: docs/specs/2026-12-31-teto-de-gasto-servicos-pagos.md
-- Run once in the Supabase SQL Editor (project SolverONE Central). Safe to run again: it changes nothing the
-- second time and keeps any ceiling the owner has changed. Undo: supabase/undo/2026-12-31-teto-de-gasto-DESFAZER.sql
--
-- What it does:
--   1. guiaxpert_tetos        one row per paid service: who may use it and four ceilings (per person per day
--                             and per month, everybody together per day and per month). The owner changes the
--                             numbers here; nothing is fixed in the code.
--   2. guiaxpert_uso_servico  how many requests each account made, per service and day. No content, only counts.
--   3. guiaxpert_gastar       the one gate: checks who may use, checks the four ceilings and counts, in one step.
--   4. ia_consumir and guiaxpert_voo_contar keep their names and answers, and now ask the gate. The server
--      functions that are live today are protected from the moment this file runs.
-- Days and months are counted in Brasília time. A refused request is not counted.
-- =====================================================================
begin;
set local lock_timeout = '5s';

-- 1. Ceilings (catalog) ------------------------------------------------------------------------------------
create table if not exists public.guiaxpert_tetos (
  servico         text primary key check (servico ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  quem            text not null check (quem in ('chaves', 'logado')),   -- chaves = who may spend the service keys; logado = any signed-in account
  por_pessoa_dia  integer not null check (por_pessoa_dia >= 0),
  por_pessoa_mes  integer not null check (por_pessoa_mes >= 0),
  total_dia       integer not null check (total_dia >= 0),
  total_mes       integer not null check (total_mes >= 0),
  ativo           boolean not null default true,
  atualizado_em   timestamptz not null default pg_catalog.now()
);
alter table public.guiaxpert_tetos enable row level security;
revoke all on table public.guiaxpert_tetos from public, anon, authenticated;
grant select, insert, update on table public.guiaxpert_tetos to service_role;

-- starting numbers; a row that already exists is left as the owner set it
insert into public.guiaxpert_tetos (servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes) values
  ('google-lugares', 'chaves', 60, 600, 300, 3000),
  ('lugares',        'chaves', 80, 800, 300, 1500),
  ('voo',            'logado', 40, 400, 150, 1200),
  ('ia',             'chaves', 60, 900, 300, 3000)
on conflict (servico) do nothing;

-- 2. Usage counter -----------------------------------------------------------------------------------------
-- The link to the account refuses deletion (platform privacy contract): an anonymized account keeps its counts.
create table if not exists public.guiaxpert_uso_servico (
  servico  text    not null references public.guiaxpert_tetos (servico) on delete restrict,
  dia      date    not null,
  user_id  uuid    not null references auth.users (id) on delete restrict,
  n        integer not null default 0 check (n >= 0),
  primary key (servico, dia, user_id)
);
create index if not exists guiaxpert_uso_servico_pessoa on public.guiaxpert_uso_servico (user_id, servico, dia);
alter table public.guiaxpert_uso_servico enable row level security;
revoke all on table public.guiaxpert_uso_servico from public, anon, authenticated;
grant select on table public.guiaxpert_uso_servico to service_role;

-- 3. The gate ----------------------------------------------------------------------------------------------
-- Inner function: never callable by people. Answers
--   { ok: true, restante_dia, restante_mes }                      counted
--   { ok: false, motivo: 'limite-pessoa' | 'limite-geral', periodo: 'dia' | 'mes', restante_dia, restante_mes }
--   (the AI counter below turns these into 'cota-dia' and 'cota-mes', the names the app already knows)
--   { ok: false, motivo: 'sem-conta' | 'servico' | 'sem-acesso' }
-- "Who may spend the keys" is the same rule as pode_usar_chaves_servico(), written here for a given account
-- because the flight counter is called by the server, not by the person. teste/sql/teste-teto.sql checks that
-- the two agree; change both together.
create or replace function public._guiaxpert_gastar(p_servico text, p_user uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  t        public.guiaxpert_tetos%rowtype;
  v_hoje   date := (pg_catalog.now() at time zone 'America/Sao_Paulo')::date;
  v_mes    date := pg_catalog.date_trunc('month', (pg_catalog.now() at time zone 'America/Sao_Paulo'))::date;
  v_p_dia  integer; v_p_mes integer; v_t_dia integer; v_t_mes integer;
begin
  if p_user is null then return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'sem-conta'); end if;
  select * into t from public.guiaxpert_tetos where servico = p_servico and ativo;
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'servico'); end if;
  if t.quem = 'chaves' and not (
       exists (select 1 from public.equipe e where e.user_id = p_user and e.papel in ('dono', 'admin'))
       or exists (select 1 from public.guiaxpert_membros m join public.equipe e on e.user_id = m.dono
                   where m.user_id = p_user and e.papel in ('dono', 'admin'))) then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'sem-acesso');
  end if;
  -- one request at a time per service: two requests at the same instant cannot both take the last place
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('guiaxpert_gastar:' || p_servico, 0));

  select coalesce(sum(n) filter (where dia = v_hoje), 0), coalesce(sum(n), 0) into v_p_dia, v_p_mes
    from public.guiaxpert_uso_servico where user_id = p_user and servico = p_servico and dia >= v_mes;
  select coalesce(sum(n) filter (where dia = v_hoje), 0), coalesce(sum(n), 0) into v_t_dia, v_t_mes
    from public.guiaxpert_uso_servico where servico = p_servico and dia >= v_mes;

  if v_p_dia >= t.por_pessoa_dia or v_p_mes >= t.por_pessoa_mes then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'limite-pessoa',
      'periodo', case when v_p_dia >= t.por_pessoa_dia then 'dia' else 'mes' end,
      'restante_dia', greatest(t.por_pessoa_dia - v_p_dia, 0), 'restante_mes', greatest(t.por_pessoa_mes - v_p_mes, 0));
  end if;
  if v_t_dia >= t.total_dia or v_t_mes >= t.total_mes then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'limite-geral',
      'periodo', case when v_t_dia >= t.total_dia then 'dia' else 'mes' end,
      'restante_dia', greatest(t.por_pessoa_dia - v_p_dia, 0), 'restante_mes', greatest(t.por_pessoa_mes - v_p_mes, 0));
  end if;

  insert into public.guiaxpert_uso_servico (servico, dia, user_id, n) values (p_servico, v_hoje, p_user, 1)
  on conflict (servico, dia, user_id) do update set n = public.guiaxpert_uso_servico.n + 1;
  return pg_catalog.jsonb_build_object('ok', true,
    'restante_dia', t.por_pessoa_dia - v_p_dia - 1, 'restante_mes', t.por_pessoa_mes - v_p_mes - 1);
end $$;
revoke all on function public._guiaxpert_gastar(text, uuid) from public, anon, authenticated;
grant execute on function public._guiaxpert_gastar(text, uuid) to service_role;

-- The gate the server functions call, with the person's own login. It serves only the services of "who may
-- spend the keys". A service open to every signed-in account (the flight status) is counted by the server only
-- (guiaxpert_voo_contar): otherwise a few accounts could use up everybody's ceiling without using the service.
create or replace function public.guiaxpert_gastar(p_servico text)
returns jsonb language sql volatile security definer set search_path = '' as $$
  select case
    when auth.uid() is null then pg_catalog.jsonb_build_object('ok', false, 'motivo', 'sem-conta')
    when exists (select 1 from public.guiaxpert_tetos t where t.servico = p_servico and t.ativo and t.quem <> 'chaves')
      then pg_catalog.jsonb_build_object('ok', false, 'motivo', 'sem-acesso')
    else public._guiaxpert_gastar(p_servico, auth.uid()) end
$$;
revoke all on function public.guiaxpert_gastar(text) from public, anon;
grant execute on function public.guiaxpert_gastar(text) to authenticated, service_role;

-- 4. The two counters that are live today now ask the gate ------------------------------------------------
-- AI: same name, same arguments and same answer as before, so the server function that is live keeps working.
-- The app name and the ceilings that come in the request are ignored: the count is per person and the ceilings
-- are the ones in guiaxpert_tetos. ia_uso keeps receiving the count (the platform's usage report reads it).
create or replace function public.ia_consumir(p_app text, p_limite_dia integer default 60, p_limite_mes integer default 900)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  r     jsonb;
begin
  if v_uid is null then return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'sem-conta'); end if;
  r := public._guiaxpert_gastar('ia', v_uid);
  if (r ->> 'ok')::boolean then
    insert into public.ia_uso (user_id, app, dia, chamadas)
      values (v_uid, 'guiaxpert', (pg_catalog.now() at time zone 'America/Sao_Paulo')::date, 1)
    on conflict (user_id, app, dia) do update set chamadas = public.ia_uso.chamadas + 1;
    return pg_catalog.jsonb_build_object('ok', true, 'restante_dia', r -> 'restante_dia', 'restante_mes', r -> 'restante_mes');
  end if;
  return pg_catalog.jsonb_build_object('ok', false,
    'motivo', case when r ->> 'motivo' in ('limite-pessoa', 'limite-geral') and r ->> 'periodo' = 'mes' then 'cota-mes'
                   when r ->> 'motivo' in ('limite-pessoa', 'limite-geral') then 'cota-dia'
                   when r ->> 'motivo' = 'sem-acesso' then 'sem-acesso'
                   else 'cota' end,
    'restante_dia', case when r ->> 'motivo' = 'limite-pessoa' then coalesce((r ->> 'restante_dia')::integer, 0) else 0 end,
    'restante_mes', coalesce((r ->> 'restante_mes')::integer, 0));
end $$;
revoke all on function public.ia_consumir(text, integer, integer) from public, anon;
grant execute on function public.ia_consumir(text, integer, integer) to authenticated, service_role;

-- Flight status: same name and same yes/no answer. The number that comes in the request is ignored.
create or replace function public.guiaxpert_voo_contar(p_user uuid, p_limite integer)
returns boolean language sql volatile security definer set search_path = '' as $$
  select coalesce((public._guiaxpert_gastar('voo', p_user) ->> 'ok')::boolean, false)
$$;
revoke all on function public.guiaxpert_voo_contar(uuid, integer) from public, anon, authenticated;
grant execute on function public.guiaxpert_voo_contar(uuid, integer) to service_role;

-- 5. Self-check: anything not as expected undoes the whole file --------------------------------------------
do $$
declare v_falta text := '';
begin
  if (select count(*) from public.guiaxpert_tetos where servico in ('google-lugares', 'lugares', 'voo', 'ia')) <> 4 then
    v_falta := v_falta || 'a service has no ceiling row; ';
  end if;
  if exists (select 1 from pg_catalog.pg_class where oid in ('public.guiaxpert_tetos'::regclass, 'public.guiaxpert_uso_servico'::regclass) and not relrowsecurity) then
    v_falta := v_falta || 'row protection is off; ';
  end if;
  if pg_catalog.has_table_privilege('anon', 'public.guiaxpert_tetos', 'select') or pg_catalog.has_table_privilege('authenticated', 'public.guiaxpert_tetos', 'select, update')
     or pg_catalog.has_table_privilege('anon', 'public.guiaxpert_uso_servico', 'select') or pg_catalog.has_table_privilege('authenticated', 'public.guiaxpert_uso_servico', 'select, update, delete') then
    v_falta := v_falta || 'a table is open to people; ';
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conrelid = 'public.guiaxpert_uso_servico'::regclass
                  and contype = 'f' and confrelid = 'auth.users'::regclass and confdeltype = 'r') then
    v_falta := v_falta || 'link to the account does not refuse deletion; ';
  end if;
  if pg_catalog.has_function_privilege('anon', 'public.guiaxpert_gastar(text)', 'execute')
     or pg_catalog.has_function_privilege('anon', 'public._guiaxpert_gastar(text, uuid)', 'execute')
     or pg_catalog.has_function_privilege('authenticated', 'public._guiaxpert_gastar(text, uuid)', 'execute')
     or pg_catalog.has_function_privilege('anon', 'public.ia_consumir(text, integer, integer)', 'execute')
     or pg_catalog.has_function_privilege('authenticated', 'public.guiaxpert_voo_contar(uuid, integer)', 'execute')
     or pg_catalog.has_function_privilege('anon', 'public.guiaxpert_voo_contar(uuid, integer)', 'execute') then
    v_falta := v_falta || 'a function is open to who should not call it; ';
  end if;
  -- smoke calls that change nothing: every statement of the gate runs against the real tables
  if public._guiaxpert_gastar('ia', null) ->> 'motivo' is distinct from 'sem-conta'
     or public._guiaxpert_gastar('servico-que-nao-existe', '00000000-0000-0000-0000-000000000000'::uuid) ->> 'motivo' is distinct from 'servico'
     -- an account that does not exist never passes: "sem-acesso", or "servico" when the owner switched the AI off
     or public._guiaxpert_gastar('ia', '00000000-0000-0000-0000-000000000000'::uuid) ->> 'motivo' not in ('sem-acesso', 'servico')
     or coalesce((public._guiaxpert_gastar('ia', '00000000-0000-0000-0000-000000000000'::uuid) ->> 'ok')::boolean, true) then
    v_falta := v_falta || 'the gate does not answer as expected; ';
  end if;
  if v_falta <> '' then
    raise exception 'GuiaXpert spending ceilings not applied: %', v_falta;
  end if;
end $$;

commit;
