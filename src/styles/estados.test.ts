import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Contrato dos estados de toque (spec 2026-12-02-retorno-de-toque). O
// globals.css desliga o realce de toque do celular; sem estas regras o toque
// não muda nada na tela e o vendedor acha que o botão não clicou.
const ui = readFileSync('src/styles/ui.css', 'utf8')
const shell = readFileSync('src/components/crm/shell.module.css', 'utf8')
const botao = readFileSync('src/components/ui/button.tsx', 'utf8')

test('botão afunda enquanto pressionado', () => {
  expect(ui).toMatch(/\.ui-button:active:not\(:disabled\)\s*\{[^}]*scale\(\.97\)/)
})

test('indicador fica oculto até pendente e aparece com 100 ms de atraso', () => {
  expect(ui).toMatch(/\[data-slot='indicador-pendente'\]\s*\{[^}]*display:\s*none/)
  expect(ui).toMatch(/\[data-slot='indicador-pendente'\]\[data-pendente='true'\]\s*\{[^}]*100ms/)
})

test('indicador não ocupa espaço antes dos 100 ms, para o rótulo não pular', () => {
  // useLinkStatus fica pendente já no toque, mesmo em navegação pré-carregada.
  // O espaço tem de chegar junto com a opacidade, e a margem negativa anula o
  // gap de 8 px do botão enquanto a largura é zero.
  const quadro = ui.match(/@keyframes ui-indicador-aparece\s*\{\s*from\s*\{([^}]*)\}/)
  expect(quadro?.[1]).toMatch(/width:\s*0/)
  expect(quadro?.[1]).toMatch(/margin-inline-end:\s*-0?\.5rem/)
  expect(ui).toMatch(/\[data-slot='indicador-pendente'\]\[data-pendente='true'\]\s*\{[^}]*overflow:\s*hidden/)
})

test('com reduzir movimento, o ícone do indicador fica parado', () => {
  // A regra global de globals.css só encurta a animação para .01ms; numa volta
  // infinita isso sorteia um ângulo por quadro. Parado exige animation: none.
  const bloco = ui.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/)
  expect(bloco?.[1]).toMatch(/\[data-slot='indicador-pendente'\] svg\s*\{\s*animation:\s*none/)
})

test('região pendente esmaece sem bloquear o toque', () => {
  const regra = ui.match(/\[data-regiao-pendente\]\[aria-busy='true'\]\s*\{([^}]*)\}/)
  expect(regra?.[1]).toMatch(/opacity/)
  expect(regra?.[1]).not.toMatch(/pointer-events/)
})

test('item do menu afunda e, recolhido, troca o ícone pelo indicador só aos 100 ms', () => {
  expect(shell).toMatch(/nav a:active[^{]*\{[^}]*scale\(\.97\)/)
  // O ícone cede o lugar no mesmo instante em que o indicador aparece por cima;
  // display:none imediato deixava o item vazio por 100 ms.
  const icone = shell.match(/\.recolhido[^{]*:has\(\[data-pendente='true'\]\)\s*>\s*svg:first-child\s*\{([^}]*)\}/)
  expect(icone?.[1]).toMatch(/100ms/)
  expect(icone?.[1]).not.toMatch(/display:\s*none/)
  expect(shell).toMatch(/\.recolhido \.sidebar nav a \[data-slot='indicador-pendente'\]\s*\{[^}]*position:\s*absolute/)
})

test('transição do botão inclui transform', () => {
  expect(botao).toMatch(/transition-\[[^\]]*transform[^\]]*\]/)
})
