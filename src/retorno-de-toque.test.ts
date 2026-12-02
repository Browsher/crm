import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Catraca da spec 2026-12-02-retorno-de-toque. Nos arquivos da prioridade 1,
// botão que navega é BotaoLink: o Button com asChild em volta de um Link puro
// não mostra nada enquanto o servidor responde, e o vendedor acha que o toque
// não pegou. Arquivo novo da prioridade 1 entra nesta lista.
export const ARQUIVOS_PRIORIDADE_1 = [
  'app/fila/central.tsx',
]

const BOTAO_LINK_PURO = /<Button\b[^>]*\basChild\b[^>]*>\s*<Link\b/

test.each(ARQUIVOS_PRIORIDADE_1)('%s não tem Button asChild com Link puro', arquivo => {
  expect(readFileSync(arquivo, 'utf8')).not.toMatch(BOTAO_LINK_PURO)
})
