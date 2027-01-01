// Tests of supabase/functions/lugares (criteria F5 to F7).
// Run: deno run -A teste/funcoes/lugares.ts            (with the keys of the paid services)
//      deno run -A teste/funcoes/lugares.ts sem-chaves (only the open base; one process each, the keys are cached)
//      deno run -A teste/funcoes/lugares.ts so-foursquare (one paid service only)
import { carregar, cfg, chamadas, confere, deFora, doBanco, emAte, fim, limpar, pedir, posicao } from "./comum.ts";
const semChaves = Deno.args[0] === "sem-chaves", soFoursquare = Deno.args[0] === "so-foursquare";
cfg.chaves = semChaves ? {} : soFoursquare ? { FOURSQUARE_KEY: "fsq-key-of-the-test-0000000" } : { FOURSQUARE_KEY: "fsq-key-of-the-test-0000000", TRIPADVISOR_KEY: "ta-key-of-the-test" };
cfg.abertos = [{ id: "a1", nome: "Lugar da Base Aberta", categoria: "comer", lat: -29.37, lng: -50.87 }];
const h = await carregar("lugares");

if (semChaves) {
  limpar();
  const r = await pedir(h, "/lugares?q=padaria&lat=-29.37&lng=-50.87");
  confere("F6", "só a base aberta: devolve da base aberta", r.status === 200 && r.j.lugares?.[0]?.nome === "Lugar da Base Aberta", "status " + r.status + " " + r.texto.slice(0, 80));
  confere("F6", "não pode: contar no teto nem chamar serviço de fora quando não há serviço pago", doBanco("guiaxpert_gastar").length === 0 && deFora().length === 0, "teto: " + doBanco("guiaxpert_gastar").length + ", fora: " + deFora().length);
  fim("lugares sem-chaves");
}

if (soFoursquare) {
  limpar(); cfg.gastar = { ok: true, restante_dia: 5, restante_mes: 50 };
  let r = await pedir(h, "/lugares?q=padaria&lat=-29.37&lng=-50.87");
  confere("F5", "só a chave do Foursquare: conta 1 e só então chama o Foursquare", r.status === 200 && doBanco("guiaxpert_gastar").length === 1 && deFora().length >= 1 && posicao((c) => c.nome === "guiaxpert_gastar") < posicao((c) => c.tipo === "fora"), "teto: " + doBanco("guiaxpert_gastar").length + " | " + chamadas.map((c) => c.nome).join(" > "));
  limpar(); cfg.gastar = { ok: false, motivo: "limite-geral", periodo: "mes" };
  r = await pedir(h, "/lugares?q=padaria&lat=-29.37&lng=-50.87");
  confere("F5", "só a chave do Foursquare, teto do mês atingido: 429 \"limite\" do mês e não chama o Foursquare", r.status === 429 && r.j.erro === "limite" && r.j.periodo === "mes" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 60) + ", pedidos de fora: " + deFora().length);
  limpar(); cfg.gastar = "lento";
  r = await emAte(8000, pedir(h, "/lugares?q=padaria&lat=-29.37&lng=-50.87"));
  confere("F5", "banco que não responde na conta do teto: desiste em poucos segundos, 503 \"indisponivel\", sem chamar o Foursquare", r.status === 503 && r.j.erro === "indisponivel" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 60));
  fim("lugares so-foursquare");
}

limpar(); cfg.gastar = { ok: true, restante_dia: 5, restante_mes: 50 };
let r = await pedir(h, "/lugares?q=padaria&lat=-29.37&lng=-50.87", { token: "token-da-ana" });
const g = doBanco("guiaxpert_gastar");
confere("F5", "dentro dos tetos: busca nos serviços pagos e devolve lugares", r.status === 200 && Array.isArray(r.j.lugares) && deFora().length >= 1, "status " + r.status + ", pedidos de fora: " + deFora().length);
confere("F5", "uma busca conta 1 no teto do serviço lugares, com o login da pessoa", g.length === 1 && g[0].corpo?.p_servico === "lugares" && g[0].auth === "Bearer token-da-ana", JSON.stringify(g.map((c) => [c.corpo, c.auth])));
confere("F5", "não pode: chamar serviço de fora antes de conferir o teto", posicao((c) => c.nome === "guiaxpert_gastar") >= 0 && posicao((c) => c.nome === "guiaxpert_gastar") < posicao((c) => c.tipo === "fora"), chamadas.map((c) => c.nome).join(" > "));

limpar(); cfg.gastar = { ok: false, motivo: "limite-geral", periodo: "mes" };
r = await pedir(h, "/lugares?q=padaria");
confere("F5", "teto atingido: responde 429 com erro \"limite\" e não chama Foursquare nem Tripadvisor", r.status === 429 && r.j.erro === "limite" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 80) + ", pedidos de fora: " + deFora().length);
for (const como of ["erro", "fora"] as const) {
  limpar(); cfg.gastar = como;
  r = await pedir(h, "/lugares?q=padaria");
  confere("F5", "sem conseguir conferir o teto (" + como + "): responde 503 \"indisponivel\" e não chama serviço de fora", r.status === 503 && r.j.erro === "indisponivel" && deFora().length === 0 && !r.texto.includes("SEGREDO-DO-BANCO"), "status " + r.status + " " + r.texto.slice(0, 80) + ", fora: " + deFora().length);
}
limpar(); cfg.gastar = { ok: true, restante_dia: 5, restante_mes: 50 };
r = await pedir(h, "/lugares?q=a");
confere("F5", "busca com menos de 2 letras: lista vazia, sem contar e sem chamar serviço de fora", r.status === 200 && r.j.lugares?.length === 0 && doBanco("guiaxpert_gastar").length === 0 && deFora().length === 0, "status " + r.status);

for (const qual of ["foursquare", "tripadvisor"]) {
  limpar(); cfg.gastar = { ok: false, motivo: "limite-pessoa", periodo: "dia" };
  r = await pedir(h, "/lugares?q=Gramado&teste=" + qual);
  confere("F7", "teste da chave (" + qual + ") com teto atingido: ok false, erro \"limite\" do dia, sem chamar o serviço", r.j.ok === false && r.j.erro === "limite" && r.j.periodo === "dia" && deFora().length === 0, r.texto.slice(0, 80) + ", pedidos de fora: " + deFora().length);
  limpar(); cfg.gastar = { ok: true, restante_dia: 5, restante_mes: 50 };
  r = await pedir(h, "/lugares?q=Gramado&teste=" + qual);
  confere("F7", "teste da chave (" + qual + ") dentro do teto: conta 1 e só então chama o serviço", r.j.ok === true && doBanco("guiaxpert_gastar").length === 1 && deFora().length >= 1 && posicao((c) => c.nome === "guiaxpert_gastar") < posicao((c) => c.tipo === "fora"), r.texto.slice(0, 80) + " | " + chamadas.map((c) => c.nome).join(" > "));
}
fim("lugares");
