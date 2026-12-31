-- =====================================================================
-- teste/sql/teste-privacidade.sql — LOCAL TEST DATABASE ONLY. Never run on Supabase.
-- One block per acceptance criterion of docs/specs/2026-12-30-privacidade-contrato-da-plataforma.md.
-- Run by teste/sql/rodar.sh, after antes.sql and after the change was applied (twice).
-- P12 and half of P13 are checked by rodar.sh itself (they compare before and after).
-- =====================================================================
\set QUIET 1
set client_min_messages = warning;

-- ============ P1: the app is on the platform's list, with its function
select t.confere('P1', 'guiaxpert está na lista de apps com a função certa', $$
  select count(*) = 1 from public.sol_apps where codigo = 'guiaxpert' and prefixo = 'guiaxpert'
     and funcao_anonimizar = 'guiaxpert_anonimizar' and ativo $$);
select t.confere('P1', 'a função guiaxpert_anonimizar(uuid) existe', $$
  select to_regprocedure('public.guiaxpert_anonimizar(uuid)') is not null $$);
select t.confere('P1', 'a função roda com o caminho de busca vazio e como dona', $$
  select p.prosecdef and array_to_string(p.proconfig, ',') ~ 'search_path=("")?$'
    from pg_proc p where p.oid = to_regprocedure('public.guiaxpert_anonimizar(uuid)') $$);
select t.confere('P1', 'não pode: a linha do outro app continua igual', $$
  select count(*) = 1 from public.sol_apps where codigo = 'aa-outro' and nome = 'Outro app (teste)'
     and prefixo = 'outro' and funcao_anonimizar = 'outro_anonimizar' and atualizado_em = criado_em $$);

-- ============ P13 (second half): the app still works for who is logged in
select t.confere('P13', 'dona cria a viagem pela conta dela', $$
  select t.como('authenticated', t.e(), 'eva@teste.example', $q$
    insert into public.guiaxpert_dados (loja, id, viagem_id, dados, atualizado_em)
    values ('viagens', t.id('e-viagem'), t.id('e-viagem'), '{"nome": "Viagem da Eva"}', now()) $q$) = 'ok' $$);
insert into t.memo (k, v) values ('convite', t.como('authenticated', t.e(), 'eva@teste.example',
  $q$ select public.guiaxpert_criar_convite(t.id('e-viagem'), 'edita', 7) $q$));
select t.confere('P13', 'dona cria o convite', $$ select length(v) = 24 from t.memo where k = 'convite' $$);
select t.confere('P13', 'convidado aceita o convite', $$
  select t.como('authenticated', t.f(), 'fabio@teste.example',
    format('select viagem_id::text from public.guiaxpert_aceitar_convite(%L, null)', (select v from t.memo where k = 'convite')))
    = t.id('e-viagem')::text $$);
select t.confere('P13', 'convidado enxerga a viagem com o papel certo', $$
  select t.como('authenticated', t.f(), 'fabio@teste.example',
    $q$ select papel from public.guiaxpert_viagens_acesso() where viagem_id = t.id('e-viagem') $q$) = 'edita' $$);
select t.confere('P13', 'convidado que edita acrescenta um dia ao roteiro', $$
  select t.como('authenticated', t.f(), 'fabio@teste.example', $q$
    insert into public.guiaxpert_dados (loja, id, viagem_id, dados, atualizado_em)
    values ('roteiros', t.id('f-roteiro'), t.id('e-viagem'), '{"dias": []}', now()) $q$) = 'ok' $$);
select t.confere('P13', 'convidado sai da viagem e deixa de enxergá-la', $$
  select t.como('authenticated', t.f(), 'fabio@teste.example', $q$ select public.guiaxpert_sair_viagem(t.id('e-viagem')) $q$) = 'ok'
     and t.como('authenticated', t.f(), 'fabio@teste.example',
           $q$ select count(*)::text from public.guiaxpert_viagens_acesso() where viagem_id = t.id('e-viagem') $q$) = '0' $$);
select t.confere('P13', 'não pode: uma conta continua sem enxergar os dados de outra', $$
  select t.como('authenticated', t.f(), 'fabio@teste.example',
    $q$ select count(*)::text from public.guiaxpert_dados where user_id = t.a() $q$) = '0' $$);
select t.confere('P13', 'não pode: visitante continua sem ler a tabela', $$
  select t.como('anon', null, null, $q$ select count(*)::text from public.guiaxpert_dados $q$) = 'ERRO 42501' $$);

-- ============ P8: only the platform calls the function
insert into t.memo (k, v) values ('p8-antes', t.impressao());
select t.confere('P8', 'visitante é recusado', $$
  select t.como('anon', null, null, $q$ select public.guiaxpert_anonimizar(t.c()) $q$) = 'ERRO 42501' $$);
select t.confere('P8', 'pessoa logada é recusada (inclusive para a própria conta)', $$
  select t.como('authenticated', t.f(), 'fabio@teste.example', $q$ select public.guiaxpert_anonimizar(t.c()) $q$) = 'ERRO 42501'
     and t.como('authenticated', t.c(), 'caio@teste.example', $q$ select public.guiaxpert_anonimizar(t.c()) $q$) = 'ERRO 42501' $$);
select t.confere('P8', 'o serviço da plataforma consegue chamar', $$
  select t.como('service_role', null, null, $q$ select public.guiaxpert_anonimizar(t.n())::text $q$) like '{%' $$);
select t.confere('P8', 'não pode: nada mudou depois das tentativas recusadas', $$
  select t.impressao() = (select v from t.memo where k = 'p8-antes') $$);

-- ============ P7 (first half): nobody and empty request
select t.confere('P7', 'conta que não existe devolve só zeros', $$
  select r ->> 'app' = 'guiaxpert'
     and not exists (select 1 from jsonb_each_text(r) x where x.key <> 'app' and x.value <> '0')
     and (select count(*) from jsonb_object_keys(r)) >= 5
    from (select public.guiaxpert_anonimizar(t.n()) as r) y $$);
select t.confere('P7', 'conta que não existe não muda nada', $$
  select t.impressao() = (select v from t.memo where k = 'p8-antes') $$);
select t.confere('P7', 'pedido vazio é recusado', $$
  select t.como('postgres', null, null, $q$ select public.guiaxpert_anonimizar(null) $q$) = 'ERRO 22004' $$);

-- ============ P9: all or nothing (another app fails after GuiaXpert already cleaned)
create function public.zz_quebra_anonimizar(p_uid uuid) returns jsonb language plpgsql as $$
begin
  raise exception 'falha de propósito; linhas que o guiaxpert já tinha limpado: %',
    (select count(*) from public.guiaxpert_dados d where d.user_id = p_uid and d.dados = '{"anonimizado": true}'::jsonb);
end $$;
insert into public.sol_apps (codigo, nome, prefixo, repo, funcao_anonimizar)
  values ('zz-quebra', 'App que falha (teste)', 'zzquebra', 'teste', 'zz_quebra_anonimizar');
create function t.tudo_ou_nada() returns text language plpgsql as $$
declare v_antes text := t.impressao(); v_erro text;
begin
  begin
    perform public.plataforma_anonimizar_teste(t.a());
    return 'a plataforma não falhou';
  exception when others then v_erro := sqlerrm;
  end;
  if v_erro !~ 'já tinha limpado: [1-9]' then return 'o guiaxpert não rodou antes da falha: ' || v_erro; end if;
  if t.impressao() <> v_antes then return 'sobrou mudança depois da falha'; end if;
  return 'ok';
end $$;
insert into t.memo (k, v) values ('p9', t.tudo_ou_nada());
select t.anota('P9', 'outro app falha depois do GuiaXpert: os dados do GuiaXpert voltam inteiros', v = 'ok', nullif(v, 'ok')) from t.memo where k = 'p9';
delete from public.sol_apps where codigo = 'zz-quebra';
drop function public.zz_quebra_anonimizar(uuid);

-- ============ P4: a guest is anonymized (Bia)
create table t.antes as select loja, id, user_id, versao, recebido_em, atualizado_em, dados from public.guiaxpert_dados;
insert into t.memo (k, v) values ('a-antes', t.impressao_de(t.a())), ('c-antes', t.impressao_de(t.c())),
  ('convites-antes', (select count(*)::text from public.guiaxpert_convites)),
  ('voz-antes', (select count(*)::text from public.guiaxpert_diag_voz));
insert into t.memo (k, v) values ('retorno-b', t.como('postgres', null, null, $q$ select public.guiaxpert_anonimizar(t.b())::text $q$));

select t.confere('P4', 'o resumo devolvido conta o que foi feito', $$
  select (v::jsonb) ->> 'app' = 'guiaxpert' and (v::jsonb) ->> 'dados' = '6' and (v::jsonb) ->> 'entregues' = '3'
    from t.memo where k = 'retorno-b' $$);
select t.confere('P4', 'a convidada sai das viagens dos outros', $$
  select count(*) = 0 from public.guiaxpert_membros where user_id = t.b() $$);
select t.confere('P4', 'convite endereçado ao e-mail dela fica sem e-mail, sem código e vencido', $$
  select count(*) = 2 from public.guiaxpert_convites
   where id in (t.id('a-convite-email'), t.id('c-convite-bia')) and email is null and codigo_hash is null and valido_ate <= now() $$);
select t.confere('P4', 'o que é dela (pessoa, viagem, roteiro, reserva) fica anonimizado', $$
  select count(*) = 4 from public.guiaxpert_dados
   where id in (t.id('b-pessoa'), t.id('b-viagem'), t.id('b-roteiro'), t.id('b-reserva-na-viagem-da-ana'))
     and user_id = t.b() and dados = '{"anonimizado": true}'::jsonb and apagado $$);
select t.confere('P4', 'roteiro, lugar e favorito que ela pôs na viagem de outro passam a ser do dono da viagem, com o mesmo conteúdo', $$
  select count(*) = 3 from public.guiaxpert_dados d join t.antes o on o.loja = d.loja and o.id = d.id
   where ((d.id in (t.id('b-roteiro-na-viagem-da-ana'), t.id('b-favorito-na-viagem-da-ana')) and d.user_id = t.a())
       or (d.id = t.id('b-lugar-na-viagem-do-caio') and d.user_id = t.c()))
     and d.dados = o.dados and not d.apagado and d.recebido_em > o.recebido_em $$);
select t.confere('P4', 'não pode: os dados que a dona já tinha continuam iguais', $$
  select md5(coalesce(string_agg(row_to_json(r)::text, E'\n' order by r.loja, r.id), '')) = (select v from t.memo where k = 'a-antes')
    from public.guiaxpert_dados r where r.user_id = t.a()
     and r.id not in (t.id('b-roteiro-na-viagem-da-ana'), t.id('b-favorito-na-viagem-da-ana')) $$);
select t.confere('P4', 'nada é entregue a uma viagem que o dono já apagou: a linha fica dela e é anonimizada', $$
  select count(*) = 1 from public.guiaxpert_dados
   where id = t.id('b-lugar-em-viagem-apagada') and user_id = t.b() and dados = '{"anonimizado": true}'::jsonb and apagado $$);
select t.confere('P4', 'não pode: empurrar linha para a viagem de quem nunca a convidou', $$
  select count(*) = 1 from public.guiaxpert_dados
   where id = t.id('b-lugar-em-viagem-alheia') and user_id = t.b() and dados = '{"anonimizado": true}'::jsonb and apagado $$);
select t.confere('P4', 'não pode: convites de outras pessoas para outros e-mails continuam valendo', $$
  select count(*) = 2 from public.guiaxpert_convites
   where (id = t.id('c-convite-outro') and email = 'zeca@teste.example' and codigo_hash is not null and valido_ate > now())
      or (id = t.id('a-convite-link') and valido_ate > now()) $$);
select t.confere('P4', 'não pode: sobrar a palavra marcada em linha da convidada', $$
  select count(*) = 0 from public.guiaxpert_dados where user_id = t.b() and dados::text like '%Segredo%' $$);
select t.confere('P3', 'convidada que também era dona: o convidado dela fica só para ver e o convite dela vence', $$
  select (select count(*) from public.guiaxpert_membros where dono = t.b() and user_id = t.c() and papel = 've') = 1
     and (select count(*) from public.guiaxpert_membros where dono = t.b()) = 1
     and (select count(*) from public.guiaxpert_convites where id = t.id('b-convite') and email is null and codigo_hash is null and valido_ate <= now()) = 1 $$);
select t.confere('P5', 'o acesso da convidada ao guiaxpert vence', $$
  select count(*) = 1 from public.acessos_app where user_id = t.b() and app = 'guiaxpert' and valida_ate <= now() $$);

-- ============ P2, P3, P5, P6: an owner is anonymized, through the platform (Ana)
insert into t.memo (k, v) values ('apps-a', t.como('postgres', null, null, $q$ select array_to_string(public.plataforma_anonimizar_teste(t.a()), ',') $q$));
select t.confere('P1', 'a plataforma chamou o guiaxpert junto com os outros apps', $$
  select v = 'aa-outro,guiaxpert' from t.memo where k = 'apps-a' $$);

select t.confere('P2', 'toda linha da dona fica anonimizada e marcada como apagada', $$
  select count(*) = 7 and bool_and(dados = '{"anonimizado": true}'::jsonb and apagado) from public.guiaxpert_dados where user_id = t.a() $$);
select t.confere('P2', 'versão maior, hora nova do servidor e hora nova do registro (os outros aparelhos recebem o apagamento)', $$
  select bool_and(d.versao > o.versao and d.recebido_em > o.recebido_em and d.atualizado_em > o.atualizado_em)
    from public.guiaxpert_dados d join t.antes o on o.loja = d.loja and o.id = d.id where d.user_id = t.a() $$);
select t.confere('P2', 'não pode: sobrar nome ou texto da dona', $$
  select count(*) = 0 from public.guiaxpert_dados where user_id = t.a() and dados::text ~ '(Segredo|Bia montou)' $$);
select t.confere('P2', 'não pode: mexer em linha de outro dono', $$
  select md5(coalesce(string_agg(row_to_json(r)::text, E'\n' order by r.loja, r.id), '')) = (select v from t.memo where k = 'c-antes')
    from public.guiaxpert_dados r where r.user_id = t.c() and r.id <> t.id('b-lugar-na-viagem-do-caio') $$);
select t.confere('P2', 'as linhas continuam no banco (nada é excluído)', $$
  select (select count(*) from public.guiaxpert_dados) = (select count(*) from t.antes) $$);

select t.confere('P3', 'os convidados da dona ficam, mas só para ver', $$
  select count(*) = 1 and bool_and(user_id = t.d() and papel = 've') from public.guiaxpert_membros where dono = t.a() $$);
select t.confere('P3', 'o convidado enxerga a viagem, os roteiros, os lugares e os favoritos já apagados, de quem for (a viagem some do celular dele)', $$
  select t.como('authenticated', t.d(), 'davi@teste.example', $q$
    select (count(*) = 9 and count(*) filter (where apagado and dados = '{"anonimizado": true}'::jsonb) = 8
            and bool_and(loja = 'reservas' or (apagado and dados = '{"anonimizado": true}'::jsonb)))::text
      from public.guiaxpert_dados where viagem_id = t.id('a-viagem') $q$) = 'true' $$);
select t.confere('P3', 'o lugar que o convidado pôs na viagem da dona foi apagado com a viagem, com versão e hora novas', $$
  select count(*) = 1 from public.guiaxpert_dados d join t.antes o on o.loja = d.loja and o.id = d.id
   where d.id = t.id('d-lugar-na-viagem-da-ana') and d.user_id = t.d() and d.dados = '{"anonimizado": true}'::jsonb and d.apagado
     and d.versao > o.versao and d.atualizado_em > o.atualizado_em and d.recebido_em > o.recebido_em $$);
select t.confere('P3', 'não pode: sobrar texto de alguém nos roteiros, lugares e favoritos da viagem da dona', $$
  select count(*) = 0 from public.guiaxpert_dados
   where viagem_id = t.id('a-viagem') and loja <> 'reservas' and dados <> '{"anonimizado": true}'::jsonb $$);
select t.confere('P3', 'não pode: apagar a reserva de outra pessoa; ela continua do convidado, igual', $$
  select count(*) = 1 from public.guiaxpert_dados d join t.antes o on o.loja = d.loja and o.id = d.id
   where d.id = t.id('d-reserva-na-viagem-da-ana') and d.user_id = t.d() and d.dados = o.dados and not d.apagado and d.versao = o.versao $$);
select t.confere('P3', 'não pode: mexer no que o convidado tem fora da viagem da dona', $$
  select count(*) = 1 from public.guiaxpert_dados where id = t.id('d-viagem') and user_id = t.d() and dados ->> 'nome' = 'Viagem do Davi' and not apagado $$);
-- the attempt and the check are separate commands on purpose: a check in the same command as the write
-- reads the database as it was before the write and can never fail
insert into t.memo (k, v) values ('p3-regravar', t.como('authenticated', t.d(), 'davi@teste.example', $q$
    update public.guiaxpert_dados set dados = '{"dias": [{"titulo": "voltou"}]}'::jsonb, apagado = false
     where loja = 'roteiros' and viagem_id = t.id('a-viagem') $q$));
select t.confere('P3', 'não pode: convidado regravar o conteúdo da viagem de quem foi anonimizado', $$
  select (select v in ('ok', 'ERRO 42501') from t.memo where k = 'p3-regravar')
     and (select count(*) from public.guiaxpert_dados where viagem_id = t.id('a-viagem') and loja = 'roteiros'
            and (dados <> '{"anonimizado": true}'::jsonb or not apagado)) = 0 $$);
select t.confere('P3', 'não pode: convidado criar linha nova na viagem de quem foi anonimizado', $$
  select t.como('authenticated', t.d(), 'davi@teste.example', $q$
    insert into public.guiaxpert_dados (loja, id, viagem_id, dados, atualizado_em)
    values ('roteiros', t.id('d-tenta'), t.id('a-viagem'), '{"dias": []}', now()) $q$) = 'ERRO 42501' $$);
select t.confere('P3', 'a chave da viagem fica igual (a reserva do convidado continua abrindo em qualquer aparelho)', $$
  select count(*) = 2 from public.guiaxpert_viagem_segredo
   where (viagem_id = t.id('a-viagem') and segredo = 'chave-a') or (viagem_id = t.id('b-viagem') and segredo = 'chave-b') $$);
select t.confere('P3', 'os convites da dona ficam sem e-mail, sem código e vencidos, e as linhas ficam', $$
  select count(*) = 2 and bool_and(email is null and codigo_hash is null and valido_ate <= now())
    from public.guiaxpert_convites where dono = t.a() $$);
select t.confere('P3', 'não pode: sobrar e-mail de convidado em convite da dona ou da convidada', $$
  select count(*) = 0 from public.guiaxpert_convites where dono in (t.a(), t.b()) and email is not null $$);
select t.confere('P3', 'nenhum convite foi excluído', $$
  select count(*)::text = (select v from t.memo where k = 'convites-antes') from public.guiaxpert_convites $$);
select t.confere('P3', 'não pode: mexer na viagem, nos membros e na chave de quem não foi anonimizado', $$
  select (select count(*) from public.guiaxpert_membros where viagem_id = t.id('c-viagem') and user_id = t.d() and papel = 've') = 1
     and (select count(*) from public.guiaxpert_viagem_segredo where viagem_id = t.id('c-viagem')) = 1 $$);

select t.confere('P5', 'digital, desafio, confirmação e segredo do cofre da dona saem', $$
  select (select count(*) from public.digital_credenciais where user_id = t.a()) = 0
     and (select count(*) from public.digital_desafios where user_id = t.a()) = 0
     and (select count(*) from public.confirmacao_recente where user_id = t.a()) = 0
     and (select count(*) from public.cofre_segredo where user_id = t.a()) = 0 $$);
select t.confere('P5', 'o acesso da dona ao guiaxpert vence', $$
  select count(*) = 1 from public.acessos_app where user_id = t.a() and app = 'guiaxpert' and valida_ate <= now() $$);
select t.confere('P5', 'não pode: mexer no acesso a outro app nem no acesso de outra conta', $$
  select (select count(*) from public.acessos_app where user_id = t.a() and app = 'outro-app' and valida_ate > now()) = 1
     and (select count(*) from public.acessos_app where user_id = t.c() and app = 'guiaxpert' and valida_ate > now()) = 1 $$);
select t.confere('P5', 'não pode: apagar contadores de uso', $$
  select (select count(*) from public.ia_uso where user_id = t.a() and chamadas = 3) = 1
     and (select count(*) from public.guiaxpert_voo_uso where user_id = t.a() and n = 2) = 1
     and (select count(*) from public.cofre_segredo_uso where user_id = t.a()) = 2 $$);
select t.confere('P5', 'não pode: mexer na digital e no cofre de outra conta', $$
  select (select count(*) from public.digital_credenciais where user_id = t.c()) = 1
     and (select count(*) from public.cofre_segredo where user_id = t.c()) = 1 $$);

select t.confere('P6', 'diagnósticos de voz ficam sem usuário, sem navegador e sem conteúdo', $$
  select (select count(*) from public.guiaxpert_diag_voz where usuario = t.a()) = 0
     and (select count(*) from public.guiaxpert_diag_voz where usuario is null and ua is null and dados = '{"anonimizado": true}'::jsonb) = 2
     and (select count(*) from public.guiaxpert_diag_voz where row_to_json(guiaxpert_diag_voz)::text like '%Segredo%') = 0 $$);
select t.confere('P6', 'não pode: apagar a linha; e a de outra conta fica igual', $$
  select (select count(*)::text from public.guiaxpert_diag_voz) = (select v from t.memo where k = 'voz-antes')
     and (select count(*) from public.guiaxpert_diag_voz where usuario = t.c() and ua = 'Navegador do Caio') = 1 $$);

-- ============ P4, the other order: the owner is anonymized first, the guest afterwards (Ivo, then Julia)
insert into t.memo (k, v) values ('retorno-i', t.como('postgres', null, null, $q$ select public.guiaxpert_anonimizar(t.i())::text $q$));
select t.confere('P4', 'ordem inversa: o roteiro da convidada some com a viagem do dono e ela fica só para ver', $$
  select (select count(*) from public.guiaxpert_dados where id = t.id('j-roteiro-na-viagem-do-ivo') and user_id = t.j()
            and dados = '{"anonimizado": true}'::jsonb and apagado) = 1
     and (select count(*) from public.guiaxpert_membros where viagem_id = t.id('i-viagem') and user_id = t.j() and papel = 've') = 1
     and (select count(*) from public.guiaxpert_dados where id = t.id('j-pessoa') and dados ->> 'nome' = 'Julia Segredo') = 1 $$);
insert into t.memo (k, v) values ('retorno-j', t.como('postgres', null, null, $q$ select public.guiaxpert_anonimizar(t.j())::text $q$));
select t.confere('P4', 'ordem inversa: depois a convidada é anonimizada, sai da viagem e nada é entregue a um dono já anonimizado', $$
  select (select (v::jsonb) ->> 'entregues' = '0' and (v::jsonb) ->> 'dados' = '1' from t.memo where k = 'retorno-j')
     and (select count(*) from public.guiaxpert_dados where user_id = t.j() and dados = '{"anonimizado": true}'::jsonb and apagado) = 2
     and (select count(*) from public.guiaxpert_dados where user_id = t.i() and dados = '{"anonimizado": true}'::jsonb and apagado) = 1
     and (select count(*) from public.guiaxpert_membros where user_id = t.j()) = 0 $$);

-- ============ P7 (second half): calling again changes nothing
insert into t.memo (k, v) values ('p7-antes', t.impressao());
insert into t.memo (k, v) values ('retorno-a2', t.como('postgres', null, null, $q$ select public.guiaxpert_anonimizar(t.a())::text $q$));
insert into t.memo (k, v) values ('retorno-b2', t.como('postgres', null, null, $q$ select public.guiaxpert_anonimizar(t.b())::text $q$));
select t.confere('P7', 'chamar de novo não dá erro e devolve só zeros', $$
  select count(*) = 2 and bool_and(v like '{%' and not exists (
           select 1 from jsonb_each_text(v::jsonb) x where x.key <> 'app' and x.value <> '0'))
    from t.memo where k in ('retorno-a2', 'retorno-b2') $$);
select t.confere('P7', 'chamar de novo não muda nada (nem a hora do servidor)', $$
  select t.impressao() = (select v from t.memo where k = 'p7-antes') $$);

-- ============ P11: the database refuses food and allergy outside the phone
select t.confere('P11', 'a trava existe e está validada', $$
  select count(*) = 1 from pg_constraint where conname = 'guiaxpert_dados_sem_saude'
     and conrelid = 'public.guiaxpert_dados'::regclass and contype = 'c' and convalidated $$);
select t.confere('P11', 'pessoa com o campo é recusada', $$
  select t.como('authenticated', t.c(), 'caio@teste.example', $q$
    insert into public.guiaxpert_dados (loja, id, dados, atualizado_em)
    values ('pessoas', t.id('p11-a'), '{"nome": "X", "restricoes": ["a"]}', now()) $q$) = 'ERRO 23514' $$);
select t.confere('P11', 'campo escondido dentro de outro é recusado', $$
  select t.como('authenticated', t.c(), 'caio@teste.example', $q$
    insert into public.guiaxpert_dados (loja, id, dados, atualizado_em)
    values ('pessoas', t.id('p11-b'), '{"nome": "X", "saude": {"restricoes": ["a"]}}', now()) $q$) = 'ERRO 23514' $$);
select t.confere('P11', 'campo escondido dentro de uma lista é recusado', $$
  select t.como('authenticated', t.c(), 'caio@teste.example', $q$
    insert into public.guiaxpert_dados (loja, id, dados, atualizado_em)
    values ('pessoas', t.id('p11-c'), '{"nome": "X", "lista": [{"ok": 1}, {"restricoes": "a"}]}', now()) $q$) = 'ERRO 23514' $$);
select t.confere('P11', 'mudar uma pessoa para ganhar o campo (mesmo vazio) é recusado', $$
  select t.como('authenticated', t.c(), 'caio@teste.example', $q$
    update public.guiaxpert_dados set dados = dados || '{"restricoes": []}'::jsonb where loja = 'pessoas' and id = t.id('c-pessoa') $q$) = 'ERRO 23514' $$);
select t.confere('P11', 'a trava vale também para quem tem acesso total ao banco', $$
  select t.como('postgres', null, null, $q$
    insert into public.guiaxpert_dados (user_id, loja, id, dados, atualizado_em)
    values (t.c(), 'pessoas', t.id('p11-d'), '{"restricoes": ["a"]}', now()) $q$) = 'ERRO 23514' $$);
select t.confere('P11', 'pessoa normal entra (inclusive com a palavra no meio de um texto)', $$
  select t.como('authenticated', t.c(), 'caio@teste.example', $q$
    insert into public.guiaxpert_dados (loja, id, dados, atualizado_em)
    values ('pessoas', t.id('p11-e'), '{"nome": "Sem restricoes", "idade": 7}', now()) $q$) = 'ok' $$);
select t.confere('P11', 'não pode: bloquear as outras lojas', $$
  select t.como('authenticated', t.c(), 'caio@teste.example', $q$
    insert into public.guiaxpert_dados (loja, id, viagem_id, dados, atualizado_em)
    values ('lugares', t.id('p11-f'), t.id('c-viagem'), '{"nome": "Restaurante", "restricoes": "sem glúten"}', now()) $q$) = 'ok' $$);
select t.confere('P11', 'linha antiga com o campo foi limpa ao aplicar, sem perder o resto', $$
  select count(*) = 1 from public.guiaxpert_dados
   where id = t.id('c-pessoa-antiga') and dados = '{"nome": "Linha Antiga", "idade": 9}'::jsonb and not apagado $$);

-- ============ P10: no link to the account deletes data in cascade (runs last: it leaves test accounts behind)
select t.confere('P10', 'as 11 ligações com a conta continuam existindo e todas recusam', $$
  select count(*) = 11 and bool_and(k.confdeltype = 'r')
    from pg_constraint k
   where k.contype = 'f' and k.confrelid = 'auth.users'::regclass
     and k.conrelid in ('public.acessos_app'::regclass, 'public.cofre_segredo'::regclass, 'public.cofre_segredo_uso'::regclass,
       'public.confirmacao_recente'::regclass, 'public.digital_credenciais'::regclass, 'public.digital_desafios'::regclass,
       'public.guiaxpert_convites'::regclass, 'public.guiaxpert_dados'::regclass, 'public.guiaxpert_membros'::regclass,
       'public.ia_uso'::regclass) $$);
select t.confere('P10', 'não pode: sobrar ligação em cascata, de qualquer tabela deste app, com a conta', $$
  select count(*) = 0 from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace
   where k.contype = 'f' and k.confrelid = 'auth.users'::regclass and n.nspname = 'public' and k.confdeltype in ('c', 'n', 'd')
     and c.relname ~ '^(guiaxpert_|acessos_app$|codigos_acesso$|cofre_segredo|confirmacao_recente$|digital_|ia_uso$)' $$);

-- one made-up account per link, with one row only in that table; deleting the account must be refused every time
create function t.cascata_por_tabela() returns text language plpgsql as $$
declare c record; v_uid uuid; v_falhas text := '';
begin
  for c in select * from (values
    ('acessos_app.user_id',        $q$ insert into public.acessos_app (user_id, app, origem, valida_ate) values ($1, 'guiaxpert', 'manual', now()) $q$),
    ('cofre_segredo.user_id',      $q$ insert into public.cofre_segredo (user_id, segredo) values ($1, 's') $q$),
    ('cofre_segredo_uso.user_id',  $q$ insert into public.cofre_segredo_uso (user_id) values ($1) $q$),
    ('confirmacao_recente.user_id',$q$ insert into public.confirmacao_recente (user_id, ate, como) values ($1, now(), 'x') $q$),
    ('digital_credenciais.user_id',$q$ insert into public.digital_credenciais (id, user_id, chave_publica) values ($1::text, $1, 'pk') $q$),
    ('digital_desafios.user_id',   $q$ insert into public.digital_desafios (user_id, tipo, desafio, expira) values ($1, 'entrar', 'd', now()) $q$),
    ('guiaxpert_convites.dono',    $q$ insert into public.guiaxpert_convites (viagem_id, dono, token_hash, papel, valido_ate) values ($1, $1, $1::text, 've', now()) $q$),
    ('guiaxpert_dados.user_id',    $q$ insert into public.guiaxpert_dados (user_id, loja, id, dados, atualizado_em) values ($1, 'lugares', $1, '{}', now()) $q$),
    ('guiaxpert_membros.user_id',  $q$ insert into public.guiaxpert_membros (viagem_id, user_id, papel, dono) values ($1, $1, 've', t.c()) $q$),
    ('guiaxpert_membros.dono',     $q$ insert into public.guiaxpert_membros (viagem_id, user_id, papel, dono) values ($1, t.c(), 've', $1) $q$),
    ('ia_uso.user_id',             $q$ insert into public.ia_uso (user_id, app, dia, chamadas) values ($1, 'guiaxpert', current_date, 1) $q$)
  ) as x(ligacao, comando) loop
    v_uid := t.id('p10-' || c.ligacao);
    insert into auth.users (id, email) values (v_uid, c.ligacao || '@teste.example');
    execute c.comando using v_uid;
    begin
      delete from auth.users where id = v_uid;
      v_falhas := v_falhas || c.ligacao || ' deixou apagar; ';
    exception when foreign_key_violation then null;
    end;
  end loop;
  return case when v_falhas = '' then 'ok' else v_falhas end;
end $$;
insert into t.memo (k, v) values ('p10', t.como('postgres', null, null, $q$ select t.cascata_por_tabela() $q$));
select t.anota('P10', 'apagar uma conta com dado em cada uma das 11 ligações é recusado', v = 'ok', nullif(v, 'ok')) from t.memo where k = 'p10';
select t.confere('P10', 'apagar a conta de quem já foi anonimizado também é recusado (as linhas ficaram)', $$
  select t.como('postgres', null, null, $q$ delete from auth.users where id = t.a() $q$) = 'ERRO 23503' $$);
select t.confere('P10', 'prova do teste: conta sem nenhum dado sai (a recusa vem das ligações, não do banco de mentira)', $$
  select t.como('postgres', null, null, $q$ delete from auth.users where id = t.h() $q$) = 'ok' $$);
