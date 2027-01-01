// Tests of supabase/functions/google-lugares (criteria F1 to F4). Run: deno run -A teste/funcoes/google-lugares.ts
import { carregar, cfg, chamadas, confere, deFora, doBanco, emAte, fim, limpar, pedir, posicao } from "./comum.ts";
cfg.chaves = { GOOGLE_PLACES_KEY: "key-of-the-test" };
const h = await carregar("google-lugares");

limpar(); cfg.gastar = { ok: true, restante_dia: 5, restante_mes: 50 };
let r = await pedir(h, "/google-lugares?q=boteco&lang=pt", { token: "token-da-ana" });
const g = doBanco("guiaxpert_gastar");
confere("F1", "dentro dos tetos: chama o Google uma vez e devolve as sugestões", r.status === 200 && r.j.sugestoes?.[0]?.nome === "Boteco do Teste" && deFora().length === 1, "status " + r.status + ", pedidos ao Google: " + deFora().length);
confere("F1", "confere o teto do serviço google-lugares, com o login da pessoa", g.length === 1 && g[0].corpo?.p_servico === "google-lugares" && g[0].auth === "Bearer token-da-ana", JSON.stringify(g.map((c) => [c.corpo, c.auth])));
confere("F1", "não pode: chamar o Google antes de conferir o teto", posicao((c) => c.nome === "guiaxpert_gastar") >= 0 && posicao((c) => c.nome === "guiaxpert_gastar") < posicao((c) => c.tipo === "fora"), chamadas.map((c) => c.nome).join(" > "));

for (const motivo of ["limite-pessoa", "limite-geral"]) {
  limpar(); cfg.gastar = { ok: false, motivo, periodo: "dia" };
  r = await pedir(h, "/google-lugares?q=boteco");
  confere("F2", "teto atingido (" + motivo + "): responde 429 com erro \"limite\" e não chama o Google", r.status === 429 && r.j.erro === "limite" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 80) + ", pedidos ao Google: " + deFora().length);
}
for (const [motivo, periodo] of [["limite-pessoa", "dia"], ["limite-pessoa", "mes"], ["limite-geral", "mes"]]) {
  limpar(); cfg.gastar = { ok: false, motivo, periodo, restante_dia: 3, restante_mes: 0 };
  r = await pedir(h, "/google-lugares?q=boteco");
  confere("F2", "teto atingido (" + motivo + ", " + periodo + "): a resposta diz se é o teto do dia ou do mês", r.status === 429 && r.j.erro === "limite" && r.j.periodo === periodo, "status " + r.status + " " + r.texto.slice(0, 80));
}
limpar(); cfg.gastar = "lento";
r = await emAte(8000, pedir(h, "/google-lugares?q=boteco"));
confere("F3", "banco que não responde na conta do teto: a função desiste em poucos segundos, responde 503 \"indisponivel\" e não chama o Google", r.status === 503 && r.j.erro === "indisponivel" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 60) + ", pedidos ao Google: " + deFora().length);
limpar(); cfg.gastar = { ok: false, motivo: "sem-acesso" };
r = await pedir(h, "/google-lugares?q=boteco");
confere("F2", "a porta diz sem-acesso: responde 403 e não chama o Google", r.status === 403 && r.j.erro === "sem-acesso" && deFora().length === 0, "status " + r.status + ", pedidos ao Google: " + deFora().length);

for (const [como, nome] of [["erro", "o banco devolve erro"], ["fora", "o banco não responde"], [{ qualquer: "coisa" }, "o banco devolve algo que não é a resposta esperada"], [null, "o banco devolve vazio"]] as const) {
  limpar(); cfg.gastar = como;
  r = await pedir(h, "/google-lugares?q=boteco");
  confere("F3", "sem conseguir conferir o teto (" + nome + "): responde 503 \"indisponivel\" e não chama o Google", r.status === 503 && r.j.erro === "indisponivel" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 80) + ", pedidos ao Google: " + deFora().length);
  confere("F3", "não pode: mostrar o erro do banco (" + nome + ")", !r.texto.includes("SEGREDO-DO-BANCO"), r.texto.slice(0, 80));
}

limpar(); cfg.gastar = { ok: true, restante_dia: 5, restante_mes: 50 };
r = await pedir(h, "/google-lugares?q=a");
confere("F4", "busca com menos de 2 letras: lista vazia, sem contar no teto e sem chamar o Google", r.status === 200 && Array.isArray(r.j.sugestoes) && r.j.sugestoes.length === 0 && doBanco("guiaxpert_gastar").length === 0 && deFora().length === 0, "status " + r.status + ", teto: " + doBanco("guiaxpert_gastar").length + ", Google: " + deFora().length);

limpar(); cfg.pode = false;
r = await pedir(h, "/google-lugares?q=boteco");
confere("F2", "quem não pode usar as chaves: 403, sem contar e sem chamar o Google (como antes)", r.status === 403 && doBanco("guiaxpert_gastar").length === 0 && deFora().length === 0, "status " + r.status);
cfg.pode = true;
fim("google-lugares");
