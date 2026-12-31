# Testes do SQL do GuiaXpert (banco local e descartável)

Estes testes **nunca** rodam no Supabase. Eles criam um banco Postgres local, vazio, carregam os arquivos de
`supabase/`, aplicam a mudança duas vezes e conferem cada critério da ficha
`docs/specs/2026-12-30-privacidade-contrato-da-plataforma.md`.

## Como rodar

```bash
PGHOST=/pasta/do/soquete PGPORT=5432 PGUSER=postgres teste/sql/rodar.sh --prova
```

- Cada linha da saída começa com `ok:` ou `FALHOU:`, seguida do número do critério (P1 a P14).
- `--prova` testa o próprio teste: aplica `errado-de-proposito.sql` e exige que ele seja reprovado nos critérios certos.
- Saída 0 = tudo passou. Saída 1 = algum teste falhou. Saída 2 = não deu para preparar o banco.

## Arquivos

| Arquivo | Para que serve |
| --- | --- |
| `rodar.sh` | monta o banco, aplica a mudança, roda os testes e mostra o resultado |
| `stub-plataforma.sql` | faz de conta que é o Supabase e a plataforma (contas, papéis, lista de apps) |
| `igualar-ao-banco.sql` | acerta o que o banco no ar tem e os arquivos de `supabase/` não têm |
| `antes.sql` | ajudantes do teste e dados inventados, carregados antes da mudança |
| `retrato.sql` | fotografia de "quem vê o quê", tirada antes e depois |
| `teste-privacidade.sql` | um bloco por critério (P1 a P11 e P13) |
| `teste-volume.sql` | critério P14: 300 mil linhas, menos de 1 segundo |
| `errado-de-proposito.sql` | versão errada da mudança, para provar que o teste reprova |

## Teto de gasto (ficha `docs/specs/2026-12-31-teto-de-gasto-servicos-pagos.md`)

```bash
PGHOST=/pasta/do/soquete PGPORT=5432 PGUSER=postgres teste/sql/rodar-teto.sh --prova
```

| Arquivo | Para que serve |
| --- | --- |
| `rodar-teto.sh` | monta o banco, aplica `supabase/2026-12-31-teto-de-gasto.sql` e roda os critérios T1 a T15 (banco ocupado, aplicar duas vezes, corrida com duas sessões, 3 anos de volume, desfazer) |
| `teste-teto.sql` | um bloco por critério (T1 a T10, T12 e T14) |
| `teto-errado-de-proposito.sql` | versão errada da mudança, para provar que o teste reprova |

As funções do servidor têm testes próprios em `teste/funcoes/` (banco e serviços de fora de mentira; precisa do Deno):
`teste/funcoes/rodar.sh`. A tela: `node teste/teto-de-gasto.js`.

Todos os nomes e e-mails dos dados de teste são inventados.
