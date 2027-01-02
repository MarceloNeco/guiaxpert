# Ficha: a saudação do assistente cabe na tela

31/12/2026 · achada nos testes do mapa · **no ar desde 01/01/2027, versão 1.6.22**

**Hoje:** na primeira visita, no Explorar, o balão de boas-vindas sai pelo alto da tela. O título e o ✕ ficam fora, e o balão tapa a busca e o
"＋ Novo". Dá para sair só pelo "Agora não", lá embaixo. A causa é do GuiaXpert: o `styles.css` sobe o assistente 10,4 rem nas telas de mapa.

**S1.** Dado qualquer tela, quando o balão do assistente está aberto, então o ✕ está inteiro dentro da tela e fecha com um toque.
Não pode: mudar o lugar do assistente com o balão fechado; editar a cópia `assistone.js`.

**Teste:** `teste/saudacao.js` (412 × 839, 360 × 640 e 390 × 664, no Explorar e em Viagens).

**Fora desta versão:** celular deitado.
