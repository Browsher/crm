import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Catraca da spec 2026-12-02-retorno-de-toque. Nos arquivos da prioridade 1,
// botão que navega é BotaoLink: o Button com asChild em volta de um Link puro
// não mostra nada enquanto o servidor responde, e o vendedor acha que o toque
// não pegou. Arquivo novo da prioridade 1 entra nesta lista.
export const ARQUIVOS_PRIORIDADE_1 = [
  'app/fila/central.tsx',
  'app/fila/buscar/page.tsx',
  'app/fila/buscar/empresas-recentes.tsx',
  'app/fila/buscar/resultados.tsx',
  'app/fila/google/page.tsx',
  'app/fila/google/planejamento.tsx',
  'app/fila/google/entregas.tsx',
  'app/fila/google/entrega.tsx',
  'app/fila/google/[id]/page.tsx',
  'app/fila/localizar/page.tsx',
  'app/fila/localizar/pessoal.tsx',
  'app/fila/cartao.tsx',
  'app/fila/sem-interesse/page.tsx',
  'app/fila/atendimento/[id]/page.tsx',
  'app/fila/ligacao/page.tsx',
  'app/fila/ligacao/modo.tsx',
  'app/fila/ligacao/empresa-foco.tsx',
]

const BOTAO_LINK_PURO = /<Button\b[^>]*\basChild\b[^>]*>\s*<Link\b/

test.each(ARQUIVOS_PRIORIDADE_1)('%s não tem Button asChild com Link puro', arquivo => {
  expect(readFileSync(arquivo, 'utf8')).not.toMatch(BOTAO_LINK_PURO)
})
