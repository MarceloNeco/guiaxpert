-- =====================================================================
-- 2026-12-30-privacidade-contrato.sql
-- GuiaXpert joins the platform privacy contract (PLATAFORMA-DADOS.md, C8; "accounts are never deleted").
-- Spec: docs/specs/2026-12-30-privacidade-contrato-da-plataforma.md (criteria P1 to P14).
-- Tests: teste/sql/rodar.sh --prova (local throwaway database).
--
-- What it does:
--   1. the 11 links from this app's tables to the account stop deleting rows in cascade;
--   2. the database refuses the food and allergy field ("restricoes") in the store "pessoas";
--   3. creates public.guiaxpert_anonimizar(uuid), called by the platform when a person asks to be forgotten;
--   4. registers the app and that function in public.sol_apps;
--   5. checks itself: if any of the points above did not end as expected, nothing is applied.
--
-- COMO RODAR (uma vez, e só com o "pode" do dono): Supabase → SQL Editor → cole tudo → Run.
-- Rodar de novo não estraga nada. Se qualquer parte falhar, nada fica aplicado.
-- Para voltar atrás: supabase/undo/2026-12-30-privacidade-contrato-DESFAZER.sql
-- =====================================================================
begin;
-- never hold the database of the other apps: if a table is busy for more than 5 seconds, give up (nothing is
-- applied) and run the file again later
set local lock_timeout = '5s';

-- 1. Links to the account: from "delete in cascade" to "refuse" --------------------------------------------
--    Only tables created by this repository, found by name. The link keeps its name and its columns.
do $$
declare k record;
begin
  for k in
    select c.conrelid::regclass::text as tabela, c.conname,
           (select string_agg(format('%I', a.attname), ', ' order by x.n)
              from unnest(c.conkey) with ordinality x(attnum, n)
              join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = x.attnum) as colunas,
           (select string_agg(format('%I', a.attname), ', ' order by x.n)
              from unnest(c.confkey) with ordinality x(attnum, n)
              join pg_catalog.pg_attribute a on a.attrelid = c.confrelid and a.attnum = x.attnum) as colunas_conta
      from pg_catalog.pg_constraint c
     where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype <> 'r'
       and c.conrelid in (
             select r.oid from pg_catalog.pg_class r join pg_catalog.pg_namespace n on n.oid = r.relnamespace
              where n.nspname = 'public' and r.relkind = 'r'
                and r.relname ~ '^(guiaxpert_.*|acessos_app|codigos_acesso|cofre_segredo.*|confirmacao_recente|digital_.*|ia_uso)$')
  loop
    execute format('alter table %s drop constraint %I, add constraint %I foreign key (%s) references auth.users (%s) on delete restrict',
                   k.tabela, k.conname, k.conname, k.colunas, k.colunas_conta);
  end loop;
end $$;

-- 2. Food and allergy never leave the phone: the database refuses the field in "pessoas" -------------------
--    The app already removes it before sending (js/nuvem.js). Old rows that still carry it are cleaned first.
update public.guiaxpert_dados set dados = dados - 'restricoes' where loja = 'pessoas' and dados ? 'restricoes';
do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint
                  where conname = 'guiaxpert_dados_sem_saude' and conrelid = 'public.guiaxpert_dados'::regclass) then
    alter table public.guiaxpert_dados add constraint guiaxpert_dados_sem_saude
      check (loja <> 'pessoas' or not jsonb_path_exists(dados, '$.**.restricoes'));
  end if;
end $$;

-- 3. The function the platform calls (admin_anonimizar_usuario runs every function listed in sol_apps) -----
--    Returns counts only. Calling it again changes nothing. Usage counters stay, as the platform rule says.
create or replace function public.guiaxpert_anonimizar(p_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vazio constant jsonb := '{"anonimizado": true}'::jsonb;
  v_email text;
  n int;
  n_entregues int := 0;
  n_dados int := 0;
  n_da_viagem int := 0;
  n_membros int := 0;
  n_convites int := 0;
  n_outros int := 0;
begin
  if p_uid is null then
    raise exception 'guiaxpert_anonimizar: informe a conta' using errcode = '22004';
  end if;
  select pg_catalog.lower(u.email) into v_email from auth.users u where u.id = p_uid;

  -- holds every write to the table until the platform finishes (milliseconds): a guest saving at this very
  -- moment waits, and is then judged by the rules as they are after the anonymization
  lock table public.guiaxpert_dados in share row exclusive mode;

  -- itinerary, place or favourite this person added, as a guest, to a living trip that belongs to someone else:
  -- it is content of that trip, so it goes to the trip's owner instead of disappearing from the family's plan
  update public.guiaxpert_dados d
     set user_id = v.user_id
    from public.guiaxpert_dados v
   where d.user_id = p_uid
     and d.loja in ('roteiros', 'lugares', 'favoritos')
     and d.dados is distinct from v_vazio
     and v.loja = 'viagens' and v.id = d.viagem_id and v.user_id <> p_uid and not v.apagado
     and exists (select 1 from public.guiaxpert_membros m where m.viagem_id = d.viagem_id and m.user_id = p_uid);
  get diagnostics n_entregues = row_count;

  -- this person's trips die whole: itineraries, places and favourites that anyone put in them go too, as when
  -- the owner deletes a trip in the app. A guest's reservation is the guest's and is not touched.
  update public.guiaxpert_dados d
     set dados = v_vazio, apagado = true, versao = d.versao + 1, atualizado_em = pg_catalog.now()
    from public.guiaxpert_dados v
   where v.loja = 'viagens' and v.user_id = p_uid
     and d.viagem_id = v.id and d.user_id <> p_uid
     and d.loja in ('roteiros', 'lugares', 'favoritos')
     and d.dados is distinct from v_vazio;
  get diagnostics n_da_viagem = row_count;

  -- everything else this person keeps: content gone, marked as deleted, newer than any copy on a phone
  update public.guiaxpert_dados
     set dados = v_vazio, apagado = true, versao = versao + 1, atualizado_em = pg_catalog.now()
   where user_id = p_uid and dados is distinct from v_vazio;
  get diagnostics n_dados = row_count;

  -- as a guest: leaves the trips of others. As an owner: the guests stay only to see (their phones receive the
  -- deletion and they can no longer write the content back)
  delete from public.guiaxpert_membros where user_id = p_uid;
  get diagnostics n_membros = row_count;
  update public.guiaxpert_membros set papel = 've' where dono = p_uid and papel <> 've';
  get diagnostics n = row_count;
  n_membros := n_membros + n;

  -- invitations this person sent, and invitations addressed to this person's e-mail: no e-mail, no code, expired
  update public.guiaxpert_convites
     set email = null, codigo_hash = null, valido_ate = least(valido_ate, pg_catalog.now())
   where (dono = p_uid or (v_email is not null and pg_catalog.lower(email) = v_email))
     and (email is not null or codigo_hash is not null or valido_ate > pg_catalog.now());
  get diagnostics n_convites = row_count;

  -- the key of a trip's reservations (guiaxpert_viagem_segredo) stays: it is a random key, not personal data,
  -- and without it a guest's own reservation would stop opening on a new phone

  -- fingerprint of the device, pending challenge, recent confirmation and the half of the vault key
  delete from public.digital_credenciais where user_id = p_uid;
  get diagnostics n = row_count;
  n_outros := n_outros + n;
  delete from public.digital_desafios where user_id = p_uid;
  get diagnostics n = row_count;
  n_outros := n_outros + n;
  delete from public.confirmacao_recente where user_id = p_uid;
  get diagnostics n = row_count;
  n_outros := n_outros + n;
  delete from public.cofre_segredo where user_id = p_uid;
  get diagnostics n = row_count;
  n_outros := n_outros + n;

  -- voice diagnostics: the row stays, without the person, the browser and the content
  if pg_catalog.to_regclass('public.guiaxpert_diag_voz') is not null then
    update public.guiaxpert_diag_voz set usuario = null, ua = null, dados = v_vazio where usuario = p_uid;
    get diagnostics n = row_count;
    n_outros := n_outros + n;
  end if;

  -- access to this app ends now; the row stays. Access to other apps is not ours to touch.
  update public.acessos_app set valida_ate = pg_catalog.now()
   where user_id = p_uid and app = 'guiaxpert' and valida_ate > pg_catalog.now();
  get diagnostics n = row_count;
  n_outros := n_outros + n;

  return pg_catalog.jsonb_build_object('app', 'guiaxpert', 'dados', n_dados, 'da_viagem', n_da_viagem,
    'entregues', n_entregues, 'membros', n_membros, 'convites', n_convites, 'outros', n_outros);
end $$;

revoke all on function public.guiaxpert_anonimizar(uuid) from public, anon, authenticated;
grant execute on function public.guiaxpert_anonimizar(uuid) to service_role;

-- 4. The app on the platform's list (contract C8) ----------------------------------------------------------
insert into public.sol_apps (codigo, nome, prefixo, repo, funcao_anonimizar)
values ('guiaxpert', 'GuiaXpert', 'guiaxpert', 'guiaxpert', 'guiaxpert_anonimizar')
on conflict (codigo) do update
  set funcao_anonimizar = excluded.funcao_anonimizar, atualizado_em = pg_catalog.now()
  where public.sol_apps.funcao_anonimizar is distinct from excluded.funcao_anonimizar;

-- 5. Self-check: anything not as expected undoes the whole file --------------------------------------------
do $$
declare v_falta text := '';
begin
  if exists (select 1 from pg_catalog.pg_constraint c
              where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.confdeltype <> 'r'
                and c.conrelid in (
                  select r.oid from pg_catalog.pg_class r join pg_catalog.pg_namespace n on n.oid = r.relnamespace
                   where n.nspname = 'public' and r.relkind = 'r'
                     and r.relname ~ '^(guiaxpert_.*|acessos_app|codigos_acesso|cofre_segredo.*|confirmacao_recente|digital_.*|ia_uso)$')) then
    v_falta := v_falta || 'link to the account still deletes in cascade; ';
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint
                  where conname = 'guiaxpert_dados_sem_saude' and conrelid = 'public.guiaxpert_dados'::regclass and convalidated) then
    v_falta := v_falta || 'check guiaxpert_dados_sem_saude missing; ';
  end if;
  if pg_catalog.to_regprocedure('public.guiaxpert_anonimizar(uuid)') is null
     or pg_catalog.has_function_privilege('anon', 'public.guiaxpert_anonimizar(uuid)', 'execute')
     or pg_catalog.has_function_privilege('authenticated', 'public.guiaxpert_anonimizar(uuid)', 'execute') then
    v_falta := v_falta || 'function missing or open to people; ';
  end if;
  if not exists (select 1 from public.sol_apps where codigo = 'guiaxpert' and funcao_anonimizar = 'guiaxpert_anonimizar') then
    v_falta := v_falta || 'app not registered in sol_apps; ';
  end if;
  if v_falta <> '' then
    raise exception 'GuiaXpert privacy contract not applied: %', v_falta;
  end if;
  -- smoke call with an account that does not exist: runs every statement of the function against the real
  -- tables and changes nothing. A missing table or column stops the file here, not on the first real request.
  perform public.guiaxpert_anonimizar('00000000-0000-0000-0000-000000000000'::uuid);
end $$;

commit;
