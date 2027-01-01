-- =====================================================================
-- GuiaXpert — UNDO of supabase/2026-12-31-teto-de-gasto.sql. Run only with the owner's "pode".
-- Puts the two counters back as they were before (AI counted per app name with the ceilings sent in the
-- request; flight counted per person with no ceiling for everybody together) and removes the gate.
-- The two tables stay, with their rows (nothing is deleted from the database); they just stop being used.
-- After this, the server functions that call the gate (google-lugares and lugares, in the version that has the
-- ceiling) answer "indisponivel" until the older version of them is deployed again.
-- Safe to run twice. To apply the ceilings again, run supabase/2026-12-31-teto-de-gasto.sql again.
-- =====================================================================
begin;
set local lock_timeout = '5s';

create or replace function public.ia_consumir(p_app text, p_limite_dia integer default 60, p_limite_mes integer default 900)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_dia integer; v_mes integer;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'motivo', 'sem-conta'); end if;
  select coalesce(sum(chamadas), 0) into v_mes from public.ia_uso where user_id = v_uid and app = p_app and dia >= date_trunc('month', current_date)::date;
  select coalesce(chamadas, 0) into v_dia from public.ia_uso where user_id = v_uid and app = p_app and dia = current_date;
  v_dia := coalesce(v_dia, 0);
  if v_dia >= p_limite_dia then return jsonb_build_object('ok', false, 'motivo', 'cota-dia', 'restante_dia', 0, 'restante_mes', greatest(p_limite_mes - v_mes, 0)); end if;
  if v_mes >= p_limite_mes then return jsonb_build_object('ok', false, 'motivo', 'cota-mes', 'restante_dia', greatest(p_limite_dia - v_dia, 0), 'restante_mes', 0); end if;
  insert into public.ia_uso (user_id, app, dia, chamadas) values (v_uid, p_app, current_date, 1)
    on conflict (user_id, app, dia) do update set chamadas = public.ia_uso.chamadas + 1;
  return jsonb_build_object('ok', true, 'restante_dia', p_limite_dia - v_dia - 1, 'restante_mes', p_limite_mes - v_mes - 1);
end $$;
revoke all on function public.ia_consumir(text, integer, integer) from public, anon;
grant execute on function public.ia_consumir(text, integer, integer) to authenticated, service_role;

create or replace function public.guiaxpert_voo_contar(p_user uuid, p_limite int)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v int;
begin
  insert into public.guiaxpert_voo_uso (user_id, dia, n) values (p_user, (now() at time zone 'America/Sao_Paulo')::date, 1)
  on conflict (user_id, dia) do update set n = public.guiaxpert_voo_uso.n + 1
  returning n into v;
  return v <= p_limite;
end; $$;
revoke all on function public.guiaxpert_voo_contar(uuid, int) from public, anon, authenticated;
grant execute on function public.guiaxpert_voo_contar(uuid, int) to service_role;

drop function if exists public.guiaxpert_gastar(text);
drop function if exists public._guiaxpert_gastar(text, uuid);

commit;
