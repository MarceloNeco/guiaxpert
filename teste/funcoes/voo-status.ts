// Tests of supabase/functions/voo-status (criteria F8 to F11). Run: deno run -A teste/funcoes/voo-status.ts
import { carregar, cfg, chamadas, confere, deFora, doBanco, emAte, fim, limpar, pedir, posicao } from "./comum.ts";
cfg.chaves = { AIRLABS_KEY: "airlabs-key-of-the-test", AVIATIONSTACK_KEY: "as-key-of-the-test", AERODATABOX_KEY: "adb-key-of-the-test" };
const h = await carregar("voo-status");
const consulta = "/voo-status?voo=G31287&data=" + cfg.hoje;
const guardado = (minutos: number) => [{ em: new Date(Date.now() - minutos * 60_000).toISOString(), dados: { status: "programado", fonte: "AirLabs", partida: { prevista: cfg.hoje + "T10:00" }, chegada: {} } }];

limpar(); cfg.cache = []; cfg.vooContar = true;
let r = await pedir(h, consulta);
confere("F9", "dentro dos tetos e sem resposta guardada: conta 1 e só então pergunta ao serviço de voo", r.status === 200 && r.j.status === "programado" && doBanco("guiaxpert_voo_contar").length === 1 && deFora().length >= 1 && posicao((c) => c.nome === "guiaxpert_voo_contar") < posicao((c) => c.tipo === "fora"), "status " + r.status + " | " + chamadas.map((c) => c.nome).join(" > "));

limpar(); cfg.cache = guardado(1);
r = await pedir(h, consulta);
confere("F8", "resposta guardada há pouco: devolve a guardada, sem contar e sem chamar serviço", r.status === 200 && r.j.cache === true && doBanco("guiaxpert_voo_contar").length === 0 && deFora().length === 0, "status " + r.status + ", teto: " + doBanco("guiaxpert_voo_contar").length + ", fora: " + deFora().length);

for (const [como, nome, status, erro] of [[false, "teto atingido", 429, "limite"], ["erro", "o banco devolve erro", 503, "indisponivel"], ["fora", "o banco não responde", 503, "indisponivel"], [null, "o banco devolve vazio", 503, "indisponivel"]] as const) {
  limpar(); cfg.cache = []; cfg.vooContar = como;
  r = await pedir(h, consulta);
  confere("F9", nome + ", sem resposta guardada: responde " + status + " \"" + erro + "\" e não chama serviço de voo", r.status === status && r.j.erro === erro && deFora().length === 0 && !r.texto.includes("SEGREDO-DO-BANCO"), "status " + r.status + " " + r.texto.slice(0, 80) + ", fora: " + deFora().length);
  limpar(); cfg.cache = guardado(600);
  r = await pedir(h, consulta);
  confere("F9", nome + ", com resposta guardada antiga: devolve a antiga marcada como velha e não chama serviço de voo", r.status === 200 && r.j.velho === true && r.j.status === "programado" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 80) + ", fora: " + deFora().length);
}

limpar(); cfg.cache = []; cfg.vooContar = "lento";
r = await emAte(8000, pedir(h, consulta));
confere("F9", "banco que não responde na conta do teto: desiste em poucos segundos, 503 \"indisponivel\", sem chamar serviço de voo", r.status === 503 && r.j.erro === "indisponivel" && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 60) + ", fora: " + deFora().length);

limpar(); cfg.cache = []; cfg.vooContar = true; cfg.pode = false;
r = await pedir(h, "/voo-status?teste=airlabs");
confere("F10", "teste da chave por quem não pode usar as chaves: 403, sem contar e sem chamar serviço de voo", r.status === 403 && doBanco("guiaxpert_voo_contar").length === 0 && deFora().length === 0, "status " + r.status + " " + r.texto.slice(0, 60) + ", fora: " + deFora().length);
confere("F10", "a função pergunta ao banco se a pessoa pode usar as chaves, com o login dela", doBanco("pode_usar_chaves_servico").length === 1 && !!doBanco("pode_usar_chaves_servico")[0].auth?.startsWith("Bearer token-"), JSON.stringify(doBanco("pode_usar_chaves_servico").map((c) => c.auth)));

cfg.pode = true;
limpar(); cfg.vooContar = true;
r = await pedir(h, "/voo-status?teste=airlabs");
confere("F11", "teste da chave por quem pode: conta no teto de voo e só então chama o serviço", r.j.ok === true && doBanco("guiaxpert_voo_contar").length === 1 && deFora().length === 1 && posicao((c) => c.nome === "guiaxpert_voo_contar") < posicao((c) => c.tipo === "fora"), r.texto.slice(0, 80) + " | " + chamadas.map((c) => c.nome).join(" > "));
limpar(); cfg.vooContar = false;
r = await pedir(h, "/voo-status?teste=airlabs");
confere("F11", "teste da chave com teto atingido: ok false, erro \"limite\", sem chamar o serviço", r.j.ok === false && r.j.erro === "limite" && deFora().length === 0, r.texto.slice(0, 80) + ", fora: " + deFora().length);
limpar(); cfg.vooContar = "erro";
r = await pedir(h, "/voo-status?teste=airlabs");
confere("F11", "teste da chave sem conseguir conferir o teto: ok false, erro \"indisponivel\", sem chamar o serviço", r.j.ok === false && r.j.erro === "indisponivel" && deFora().length === 0, r.texto.slice(0, 80) + ", fora: " + deFora().length);
fim("voo-status");
