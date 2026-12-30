-- =====================================================================
-- teste/sql/igualar-ao-banco.sql — LOCAL TEST DATABASE ONLY. Never run on Supabase.
-- The live database is ahead of the SQL files in this repository in one point that matters here
-- (structure read on 30/Dec/2026): the list of stores also accepts 'reservas' and 'cofre'.
-- =====================================================================
alter table public.guiaxpert_dados drop constraint if exists guiaxpert_dados_loja_check;
alter table public.guiaxpert_dados add constraint guiaxpert_dados_loja_check
  check (loja = any (array['pessoas', 'viagens', 'roteiros', 'favoritos', 'lugares', 'reservas', 'cofre']));
