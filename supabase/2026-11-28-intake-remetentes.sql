-- GuiaXpert — 28/Nov/2026: papéis para o motor-intake (guia@solverone.com.br). SÓ LEITURA.
-- Pedido do motor-intake (docs/specs/02-guia.md): saber, sem tocar nas tabelas guiaxpert_*, se um e-mail é do DONO de uma
-- conta do GuiaXpert ou de um CONVIDADO PERMANENTE dela. Temporário não manda nem lê.
--
-- Papéis em guiaxpert_membros (por viagem):  'edita' = convidado PERMANENTE (age junto com o dono)
--                                             've'    = convidado TEMPORÁRIO (só lê; não manda para o guia@)
-- Conta = o user_id do dono (coluna guiaxpert_membros.dono). Dono = quem tem viagem guardada no GuiaXpert.
-- Só e-mails confirmados no login (email_confirmed_at). Só o service_role executa (o motor chama do servidor);
-- ninguém pelo app consegue perguntar "de quem é este e-mail".

-- 1. de quem é este e-mail? → uma linha por conta (a mesma pessoa pode ser dona da sua e permanente de outra)
create or replace function public.guiaxpert_conta_do_email(p_email text)
returns table (conta uuid, papel text, user_id uuid)
language sql stable security definer set search_path = '' as $$
  with u as (
    select a.id from auth.users a
     where lower(a.email) = lower(trim(p_email)) and a.email_confirmed_at is not null
  )
  select u.id, 'dono'::text, u.id from u
   where exists (select 1 from public.guiaxpert_dados d where d.user_id = u.id and d.loja = 'viagens' and not d.apagado)
  union
  select distinct m.dono, 'permanente'::text, u.id from u
    join public.guiaxpert_membros m on m.user_id = u.id
   where m.papel = 'edita' and m.dono <> u.id
$$;
revoke all on function public.guiaxpert_conta_do_email(text) from public, anon, authenticated;
grant execute on function public.guiaxpert_conta_do_email(text) to service_role;

-- 2. quem pode mandar e ler a caixa desta conta? → o dono e os permanentes, com o e-mail do login
create or replace function public.guiaxpert_remetentes_da_conta(p_conta uuid)
returns table (user_id uuid, email text, papel text)
language sql stable security definer set search_path = '' as $$
  select a.id, lower(a.email), 'dono'::text from auth.users a
   where a.id = p_conta and a.email_confirmed_at is not null
     and exists (select 1 from public.guiaxpert_dados d where d.user_id = a.id and d.loja = 'viagens' and not d.apagado)
  union
  select distinct a.id, lower(a.email), 'permanente'::text
    from public.guiaxpert_membros m join auth.users a on a.id = m.user_id
   where m.dono = p_conta and m.papel = 'edita' and a.email_confirmed_at is not null and m.user_id <> p_conta
$$;
revoke all on function public.guiaxpert_remetentes_da_conta(uuid) from public, anon, authenticated;
grant execute on function public.guiaxpert_remetentes_da_conta(uuid) to service_role;
