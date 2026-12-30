-- =====================================================================
-- Undoes supabase/2026-12-30-privacidade-contrato.sql
-- SÓ RODE COM O "PODE" DO DONO. Rodar de novo não estraga nada.
--
-- What it undoes: the registration in sol_apps (the row stays, without the function), the function and the
-- check on the store "pessoas".
-- What it does NOT undo:
--   - an anonymization that already ran (the content is gone for good);
--   - the links to the account, which stay as "refuse": going back to "delete in cascade" would break the
--     platform rule "accounts are never deleted";
--   - the cleaning of old rows that carried the food and allergy field.
-- Order matters: the platform refuses to anonymize anyone while sol_apps points to a function that is gone.
-- =====================================================================
begin;
update public.sol_apps set funcao_anonimizar = null, atualizado_em = now()
 where codigo = 'guiaxpert' and funcao_anonimizar is not null;
drop function if exists public.guiaxpert_anonimizar(uuid);
alter table public.guiaxpert_dados drop constraint if exists guiaxpert_dados_sem_saude;
commit;
