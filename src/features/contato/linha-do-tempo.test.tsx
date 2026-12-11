import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import type { Contato, MarcacaoTelefone } from './historico'
import { LinhaDoTempo } from './linha-do-tempo'

const UM: Contato = {
  id: '11111111-1111-4111-8111-111111111111',
  tipo: 'nao_atendeu',
  nota: 'caiu na caixa postal',
  proximoPasso: null,
  proximoPassoData: null,
  criadoEm: new Date('2026-09-08T12:00:00Z'),
  autor: 'VendedorA',
}

describe('LinhaDoTempo', () => {
  test('não liguei conserva nota e autor como atividade sem ligação', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[{ ...UM, tipo: 'nao_liguei' }]} />)
    expect(saida).toContain('Atividade sem ligação')
    expect(saida).toContain('caiu na caixa postal')
    expect(saida).toContain('VendedorA')
  })
  test('lista vazia diz que ninguem ligou ainda, e nao fica em branco', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[]} />)
    expect(saida).toContain('Nenhum contato registrado')
  })

  test('mostra o rotulo do tipo, a nota e o autor', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[UM]} />)
    expect(saida).toContain('Liguei, não falei com ninguém')
    expect(saida).toContain('caiu na caixa postal')
    expect(saida).toContain('VendedorA')
  })

  test('mostra o proximo passo combinado quando ha', () => {
    const saida = renderToStaticMarkup(
      <LinhaDoTempo contatos={[{ ...UM, proximoPasso: 'Mandar orçamento', proximoPassoData: '2026-10-01' }]} />,
    )
    expect(saida).toContain('Mandar orçamento')
    expect(saida).toContain('2026-10-01')
  })

  // Tipo fora da lista pode existir no banco: o CHECK só exige não-vazio.
  // A tela não pode quebrar por causa disso.
  test('tipo desconhecido cai no proprio texto, sem quebrar', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[{ ...UM, tipo: 'inventado' }]} />)
    expect(saida).toContain('inventado')
  })

  test('contato sem autor nao quebra o render', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[{ ...UM, autor: null }]} />)
    expect(saida).toContain('caiu na caixa postal')
  })
})

describe('LinhaDoTempo com tentativas', () => {
  const MARCOU: MarcacaoTelefone = { id: 'm1', telefone: '11999990001', acao: 'marcou', motivo: 'nao_existe', criadoEm: new Date('2026-12-09T15:00:00Z'), autor: 'Ana' }
  const DESFEZ: MarcacaoTelefone = { id: 'm2', telefone: '11999990001', acao: 'desfez', motivo: null, criadoEm: new Date('2026-12-10T15:00:00Z'), autor: 'João' }
  test('marcação aparece com o número, o motivo e o autor', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[]} marcacoes={[MARCOU]} />)
    expect(saida).toContain("(11) 99999-0001 marcado como &#x27;não existe&#x27;")
    expect(saida).toContain('Por Ana')
  })
  test('outro motivo e desfazer têm o próprio texto', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[]} marcacoes={[DESFEZ, { ...MARCOU, motivo: 'outra_empresa' }]} />)
    expect(saida).toContain("marcado como &#x27;é de outra empresa&#x27;")
    expect(saida).toContain('(11) 99999-0001 voltou a valer')
    expect(saida).toContain('Por João')
  })
  test('contato com número mostra o número no título', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[{ ...UM, telefone: '11987651201', canal: 'ligacao' }]} />)
    expect(saida).toContain('Liguei, não falei com ninguém · (11) 98765-1201')
  })
  test('próximo passo com hora mostra a data e a hora', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[{ ...UM, proximoPasso: 'Ligar', proximoPassoData: '2026-12-12', proximoPassoHora: '15:00' }]} />)
    expect(saida).toContain('12/12/2026 às 15:00')
  })
  test('contatos e marcações saem juntos, do mais recente para o mais antigo', () => {
    const saida = renderToStaticMarkup(<LinhaDoTempo contatos={[{ ...UM, criadoEm: new Date('2026-12-09T18:00:00Z') }]} marcacoes={[MARCOU, DESFEZ]} />)
    const ordem = ['voltou a valer', 'Liguei, não falei', 'marcado como'].map(t => saida.indexOf(t))
    expect(ordem.every(i => i >= 0)).toBe(true)
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem)
  })
})
