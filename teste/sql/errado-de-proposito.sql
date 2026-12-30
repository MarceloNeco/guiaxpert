-- =====================================================================
-- teste/sql/errado-de-proposito.sql — LOCAL TEST DATABASE ONLY. Never run on Supabase.
-- A version of the change that is WRONG ON PURPOSE. It exists to test the tests: rodar.sh --prova applies it
-- and the tests must reject it in the criteria listed in rodar.sh. Each mistake is marked with "wrong:".
-- =====================================================================
begin;

-- wrong: only one of the 11 links stops deleting in cascade
alter table public.guiaxpert_dados drop constraint if exists guiaxpert_dados_user_id_fkey;
alter table public.guiaxpert_dados add constraint guiaxpert_dados_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete restrict;

-- wrong: looks only at the first level, and blocks every store instead of only "pessoas"
alter table public.guiaxpert_dados drop constraint if exists guiaxpert_dados_sem_saude;
update public.guiaxpert_dados set dados = dados - 'restricoes' where dados ? 'restricoes';
alter table public.guiaxpert_dados add constraint guiaxpert_dados_sem_saude check (not (dados ? 'restricoes'));

create or replace function public.guiaxpert_anonimizar(p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  -- wrong: no new version, runs again on every call, wipes what the guest added to someone else's trip,
  --        and forgets members, invitations, trip keys, fingerprint, vault and voice diagnostics
  update public.guiaxpert_dados set dados = '{"anonimizado": true}'::jsonb, apagado = true where user_id = p_uid;
  get diagnostics n = row_count;
  -- wrong: removes the access to every app, and really deletes
  delete from public.acessos_app where user_id = p_uid;
  return jsonb_build_object('app', 'guiaxpert', 'dados', n, 'entregues', 0, 'membros', 0, 'convites', 0, 'outros', 0);
end $$;
revoke all on function public.guiaxpert_anonimizar(uuid) from public, anon;
-- wrong: any logged-in person can anonymize anyone
grant execute on function public.guiaxpert_anonimizar(uuid) to authenticated, service_role;

-- wrong: changes who sees what
grant select on table public.guiaxpert_convites to authenticated;

insert into public.sol_apps (codigo, nome, prefixo, repo, funcao_anonimizar)
values ('guiaxpert', 'GuiaXpert', 'guiaxpert', 'guiaxpert', 'guiaxpert_anonimizar')
on conflict (codigo) do update set funcao_anonimizar = excluded.funcao_anonimizar;

commit;
