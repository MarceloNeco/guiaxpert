// Tests of supabase/functions/ia (criteria F12 and F13). Run: deno run -A teste/funcoes/ia.ts
import { carregar, cfg, chamadas, confere, deFora, doBanco, emAte, fim, limpar, pedir, posicao } from "./comum.ts";
cfg.chaves = { GEMINI_API_KEY: "gemini-key-of-the-test" };
const h = await carregar("ia");
const pergunta = (app: unknown) => ({ app, limite: 300, mensagens: [{ papel: "pessoa", texto: "Responda apenas: ok" }] });

limpar(); cfg.ia = { ok: true, restante_dia: 5, restante_mes: 50 };
let r = await pedir(h, "/ia", { corpo: pergunta("guiaxpert"), token: "token-da-ana" });
confere("F12", "dentro da cota: conta e só então pergunta à IA", r.status === 200 && r.j.texto === "resposta do teste" && doBanco("ia_consumir").length === 1 && deFora().length === 1 && posicao((c) => c.nome === "ia_consumir") < posicao((c) => c.tipo === "fora"), "status " + r.status + " | " + chamadas.map((c) => c.nome).join(" > "));
confere("F12", "a conta é feita com o login da pessoa", doBanco("ia_consumir")[0]?.auth === "Bearer token-da-ana", String(doBanco("ia_consumir")[0]?.auth));
for (const app of ["nome-inventado", "", null, { x: 1 }, "a".repeat(200)]) {
  limpar();
  r = await pedir(h, "/ia", { corpo: pergunta(app) });
  const enviado = doBanco("ia_consumir")[0]?.corpo?.p_app;
  confere("F12", "pedido com app " + JSON.stringify(app).slice(0, 24) + ": o nome que vai para o banco é sempre guiaxpert", enviado === "guiaxpert", "foi: " + JSON.stringify(enviado));
}

for (const como of ["erro", "fora"] as const) {
  limpar(); cfg.ia = como;
  r = await pedir(h, "/ia", { corpo: pergunta("guiaxpert") });
  confere("F13", "o banco falha na conta (" + como + "): responde 502 \"cota-erro\" e não chama a IA", r.status === 502 && r.j.erro === "cota-erro" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 80) + ", fora: " + deFora().length);
  confere("F13", "não pode: mostrar o erro do banco (" + como + ")", !r.texto.includes("SEGREDO-DO-BANCO") && r.j.detalhe === undefined, r.texto.slice(0, 100));
}
for (const [v, nome] of [[null, "vazio"], [true, "um sim solto"], ["ok", "um texto"], [[], "uma lista vazia"], [{}, "um objeto vazio"]] as const) {
  limpar(); cfg.ia = v;
  r = await pedir(h, "/ia", { corpo: pergunta("guiaxpert") });
  confere("F13", "o banco devolve algo inesperado (" + nome + "): não chama a IA", r.status !== 200 && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 60) + ", fora: " + deFora().length);
}
limpar(); cfg.ia = "lento";
r = await emAte(8000, pedir(h, "/ia", { corpo: pergunta("guiaxpert") }));
confere("F13", "banco que não responde na conta da cota: desiste em poucos segundos, 502 \"cota-erro\", sem chamar a IA", r.status === 502 && r.j.erro === "cota-erro" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 60) + ", fora: " + deFora().length);
for (const motivo of ["cota-dia", "cota-mes", "cota", "sem-acesso"]) {
  limpar(); cfg.ia = { ok: false, motivo, restante_dia: 0, restante_mes: 3 };
  r = await pedir(h, "/ia", { corpo: pergunta("guiaxpert") });
  confere("F13", "cota recusada (" + motivo + "): responde " + (motivo === "sem-acesso" ? 403 : 429) + " com o motivo e não chama a IA", r.status === (motivo === "sem-acesso" ? 403 : 429) && r.j.erro === motivo && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 80) + ", fora: " + deFora().length);
}
fim("ia");
