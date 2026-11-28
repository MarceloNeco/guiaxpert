-- GuiaXpert — 28/Nov/2026 (APLICADO em 28/Nov/2026, migração guiaxpert_intake_remetentes): quem pode mandar para guia@solverone.com.br (motor-intake). SÓ LEITURA.
-- Pedido do motor-intake (docs/specs/02-guia.md) e regra do dono (28/Nov/2026):
--   * DONO da conta, CONVIDADO PERMANENTE e CONVIDADO TEMPORÁRIO podem mandar (passagem, voucher, ingresso…);
--   * o TEMPORÁRIO só enquanto a viagem dele não passou: depois do último dia (a viagem vira "passada"/arquivada)
--     ou se a viagem for apagada, ele deixa de poder mandar, sozinho, sem ninguém desligar nada.
--
-- Papéis em guiaxpert_membros (por viagem):  'edita' = convidado PERMANENTE (age junto com o dono)
--                                             've'    = convidado TEMPORÁRIO (só lê a viagem; manda até o fim dela)
-- Conta = o user_id do dono (coluna guiaxpert_membros.dono). Dono = quem tem viagem guardada no GuiaXpert.
-- "Hoje" = data de São Paulo. Só e-mails confirmados no login (email_confirmed_at).
-- Só o service_role executa (o motor chama do servidor): ninguém pelo app consegue perguntar "de quem é este e-mail".

-- 1. de quem é este e-mail? → uma linha por conta (e, no temporário, por viagem ainda valendo)
create or replace function public.guiaxpert_conta_do_email(p_email text)
returns table (conta uuid, papel text, user_id uuid, viagem_id uuid, ate date)
language sql stable security definer set search_path = '' as $$
  with u as (
    select a.id from auth.users a
     where lower(a.email) = lower(trim(p_email)) and a.email_confirmed_at is not null
  ), hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d)
  select u.id, 'dono'::text, u.id, null::uuid, null::date from u
   where exists (select 1 from public.guiaxpert_dados d where d.user_id = u.id and d.loja = 'viagens' and not d.apagado)
  union
  select distinct m.dono, 'permanente'::text, u.id, null::uuid, null::date from u
    join public.guiaxpert_membros m on m.user_id = u.id
   where m.papel = 'edita' and m.dono <> u.id
  union
  select m.dono, 'temporario'::text, u.id, m.viagem_id, left(d.dados->>'fim', 10)::date from u
    join public.guiaxpert_membros m on m.user_id = u.id and m.papel = 've' and m.dono <> u.id
    join public.guiaxpert_dados d on d.id = m.viagem_id and d.user_id = m.dono and d.loja = 'viagens' and not d.apagado
   cross join hoje
   where (case when coalesce(d.dados->>'fim', '') ~ '^\d{4}-\d{2}-\d{2}$' then (d.dados->>'fim')::date end) >= hoje.d
$$;
revoke all on function public.guiaxpert_conta_do_email(text) from public, anon, authenticated;
grant execute on function public.guiaxpert_conta_do_email(text) to service_role;

-- 2. quem pode mandar para a caixa desta conta agora? → dono, permanentes e temporários de viagem que ainda vale
create or replace function public.guiaxpert_remetentes_da_conta(p_conta uuid)
returns table (user_id uuid, email text, papel text, viagem_id uuid, ate date)
language sql stable security definer set search_path = '' as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d)
  select a.id, lower(a.email), 'dono'::text, null::uuid, null::date from auth.users a
   where a.id = p_conta and a.email_confirmed_at is not null
     and exists (select 1 from public.guiaxpert_dados d where d.user_id = a.id and d.loja = 'viagens' and not d.apagado)
  union
  select distinct a.id, lower(a.email), 'permanente'::text, null::uuid, null::date
    from public.guiaxpert_membros m join auth.users a on a.id = m.user_id
   where m.dono = p_conta and m.papel = 'edita' and a.email_confirmed_at is not null and m.user_id <> p_conta
  union
  select a.id, lower(a.email), 'temporario'::text, m.viagem_id, left(d.dados->>'fim', 10)::date
    from public.guiaxpert_membros m join auth.users a on a.id = m.user_id
    join public.guiaxpert_dados d on d.id = m.viagem_id and d.user_id = m.dono and d.loja = 'viagens' and not d.apagado
   cross join hoje
   where m.dono = p_conta and m.papel = 've' and a.email_confirmed_at is not null and m.user_id <> p_conta
     and (case when coalesce(d.dados->>'fim', '') ~ '^\d{4}-\d{2}-\d{2}$' then (d.dados->>'fim')::date end) >= hoje.d
$$;
revoke all on function public.guiaxpert_remetentes_da_conta(uuid) from public, anon, authenticated;
grant execute on function public.guiaxpert_remetentes_da_conta(uuid) to service_role;
