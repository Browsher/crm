import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// O Postgres de produção está na Railway em europe-west4 (Holanda). Com as
// funções na região padrão da Vercel (iad1, Washington), cada ida ao banco
// cruzava o Atlântico (~90 ms) e cada consulta faz quatro idas (BEGIN,
// set_config, consulta, COMMIT): as telas da Prospecção levavam segundos.
// fra1 fica a ~10 ms do banco. Se o banco mudar de região, mude esta também.
test('funções da Vercel rodam perto do banco de produção', () => {
  const config = JSON.parse(readFileSync('vercel.json', 'utf8'))
  expect(config.regions).toEqual(['fra1'])
})
