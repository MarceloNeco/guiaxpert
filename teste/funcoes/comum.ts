// Shared harness for the tests of the server functions (supabase/functions/*). Spec:
// docs/specs/2026-12-31-teto-de-gasto-servicos-pagos.md (criteria F1 to F13).
// Nothing real is called: fetch is replaced, the database and every outside service are played by this file,
// and no real key is used. Each test file runs one function in its own process (the functions keep small caches).
export type Chamada = { tipo: "banco" | "fora"; nome: string; url: string; auth: string | null; apikey: string | null; corpo: any };

export const cfg = {
  chaves: {} as Record<string, string>,                 // service keys the "vault" answers
  pode: true as boolean,                                // pode_usar_chaves_servico
  gastar: { ok: true, restante_dia: 5, restante_mes: 50 } as any,   // guiaxpert_gastar: object, "erro" (500) or "fora" (network down)
  vooContar: true as any,                               // guiaxpert_voo_contar: true, false, "erro" or "fora"
  ia: { ok: true, restante_dia: 5, restante_mes: 50 } as any,       // ia_consumir: object, "erro" or "fora"
  abertos: null as any,                                 // buscar_lugares_abertos: rows, or null = 500
  cache: [] as any[],                                   // rows of guiaxpert_voo_cache
  hoje: new Date().toISOString().slice(0, 10),
};
export const chamadas: Chamada[] = [];
export const limpar = () => { chamadas.length = 0; };
export const doBanco = (nome: string) => chamadas.filter((c) => c.tipo === "banco" && c.nome === nome);
export const deFora = () => chamadas.filter((c) => c.tipo === "fora");
export const posicao = (f: (c: Chamada) => boolean) => chamadas.findIndex(f);

const resp = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
function deResposta(v: any, sinal?: AbortSignal | null): Response | Promise<Response> {
  if (v === "fora") throw new TypeError("network down (test)");
  // "lento": the database accepts the connection and never answers; only the caller's own time limit ends the wait
  if (v === "lento") return new Promise((_, falha) => { sinal?.addEventListener("abort", () => falha(new DOMException("aborted", "AbortError"))); });
  if (v === "erro") return resp({ message: "SEGREDO-DO-BANCO relation x does not exist" }, 500);
  return resp(v);
}

Deno.env.set("SUPABASE_URL", "http://banco.local");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "service-key-of-the-test");
Deno.env.set("SUPABASE_ANON_KEY", "public-key-of-the-test");

globalThis.fetch = (async (entrada: any, init?: any) => {
  const url = String(entrada instanceof Request ? entrada.url : entrada);
  const cab = new Headers(init?.headers || {});
  let corpo: any = null; try { corpo = init?.body ? JSON.parse(init.body) : null; } catch (_) { corpo = init?.body; }
  const anota = (tipo: "banco" | "fora", nome: string) => chamadas.push({ tipo, nome, url, auth: cab.get("authorization"), apikey: cab.get("apikey"), corpo });
  if (url.startsWith("http://banco.local/rest/v1/rpc/")) {
    const nome = url.split("/rpc/")[1].split("?")[0]; anota("banco", nome);
    if (nome === "chave_servico") return resp(cfg.chaves[corpo?.p_nome] || null);
    if (nome === "pode_usar_chaves_servico") return resp(cfg.pode);
    if (nome === "guiaxpert_gastar") return deResposta(cfg.gastar, init?.signal);
    if (nome === "guiaxpert_voo_contar") return deResposta(cfg.vooContar, init?.signal);
    if (nome === "ia_consumir") return deResposta(cfg.ia, init?.signal);
    if (nome === "buscar_lugares_abertos") return cfg.abertos ? resp(cfg.abertos) : resp({ message: "x" }, 500);
    throw new Error("test: unexpected database function " + nome);
  }
  if (url.startsWith("http://banco.local/auth/v1/user")) { anota("banco", "auth-user"); return resp({ id: "aaaaaaaa-0000-4000-8000-000000000001" }); }
  if (url.startsWith("http://banco.local/rest/v1/guiaxpert_voo_cache")) {
    anota("banco", (init?.method || "GET") === "GET" ? "cache-ler" : "cache-gravar");
    return (init?.method || "GET") === "GET" ? resp(cfg.cache) : resp([], 201);
  }
  const host = new URL(url).hostname;
  anota("fora", host);
  if (host === "places.googleapis.com") return resp({ suggestions: [{ placePrediction: { placeId: "p1", structuredFormat: { mainText: { text: "Boteco do Teste" }, secondaryText: { text: "Rua Inventada, 1" } } } }] });
  if (host === "api.foursquare.com" || host === "places-api.foursquare.com") return resp({ results: [{ fsq_place_id: "f1", name: "Lugar do Teste", latitude: -29.37, longitude: -50.87, categories: [{ name: "Restaurant" }], location: { formatted_address: "Rua Inventada, 2" } }] });
  if (host === "terra.tripadvisor.com" || host === "api.content.tripadvisor.com") return resp({ data: [] });
  if (host === "airlabs.co") return resp({ response: { flight_iata: "G31287", status: "scheduled", dep_iata: "POA", arr_iata: "GRU", dep_time: cfg.hoje + " 10:00", arr_time: cfg.hoje + " 11:40" } });
  if (host === "api.aviationstack.com") return resp({ data: [] });
  if (host === "aerodatabox.p.rapidapi.com") return new Response(null, { status: 204 });
  if (host === "generativelanguage.googleapis.com") return resp({ candidates: [{ content: { parts: [{ text: "resposta do teste" }] } }] });
  throw new Error("test: unexpected outside host " + host);
}) as typeof fetch;

// loads supabase/functions/<nome>/index.ts and gives back its request handler
export async function carregar(nome: string): Promise<(req: Request) => Promise<Response>> {
  let manipulador: any = null;
  (Deno as any).serve = (a: any, b?: any) => { manipulador = typeof a === "function" ? a : b; return { finished: Promise.resolve() }; };
  await import(new URL("../../supabase/functions/" + nome + "/index.ts", import.meta.url).href);
  if (!manipulador) throw new Error("test: the function did not register a handler");
  return manipulador;
}
let n = 0;
// one request as a logged-in person; each call uses a new login token unless one is given (the functions cache by token)
export async function pedir(h: (req: Request) => Promise<Response>, caminho: string, op: { corpo?: unknown; token?: string | null } = {}) {
  const cab: Record<string, string> = { apikey: "public-key-of-the-test" };
  if (op.token !== null) cab.Authorization = "Bearer " + (op.token || "token-" + (++n));
  if (op.corpo !== undefined) cab["Content-Type"] = "application/json";
  let r: Response;
  // a function that lets an error escape answers nothing useful to the app: it counts as a failed check, not a crashed test
  try { r = await h(new Request("http://funcao.local" + caminho, { method: op.corpo !== undefined ? "POST" : "GET", headers: cab, body: op.corpo !== undefined ? JSON.stringify(op.corpo) : undefined })); }
  catch (e) { return { status: 0, j: {} as any, texto: "a função deixou escapar um erro: " + String(e).slice(0, 80) }; }
  const texto = await r.text(); let j: any = null; try { j = JSON.parse(texto); } catch (_) { /* not JSON */ }
  return { status: r.status, j: j || {}, texto };
}

// waits for an answer at most ms; a function that hangs counts as "no answer"
export async function emAte(ms: number, p: Promise<{ status: number; j: any; texto: string }>) {
  let relogio: number | undefined;
  const r = await Promise.race([p, new Promise<{ status: number; j: any; texto: string }>((ok) => { relogio = setTimeout(() => ok({ status: -1, j: {}, texto: "sem resposta em " + ms / 1000 + " s" }), ms); })]);
  clearTimeout(relogio); return r;
}

let ok = 0, falhou = 0;
export function confere(criterio: string, nome: string, passou: boolean, detalhe = "") {
  if (passou) { ok++; console.log("ok: " + criterio + " " + nome); }
  else { falhou++; console.log("FALHOU: " + criterio + " " + nome + (detalhe ? " — " + detalhe : "")); }
}
export function fim(arquivo: string): never {
  console.log("RESUMO (" + arquivo + "): " + ok + " ok, " + falhou + " FALHOU");
  Deno.exit(falhou ? 1 : 0);
}
