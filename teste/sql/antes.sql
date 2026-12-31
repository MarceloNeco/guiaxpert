-- =====================================================================
-- teste/sql/antes.sql — LOCAL TEST DATABASE ONLY. Never run on Supabase.
-- Test helpers (schema t) and made-up data, loaded BEFORE the change is applied, so the change meets a
-- database that already has rows (as the live one does). Every name and e-mail here is invented.
-- =====================================================================
create schema t;
grant usage on schema t to public;

create table t.resultado (n int generated always as identity primary key, criterio text not null, nome text not null,
  passou boolean not null, detalhe text);
create table t.memo (k text primary key, v text);

create function t.anota(p_criterio text, p_nome text, p_passou boolean, p_detalhe text default null) returns void
language sql as $$ insert into t.resultado (criterio, nome, passou, detalhe) values (p_criterio, p_nome, coalesce(p_passou, false), p_detalhe) $$;

-- one check = one query that must answer true. An error counts as a failure, with the error as the detail.
create function t.confere(p_criterio text, p_nome text, p_sql text) returns void language plpgsql as $$
declare v boolean;
begin
  execute p_sql into v;
  perform t.anota(p_criterio, p_nome, coalesce(v, false), case when v is null then 'a consulta não respondeu' end);
exception when others then
  perform t.anota(p_criterio, p_nome, false, sqlstate || ': ' || sqlerrm);
end $$;

-- runs p_sql as a database role, logged in as p_uid (null = nobody). Answers the first value as text
-- ('ok' when there is none) or 'ERRO <code>' when the database refuses.
create function t.como(p_papel text, p_uid uuid, p_email text, p_sql text) returns text language plpgsql as $$
declare v text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims',
    case when p_uid is null then '' else json_build_object('sub', p_uid, 'email', p_email)::text end, true);
  begin
    perform set_config('role', p_papel, true);
    if p_sql ~* '^\s*select\M' then execute p_sql into v; else execute p_sql; end if;
    perform set_config('role', 'none', true);
  exception when others then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '', true);
    return 'ERRO ' || sqlstate;
  end;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  return coalesce(v, 'ok');
end $$;

create function t.id(p_nome text) returns uuid language sql immutable as $$ select md5('gx-teste-' || p_nome)::uuid $$;
create function t.a() returns uuid language sql immutable as $$ select 'aaaaaaaa-0000-4000-8000-000000000001'::uuid $$; -- Ana: owner, anonymized last
create function t.b() returns uuid language sql immutable as $$ select 'bbbbbbbb-0000-4000-8000-000000000002'::uuid $$; -- Bia: guest, anonymized first
create function t.c() returns uuid language sql immutable as $$ select 'cccccccc-0000-4000-8000-000000000003'::uuid $$; -- Caio: never anonymized (control)
create function t.d() returns uuid language sql immutable as $$ select 'dddddddd-0000-4000-8000-000000000004'::uuid $$; -- Davi: guest of Caio (control)
create function t.e() returns uuid language sql immutable as $$ select 'eeeeeeee-0000-4000-8000-000000000005'::uuid $$; -- Eva: owner in the "nothing broke" walk
create function t.f() returns uuid language sql immutable as $$ select 'ffffffff-0000-4000-8000-000000000006'::uuid $$; -- Fabio: guest in that walk
create function t.i() returns uuid language sql immutable as $$ select '22222222-0000-4000-8000-000000000008'::uuid $$; -- Ivo: owner, anonymized BEFORE his guest
create function t.j() returns uuid language sql immutable as $$ select '33333333-0000-4000-8000-000000000009'::uuid $$; -- Julia: Ivo's guest, anonymized after him
create function t.k() returns uuid language sql immutable as $$ select '44444444-0000-4000-8000-00000000000a'::uuid $$; -- Karla: owner in the race test
create function t.l() returns uuid language sql immutable as $$ select '55555555-0000-4000-8000-00000000000b'::uuid $$; -- Leo: guest who writes during the race
create function t.h() returns uuid language sql immutable as $$ select '11111111-0000-4000-8000-000000000007'::uuid $$; -- Hugo: account with no data
create function t.n() returns uuid language sql immutable as $$ select '99999999-0000-4000-8000-000000000009'::uuid $$; -- nobody: no such account

-- fingerprint of everything the app keeps (to prove "nothing changed")
create function t.impressao() returns text language sql as $$
  select md5(coalesce(string_agg(x, E'\n' order by x), '')) from (
    select 'dados ' || row_to_json(r)::text as x from public.guiaxpert_dados r
    union all select 'membros ' || row_to_json(r)::text from public.guiaxpert_membros r
    union all select 'convites ' || row_to_json(r)::text from public.guiaxpert_convites r
    union all select 'segredo ' || row_to_json(r)::text from public.guiaxpert_viagem_segredo r
    union all select 'digital ' || row_to_json(r)::text from public.digital_credenciais r
    union all select 'desafio ' || row_to_json(r)::text from public.digital_desafios r
    union all select 'confirma ' || row_to_json(r)::text from public.confirmacao_recente r
    union all select 'cofre ' || row_to_json(r)::text from public.cofre_segredo r
    union all select 'cofreuso ' || row_to_json(r)::text from public.cofre_segredo_uso r
    union all select 'voz ' || row_to_json(r)::text from public.guiaxpert_diag_voz r
    union all select 'acesso ' || row_to_json(r)::text from public.acessos_app r
    union all select 'ia ' || row_to_json(r)::text from public.ia_uso r
    union all select 'voo ' || row_to_json(r)::text from public.guiaxpert_voo_uso r
    union all select 'apps ' || row_to_json(r)::text from public.sol_apps r
  ) y $$;
-- fingerprint of one account's rows in guiaxpert_dados
create function t.impressao_de(p_uid uuid) returns text language sql as $$
  select md5(coalesce(string_agg(row_to_json(r)::text, E'\n' order by r.loja, r.id), '')) from public.guiaxpert_dados r where r.user_id = p_uid $$;

-- ---------------------------------------------------------------- accounts
insert into auth.users (id, email) values
  (t.a(), 'ana@teste.example'), (t.b(), 'bia@teste.example'), (t.c(), 'caio@teste.example'), (t.d(), 'davi@teste.example'),
  (t.e(), 'eva@teste.example'), (t.f(), 'fabio@teste.example'), (t.h(), 'hugo@teste.example'),
  (t.i(), 'ivo@teste.example'), (t.j(), 'julia@teste.example'), (t.k(), 'karla@teste.example'), (t.l(), 'leo@teste.example');

-- ---------------------------------------------------------------- what each one keeps (the word "Segredo" marks personal text)
insert into public.guiaxpert_dados (user_id, loja, id, viagem_id, dados, atualizado_em, versao) values
  (t.a(), 'pessoas',  t.id('a-pessoa'),  null,              '{"nome": "Ana Segredo", "nascimento": "1980-01-02"}',            now() - interval '3 days', 3),
  (t.a(), 'viagens',  t.id('a-viagem'),  t.id('a-viagem'),  '{"nome": "Ferias Segredo"}',                                     now() - interval '3 days', 2),
  (t.a(), 'roteiros', t.id('a-roteiro'), t.id('a-viagem'),  '{"dias": [{"titulo": "Praia Segredo"}]}',                        now() - interval '2 days', 5),
  (t.a(), 'reservas', t.id('a-reserva'), t.id('a-viagem'),  '{"agenda": {"titulo": "Hotel Segredo"}, "cifrado": "abc"}',      now() - interval '2 days', 1),
  (t.a(), 'lugares',  t.id('a-lugar'),   t.id('a-viagem'),  '{"nome": "Casa Segredo"}',                                       now() - interval '2 days', 1),
  (t.b(), 'pessoas',  t.id('b-pessoa'),  null,              '{"nome": "Bia Segredo"}',                                        now() - interval '3 days', 1),
  (t.b(), 'viagens',  t.id('b-viagem'),  t.id('b-viagem'),  '{"nome": "Viagem Segredo da Bia"}',                              now() - interval '3 days', 1),
  (t.b(), 'roteiros', t.id('b-roteiro'), t.id('b-viagem'),  '{"dias": [{"titulo": "Serra Segredo"}]}',                        now() - interval '3 days', 1),
  -- Bia, as a guest, added these to trips that belong to someone else:
  (t.b(), 'roteiros', t.id('b-roteiro-na-viagem-da-ana'),  t.id('a-viagem'), '{"dias": [{"titulo": "Dia que a Bia montou"}]}', now() - interval '1 day', 4),
  (t.b(), 'lugares',  t.id('b-lugar-na-viagem-do-caio'),   t.id('c-viagem'), '{"nome": "Lugar que a Bia achou"}',              now() - interval '1 day', 2),
  (t.b(), 'reservas', t.id('b-reserva-na-viagem-da-ana'),  t.id('a-viagem'), '{"cifrado": "Reserva Segredo da Bia"}',          now() - interval '1 day', 1),
  (t.c(), 'pessoas',  t.id('c-pessoa'),  null,              '{"nome": "Caio Fica"}',                                          now() - interval '3 days', 1),
  -- an old row that still carries the food and allergy field (must be cleaned when the change is applied):
  (t.c(), 'pessoas',  t.id('c-pessoa-antiga'), null,        '{"nome": "Linha Antiga", "idade": 9, "restricoes": ["amendoim"]}', now() - interval '9 days', 1),
  (t.c(), 'viagens',  t.id('c-viagem'),  t.id('c-viagem'),  '{"nome": "Viagem do Caio"}',                                     now() - interval '3 days', 1),
  (t.c(), 'roteiros', t.id('c-roteiro'), t.id('c-viagem'),  '{"dias": [{"titulo": "Dia do Caio"}]}',                          now() - interval '3 days', 1),
  -- more of what Bia left in trips of others:
  (t.b(), 'favoritos', t.id('b-favorito-na-viagem-da-ana'), t.id('a-viagem'), '{"nome": "Favorito que a Bia marcou"}',       now() - interval '1 day', 1),
  (t.b(), 'lugares',  t.id('b-lugar-em-viagem-apagada'),   t.id('c-viagem-apagada'), '{"nome": "Lugar Segredo em viagem apagada"}', now() - interval '1 day', 1),
  (t.b(), 'lugares',  t.id('b-lugar-em-viagem-alheia'),    t.id('d-viagem'), '{"nome": "Lugar Segredo apontado para viagem alheia"}', now() - interval '1 day', 1),
  -- what the guest Davi (never anonymized) put in Ana's trip:
  (t.d(), 'lugares',  t.id('d-lugar-na-viagem-da-ana'),    t.id('a-viagem'), '{"nome": "Casa da avo da Ana, Rua Segredo 123"}', now() - interval '1 day', 2),
  (t.d(), 'reservas', t.id('d-reserva-na-viagem-da-ana'),  t.id('a-viagem'), '{"cifrado": "passagem do Davi"}',                 now() - interval '1 day', 1),
  (t.d(), 'viagens',  t.id('d-viagem'), t.id('d-viagem'),  '{"nome": "Viagem do Davi"}',                                        now() - interval '3 days', 1),
  -- reverse order (owner first), and the race test:
  (t.i(), 'viagens',  t.id('i-viagem'),  t.id('i-viagem'), '{"nome": "Viagem Segredo do Ivo"}',                                 now() - interval '3 days', 1),
  (t.j(), 'pessoas',  t.id('j-pessoa'),  null,             '{"nome": "Julia Segredo"}',                                         now() - interval '3 days', 1),
  (t.j(), 'roteiros', t.id('j-roteiro-na-viagem-do-ivo'), t.id('i-viagem'), '{"dias": [{"titulo": "Dia Segredo que a Julia montou"}]}', now() - interval '1 day', 1),
  (t.k(), 'viagens',  t.id('k-viagem'),  t.id('k-viagem'), '{"nome": "Viagem Segredo da Karla"}',                               now() - interval '3 days', 1),
  (t.k(), 'roteiros', t.id('k-roteiro'), t.id('k-viagem'), '{"dias": [{"titulo": "Dia Segredo da Karla"}]}',                  now() - interval '3 days', 1);
-- a trip Caio deleted in the app (soft delete): nothing is handed over to it
insert into public.guiaxpert_dados (user_id, loja, id, viagem_id, dados, atualizado_em, versao, apagado) values
  (t.c(), 'viagens', t.id('c-viagem-apagada'), t.id('c-viagem-apagada'), '{"nome": "Viagem que o Caio apagou"}', now() - interval '5 days', 2, true);

insert into public.guiaxpert_membros (viagem_id, user_id, papel, dono) values
  (t.id('a-viagem'), t.b(), 'edita', t.a()),   -- Bia in Ana's trip
  (t.id('c-viagem'), t.b(), 've',    t.c()),   -- Bia in Caio's trip
  (t.id('b-viagem'), t.c(), 've',    t.b()),   -- Caio in Bia's trip
  (t.id('c-viagem'), t.d(), 've',    t.c()),   -- Davi in Caio's trip (control: must stay)
  (t.id('a-viagem'), t.d(), 'edita', t.a()),
  (t.id('c-viagem-apagada'), t.b(), 'edita', t.c()),   -- Bia was in the trip Caio deleted
  (t.id('i-viagem'), t.j(), 'edita', t.i()),           -- Julia edits Ivo's trip
  (t.id('k-viagem'), t.l(), 'edita', t.k());           -- Leo edits Karla's trip   -- Davi edits Ana's trip (becomes "only sees" when Ana is anonymized)

insert into public.guiaxpert_convites (id, viagem_id, dono, token_hash, papel, valido_ate, usos_max, email, codigo_hash) values
  (t.id('a-convite-email'), t.id('a-viagem'), t.a(), 'hash-a-email', 'edita', now() + interval '10 days', 1, 'bia@teste.example',  'hash-codigo-a'),
  (t.id('a-convite-link'),  t.id('a-viagem'), t.a(), 'hash-a-link',  've',    now() + interval '10 days', 5, null,                 null),
  (t.id('c-convite-bia'),   t.id('c-viagem'), t.c(), 'hash-c-bia',   've',    now() + interval '10 days', 1, 'Bia@Teste.Example',  'hash-codigo-c'),
  (t.id('c-convite-outro'), t.id('c-viagem'), t.c(), 'hash-c-outro', 've',    now() + interval '10 days', 1, 'zeca@teste.example', 'hash-codigo-z'),
  (t.id('b-convite'),       t.id('b-viagem'), t.b(), 'hash-b',       've',    now() + interval '10 days', 1, 'caio@teste.example', 'hash-codigo-b');

insert into public.guiaxpert_viagem_segredo (viagem_id, segredo) values
  (t.id('a-viagem'), 'chave-a'), (t.id('b-viagem'), 'chave-b'), (t.id('c-viagem'), 'chave-c');

insert into public.digital_credenciais (id, user_id, chave_publica, nome) values
  ('cred-a', t.a(), 'pk-a', 'Celular Segredo da Ana'), ('cred-c', t.c(), 'pk-c', 'Celular do Caio');
insert into public.digital_desafios (user_id, tipo, desafio, expira) values (t.a(), 'entrar', 'desafio-a', now() + interval '5 minutes');
insert into public.confirmacao_recente (user_id, ate, como) values (t.a(), now() + interval '5 minutes', 'digital');
insert into public.cofre_segredo (user_id, segredo) values (t.a(), 'metade-a'), (t.c(), 'metade-c');
insert into public.cofre_segredo_uso (user_id) values (t.a()), (t.a());

insert into public.guiaxpert_diag_voz (usuario, versao, ua, dados) values
  (t.a(), '1.6.20', 'Navegador Segredo da Ana', '{"frase": "Segredo"}'),
  (t.a(), '1.6.20', 'Navegador Segredo da Ana', '{"frase": "Segredo 2"}'),
  (t.c(), '1.6.20', 'Navegador do Caio',        '{"frase": "fica"}');

insert into public.acessos_app (user_id, app, origem, valida_ate) values
  (t.a(), 'guiaxpert', 'manual', now() + interval '30 days'),
  (t.a(), 'outro-app', 'manual', now() + interval '30 days'),
  (t.b(), 'guiaxpert', 'manual', now() + interval '30 days'),
  (t.c(), 'guiaxpert', 'manual', now() + interval '30 days');
insert into public.ia_uso (user_id, app, dia, chamadas) values (t.a(), 'guiaxpert', current_date, 3);
insert into public.guiaxpert_voo_uso (user_id, dia, n) values (t.a(), current_date, 2);
