-- =====================================================================
-- teste/sql/teste-volume.sql — LOCAL TEST DATABASE ONLY. Never run on Supabase.
-- Criterion P14: with the volume expected in 3 years (2,000 accounts, 300,000 rows, 30,000 members,
-- 30,000 invitations, 100,000 voice diagnostics), anonymizing one account takes less than 1 second.
-- =====================================================================
\set QUIET 1
set client_min_messages = warning;

insert into auth.users (id, email) select t.id('vol-u' || g), 'vol' || g || '@teste.example' from generate_series(1, 2000) g;

-- 150 rows per account: 4 people, 5 trips, 71 places and 70 itineraries spread over the 5 trips
insert into public.guiaxpert_dados (user_id, loja, id, viagem_id, dados, atualizado_em)
select t.id('vol-u' || u),
       case when k <= 4 then 'pessoas' when k <= 9 then 'viagens' when k <= 80 then 'lugares' else 'roteiros' end,
       t.id('vol-d' || u || '-' || k),
       case when k <= 4 then null when k <= 9 then t.id('vol-d' || u || '-' || k) else t.id('vol-d' || u || '-' || (5 + k % 5)) end,
       jsonb_build_object('nome', 'Item ' || k, 'texto', repeat('x', 200)),
       now()
  from generate_series(1, 2000) u, generate_series(1, 150) k;

-- each account is a guest in one trip of the 15 next accounts
insert into public.guiaxpert_membros (viagem_id, user_id, papel, dono)
select t.id('vol-d' || o || '-5'), t.id('vol-u' || u), case when u % 2 = 0 then 'edita' else 've' end, t.id('vol-u' || o)
  from generate_series(1, 2000) u, lateral (select 1 + (u + j - 1) % 2000 as o from generate_series(1, 15) j) x;

insert into public.guiaxpert_convites (viagem_id, dono, token_hash, papel, valido_ate, email, codigo_hash)
select t.id('vol-d' || u || '-5'), t.id('vol-u' || u), 'vol-' || u || '-' || j, 've', now() + interval '5 days',
       'vol' || (1 + (u + j) % 2000) || '@teste.example', 'h'
  from generate_series(1, 2000) u, generate_series(1, 15) j;

insert into public.guiaxpert_viagem_segredo (viagem_id, segredo)
select t.id('vol-d' || u || '-' || k), 's' from generate_series(1, 2000) u, generate_series(5, 9) k;

insert into public.guiaxpert_diag_voz (usuario, versao, ua, dados)
select t.id('vol-u' || u), '1.6.20', 'navegador', '{"a": 1}' from generate_series(1, 2000) u, generate_series(1, 50) j;

analyze;

create function t.cronometro(p_uid uuid) returns numeric language plpgsql as $$
declare v_ini timestamptz := clock_timestamp();
begin
  perform public.plataforma_anonimizar_teste(p_uid);
  return round(extract(epoch from clock_timestamp() - v_ini) * 1000, 1);
end $$;

insert into t.memo (k, v) values ('volume', (select count(*)::text from public.guiaxpert_dados));
insert into t.memo (k, v) values ('ms-1', t.como('postgres', null, null, $q$ select t.cronometro(t.id('vol-u777'))::text $q$));
insert into t.memo (k, v) values ('ms-2', t.como('postgres', null, null, $q$ select t.cronometro(t.id('vol-u1500'))::text $q$));

select t.anota('P14', 'a tabela de teste tem mais de 300 mil linhas', v::int >= 300000, v || ' linhas') from t.memo where k = 'volume';
select t.anota('P14', 'anonimizar uma conta no volume de 3 anos leva menos de 1 segundo',
  (select bool_and(v ~ '^[0-9.]+$' and v::numeric < 1000) from t.memo where k in ('ms-1', 'ms-2')),
  (select string_agg(v || ' ms', ' e ' order by k) from t.memo where k in ('ms-1', 'ms-2')));
select t.confere('P14', 'no volume, a conta ficou mesmo anonimizada (150 linhas, fora das viagens dos outros, 0 e-mails em convite)', $$
  select (select count(*) from public.guiaxpert_dados where user_id = t.id('vol-u777') and dados = '{"anonimizado": true}'::jsonb and apagado) = 150
     and (select count(*) from public.guiaxpert_membros where user_id = t.id('vol-u777')) = 0
     and (select count(*) from public.guiaxpert_membros where dono = t.id('vol-u777') and papel <> 've') = 0
     and (select count(*) from public.guiaxpert_convites where (dono = t.id('vol-u777') or lower(email) = 'vol777@teste.example') and email is not null) = 0
     and (select count(*) from public.guiaxpert_diag_voz where usuario = t.id('vol-u777')) = 0 $$);
