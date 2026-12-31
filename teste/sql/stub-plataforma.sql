-- =====================================================================
-- teste/sql/stub-plataforma.sql — LOCAL TEST DATABASE ONLY. Never run on Supabase.
-- Minimal stand-in for what Supabase and the SolverONE platform already provide, so the
-- GuiaXpert SQL files can be loaded and tested on a throwaway local Postgres.
-- Nothing here is a copy of production data: only fake structure.
-- =====================================================================
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema extensions;
create extension pgcrypto schema extensions;
create schema auth;
grant usage on schema auth, extensions, public to anon, authenticated, service_role;
-- worst case on purpose: as in an old Supabase project, a new function is open to visitors and logged-in people
-- unless the file that creates it takes that away. A file that forgets the revoke fails here.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb default '{}',
  raw_app_meta_data jsonb default '{}',
  email_confirmed_at timestamptz default now(),
  created_at timestamptz default now()
);

-- who is "logged in" comes from two settings the tests set before each step
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;

-- platform tables the GuiaXpert files only reference
create table public.equipe (user_id uuid primary key references auth.users (id), papel text not null default 'suporte');
create table public.assinaturas (user_id uuid primary key references auth.users (id), plano text not null default 'membro', status text not null default 'ativa');
create table public.acesso_log (id bigint generated always as identity primary key, quando timestamptz default now(),
  quem uuid, email text, acao text, antes jsonb, depois jsonb, motivo text);

-- platform contract C8: the list of apps, with the same checks the live table has (read on 30/Dec/2026)
create table public.sol_apps (
  codigo text primary key check (codigo ~ '^[a-z0-9-]{2,40}$'),
  nome text not null check (length(nome) between 1 and 80),
  prefixo text unique check (prefixo is null or prefixo ~ '^[a-z][a-z0-9]{1,15}$'),
  repo text,
  funcao_anonimizar text check (funcao_anonimizar is null or funcao_anonimizar ~ '^(public\.)?[a-z_][a-z0-9_]{2,62}$'),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  suite text,
  acesso text not null default 'web' check (acesso in ('web', 'instalado', 'nuvem')),
  retorno_dimensoes jsonb not null default '[]'
);
insert into public.sol_apps (codigo, nome, prefixo, repo, funcao_anonimizar) values
  ('aa-outro', 'Outro app (teste)', 'outro', 'outro', 'outro_anonimizar');
create function public.outro_anonimizar(p_uid uuid) returns jsonb language sql as $$ select '{"app":"aa-outro"}'::jsonb $$;

-- stand-in for the platform's admin_anonimizar_usuario, C8 part only: calls every registered function,
-- in code order, inside the caller's transaction (all or nothing). Same lookup the live function does.
create function public.plataforma_anonimizar_teste(p_uid uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare a record; v_apps text[] := '{}';
begin
  for a in select x.codigo, pg_catalog.regexp_replace(x.funcao_anonimizar, '^public\.', '') as funcao
             from public.sol_apps x where x.funcao_anonimizar is not null order by x.codigo loop
    if pg_catalog.to_regprocedure(pg_catalog.format('public.%I(uuid)', a.funcao)) is null then
      raise exception 'App %: a função public.%(uuid) registrada para anonimizar não existe.', a.codigo, a.funcao;
    end if;
    execute pg_catalog.format('select public.%I($1)', a.funcao) using p_uid;
    v_apps := pg_catalog.array_append(v_apps, a.codigo);
  end loop;
  return v_apps;
end $$;

-- exists in the live database, but its SQL file is missing from this repository (columns read on 30/Dec/2026)
create table public.guiaxpert_diag_voz (
  id bigint generated always as identity primary key,
  criado timestamptz not null default now(),
  usuario uuid, versao text, ua text, dados jsonb
);
alter table public.guiaxpert_diag_voz enable row level security;
