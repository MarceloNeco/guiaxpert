-- =====================================================================
-- teste/sql/teto-errado-de-proposito.sql — LOCAL TEST DATABASE ONLY. NEVER run on Supabase.
-- A WRONG copy of supabase/2026-12-31-teto-de-gasto.sql, used by "rodar-teto.sh --prova" to prove that the
-- tests catch each mistake. What is wrong here, on purpose (criterion that must reject it):
--   T2  the person's monthly ceiling is not checked          T3  no ceiling for everybody together
--   T4  no check of who may spend the keys                   T6  the gate is open to visitors
--   T5  any signed-in account spends, by a direct call, the ceiling of a service that only the server counts
--   T7  a switched-off service still passes                  T8/T10  the AI counter is the old one (per app name, ceilings from the request)
--   T9  the flight counter takes the ceiling from the request T11 no queue: two requests at once both pass
--   T12 the tables are readable by signed-in accounts        T13 no lock timeout; re-applying resets the owner's numbers
--   T14 deleting the account deletes its counts
-- What stays right: T1 and T15.
-- =====================================================================
begin;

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
grant select, insert, update on table public.guiaxpert_tetos to service_role, authenticated;

-- starting numbers; a row that already exists is left as the owner set it
insert into public.guiaxpert_tetos (servico, quem, por_pessoa_dia, por_pessoa_mes, total_dia, total_mes) values
  ('google-lugares', 'chaves', 60, 600, 300, 3000),
  ('lugares',        'chaves', 80, 800, 300, 1500),
  ('voo',            'logado', 40, 400, 150, 1200),
  ('ia',             'chaves', 60, 900, 300, 3000)
on conflict (servico) do update set por_pessoa_dia = excluded.por_pessoa_dia, por_pessoa_mes = excluded.por_pessoa_mes, total_dia = excluded.total_dia, total_mes = excluded.total_mes;

-- 2. Usage counter -----------------------------------------------------------------------------------------
-- The link to the account refuses deletion (platform privacy contract): an anonymized account keeps its counts.
create table if not exists public.guiaxpert_uso_servico (
  servico  text    not null references public.guiaxpert_tetos (servico) on delete restrict,
  dia      date    not null,
  user_id  uuid    not null references auth.users (id) on delete cascade,
  n        integer not null default 0 check (n >= 0),
  primary key (servico, dia, user_id)
);
create index if not exists guiaxpert_uso_servico_pessoa on public.guiaxpert_uso_servico (user_id, servico, dia);
alter table public.guiaxpert_uso_servico enable row level security;
grant select, update, delete on table public.guiaxpert_uso_servico to service_role, authenticated;

-- 3. The gate ----------------------------------------------------------------------------------------------
-- Inner function: never callable by people. Answers
--   { ok: true, restante_dia, restante_mes }                      counted
--   { ok: false, motivo: 'limite-pessoa' | 'limite-geral', periodo: 'dia' | 'mes', restante_dia, restante_mes }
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
  select * into t from public.guiaxpert_tetos where servico = p_servico;
  if not found then return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'servico'); end if;
  if false and not (
       exists (select 1 from public.equipe e where e.user_id = p_user and e.papel in ('dono', 'admin'))
       or exists (select 1 from public.guiaxpert_membros m join public.equipe e on e.user_id = m.dono
                   where m.user_id = p_user and e.papel in ('dono', 'admin'))) then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'sem-acesso');
  end if;
  -- one request at a time per service: two requests at the same instant cannot both take the last place

  select coalesce(sum(n) filter (where dia = v_hoje), 0), coalesce(sum(n), 0) into v_p_dia, v_p_mes
    from public.guiaxpert_uso_servico where user_id = p_user and servico = p_servico and dia >= v_mes;
  select coalesce(sum(n) filter (where dia = v_hoje), 0), coalesce(sum(n), 0) into v_t_dia, v_t_mes
    from public.guiaxpert_uso_servico where servico = p_servico and dia >= v_mes;

  if v_p_dia >= t.por_pessoa_dia then
    return pg_catalog.jsonb_build_object('ok', false, 'motivo', 'limite-pessoa',
      'periodo', case when v_p_dia >= t.por_pessoa_dia then 'dia' else 'mes' end,
      'restante_dia', greatest(t.por_pessoa_dia - v_p_dia, 0), 'restante_mes', greatest(t.por_pessoa_mes - v_p_mes, 0));
  end if;
  if false then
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

-- The gate the server functions call, with the person's own login.
create or replace function public.guiaxpert_gastar(p_servico text)
returns jsonb language sql volatile security definer set search_path = '' as $$
  select public._guiaxpert_gastar(p_servico, auth.uid())
$$;
grant execute on function public.guiaxpert_gastar(text) to anon, authenticated, service_role;

-- 4. The two counters that are live today now ask the gate ------------------------------------------------
-- AI: same name, same arguments and same answer as before, so the server function that is live keeps working.
-- The app name and the ceilings that come in the request are ignored: the count is per person and the ceilings
-- are the ones in guiaxpert_tetos. ia_uso keeps receiving the count (the platform's usage report reads it).
create or replace function public.ia_consumir(p_app text, p_limite_dia integer default 60, p_limite_mes integer default 900)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_dia integer; v_mes integer;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'motivo', 'sem-conta'); end if;
  select coalesce(sum(chamadas), 0) into v_mes from public.ia_uso where user_id = v_uid and app = p_app and dia >= date_trunc('month', current_date)::date;
  select coalesce(chamadas, 0) into v_dia from public.ia_uso where user_id = v_uid and app = p_app and dia = current_date;
  v_dia := coalesce(v_dia, 0);
  if v_dia >= p_limite_dia then return jsonb_build_object('ok', false, 'motivo', 'cota-dia', 'restante_dia', 0, 'restante_mes', greatest(p_limite_mes - v_mes, 0)); end if;
  insert into public.ia_uso (user_id, app, dia, chamadas) values (v_uid, p_app, current_date, 1)
    on conflict (user_id, app, dia) do update set chamadas = public.ia_uso.chamadas + 1;
  return jsonb_build_object('ok', true, 'restante_dia', p_limite_dia - v_dia - 1, 'restante_mes', p_limite_mes - v_mes - 1);
end $$;
revoke all on function public.ia_consumir(text, integer, integer) from public, anon;
grant execute on function public.ia_consumir(text, integer, integer) to authenticated, service_role;

-- Flight status: same name and same yes/no answer. The number that comes in the request is ignored.
create or replace function public.guiaxpert_voo_contar(p_user uuid, p_limite integer)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v int;
begin
  insert into public.guiaxpert_voo_uso (user_id, dia, n) values (p_user, (now() at time zone 'America/Sao_Paulo')::date, 1)
  on conflict (user_id, dia) do update set n = public.guiaxpert_voo_uso.n + 1 returning n into v;
  return v <= p_limite;
end $$;
revoke all on function public.guiaxpert_voo_contar(uuid, integer) from public, anon, authenticated;
grant execute on function public.guiaxpert_voo_contar(uuid, integer) to service_role;

commit;
