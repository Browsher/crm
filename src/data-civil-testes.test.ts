import { globSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

// Catraca nascida de um tropeço real (R-023): testes de integração mandavam
// `CURRENT_DATE` como data de venda. O container e a Railway rodam em UTC, e o
// banco decide "hoje" no fuso de São Paulo. Entre 21h e 0h de Brasília a data
// UTC já virou e a de São Paulo não: `carteira_venda_registrar` e
// `funil_venda_registrar` recusam a venda como data futura, com razão, e o
// teste quebra. Fora dessa janela tudo passa, então ninguém percebe sozinho.
//
// A regra: data civil em teste é a de São Paulo,
// `(now() AT TIME ZONE 'America/Sao_Paulo')::date`, a mesma expressão que o
// banco usa (docs/db/0017.md).
//
// O LIMITE, declarado: isto procura as grafias conhecidas no texto dos
// arquivos. Não pega data UTC montada de outro jeito (`date_trunc` sem fuso,
// `toISOString()` sobre `new Date()`). Para reproduzir a janela de verdade a
// qualquer hora, rode a suíte com a sessão adiantada:
// PGOPTIONS="-c TimeZone=Pacific/Kiritimati" npm run test:integracao
const PROIBIDAS = [/\bcurrent_date\b/i, /\bnow\(\)::date\b/i, /\bcurrent_timestamp::date\b/i]

const ARQUIVOS = [...globSync('tests/integracao/**/*.ts'), ...globSync('tests/e2e/**/*.ts')].map((c) =>
  c.split('\\').join('/'),
)

describe('data civil nos testes que falam com o banco', () => {
  test('a varredura enxerga os testes de integração e os de e2e', () => {
    expect(ARQUIVOS).toContain('tests/integracao/arquivo-legado.test.ts')
    expect(ARQUIVOS).toContain('tests/e2e/arquivo-legado.spec.ts')
  })

  test('nenhum usa a data UTC do servidor como hoje', () => {
    const achados = ARQUIVOS.flatMap((caminho) =>
      readFileSync(caminho, 'utf8')
        .split('\n')
        .flatMap((linha, i) => (PROIBIDAS.some((p) => p.test(linha)) ? [`${caminho}:${i + 1}`] : [])),
    )
    expect(achados).toEqual([])
  })
})
