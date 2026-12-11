import { afterEach, expect, test, vi } from 'vitest'
import {
  CHAVE_RODADA, comAtual, dataDoAtalho, descartarRodada, escolherProxima, filtrosDaLigacao, gravarRodada, lerRodada,
  marcarSemTelefone, novaRodada, progresso, pular, recomecarComPuladas, registrar, urlLigacao,
  type EmpresaLigacao,
} from './modo-ligacao'

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

function empresa(id: string, telefones?: string[]): EmpresaLigacao {
  return {
    id, versao: 1, nome: id, cnpj: null, cnae: null, cep: null, porte: null, abertura: null, bairro: null,
    cidade: null, uf: null, origens: [], nichos: [], regioes: [], entrada: '', situacao: 'a_contatar', telefones,
  } as EmpresaLigacao
}

test('urlLigacao leva os filtros, tira página e disponibilidade e diz o que fazer sem telefone', () => {
  expect(urlLigacao({ origem: 'google', nicho: 'Restaurantes', disponibilidade: 'comigo', pagina: '3' }, true))
    .toBe('/fila/ligacao?origem=google&nicho=Restaurantes&semTelefone=pular')
  expect(urlLigacao({}, false)).toBe('/fila/ligacao?semTelefone=incluir')
})

test('filtrosDaLigacao força disponivel e recusa filtro inválido', () => {
  expect(filtrosDaLigacao({ nicho: 'Bares', semTelefone: 'incluir' })).toEqual({ ok: true, filtros: { nicho: 'Bares', disponibilidade: 'disponivel' }, pularSemTelefone: false })
  expect(filtrosDaLigacao({ nicho: 'Bares' })).toEqual({ ok: true, filtros: { nicho: 'Bares', disponibilidade: 'disponivel' }, pularSemTelefone: true })
  expect(filtrosDaLigacao({ disponibilidade: 'comigo' })).toMatchObject({ ok: true, filtros: { disponibilidade: 'disponivel' } })
  expect(filtrosDaLigacao({ cnpj: 'abc' })).toEqual({ ok: false })
})

const lista = [empresa('A'), empresa('B', ['11999990000']), empresa('C', ['11999990001']), empresa('D', ['11999990002'])]

test('escolherProxima pula registradas, puladas e, se pedido, as sem telefone', () => {
  let r = novaRodada('c', 4)
  r = registrar(r, 'B')
  r = pular(r, 'C')
  expect(escolherProxima(lista, r, true)).toEqual({ empresa: lista[3], semTelefone: ['A'] })
  expect(escolherProxima(lista, r, false)).toEqual({ empresa: lista[0], semTelefone: [] })
})

test('escolherProxima devolve null quando ninguém sobra', () => {
  let r = novaRodada('c', 4)
  r = registrar(r, 'B'); r = registrar(r, 'C'); r = pular(r, 'D')
  expect(escolherProxima(lista, r, true)).toEqual({ empresa: null, semTelefone: ['A'] })
  expect(escolherProxima([], novaRodada('c', 0), true)).toEqual({ empresa: null, semTelefone: [] })
})

test('escolherProxima trata telefones vazio como sem telefone e ignora as já marcadas', () => {
  const r = marcarSemTelefone(novaRodada('c', 2), ['A'])
  expect(escolherProxima([empresa('A', []), empresa('E', []), empresa('F', ['1'])], r, true)).toEqual({ empresa: empresa('F', ['1']), semTelefone: ['E'] })
})

test('registrar, pular e comAtual atualizam a rodada sem mutar a anterior', () => {
  const r0 = comAtual(novaRodada('c', 3), lista[1])
  expect(r0.atual).toBe(lista[1])
  const r1 = registrar(r0, 'B')
  expect(r1).toMatchObject({ registradas: ['B'], atual: null })
  expect(r0.registradas).toEqual([])
  expect(pular(r0, 'B')).toMatchObject({ puladas: ['B'], atual: null })
  expect(marcarSemTelefone(marcarSemTelefone(novaRodada('c', 3), ['A']), ['A', 'X']).semTelefone).toEqual(['A', 'X'])
})

test('progresso soma registradas, puladas e sem telefone e nunca passa do total', () => {
  let r = novaRodada('c', 2)
  r = registrar(registrar(registrar(r, 'A'), 'B'), 'C')
  expect(progresso(r)).toEqual({ feitas: 2, total: 2 })
  const r2 = marcarSemTelefone(pular(registrar(novaRodada('c', 10), 'A'), 'B'), ['C'])
  expect(progresso(r2)).toEqual({ feitas: 3, total: 10 })
})

test('recomecarComPuladas volta só as puladas', () => {
  let r = novaRodada('c', 5)
  r = registrar(r, 'A'); r = pular(r, 'B'); r = pular(r, 'C'); r = marcarSemTelefone(r, ['D'])
  expect(recomecarComPuladas(r)).toMatchObject({ puladas: [], total: 2, registradas: ['A'], semTelefone: ['D'], atual: null })
})

test('dataDoAtalho usa a data de São Paulo', () => {
  const agora = new Date('2026-12-10T02:30:00Z') // 09/12 23:30 em São Paulo
  expect(dataDoAtalho('hoje', agora)).toBe('2026-12-09')
  expect(dataDoAtalho('amanha', agora)).toBe('2026-12-10')
  expect(dataDoAtalho('semana', agora)).toBe('2026-12-16')
  expect(dataDoAtalho('amanha', new Date('2026-12-30T15:00:00Z'))).toBe('2026-12-31')
  expect(dataDoAtalho('semana', new Date('2026-12-30T15:00:00Z'))).toBe('2027-01-06')
})

function armazenamento() {
  const dados = new Map<string, string>()
  return {
    getItem: (k: string) => dados.get(k) ?? null,
    setItem: (k: string, v: string) => { dados.set(k, v) },
    removeItem: (k: string) => { dados.delete(k) },
  }
}

test('gravarRodada e lerRodada voltam a mesma rodada, inclusive a empresa da vez', () => {
  vi.stubGlobal('sessionStorage', armazenamento())
  const r = comAtual(registrar(novaRodada('c1', 3), 'A'), lista[1])
  gravarRodada(r)
  expect(lerRodada('c1')).toEqual(r)
})

test('lerRodada ignora outra consulta e JSON inválido', () => {
  const s = armazenamento()
  vi.stubGlobal('sessionStorage', s)
  gravarRodada(novaRodada('c1', 3))
  expect(lerRodada('c2')).toBeNull()
  s.setItem(CHAVE_RODADA, '{quebrado')
  expect(lerRodada('c1')).toBeNull()
  s.setItem(CHAVE_RODADA, JSON.stringify({ consulta: 'c1', total: 'x' }))
  expect(lerRodada('c1')).toBeNull()
})

test('sem sessionStorage lerRodada devolve null e gravarRodada não quebra', () => {
  vi.stubGlobal('sessionStorage', undefined)
  expect(lerRodada('c1')).toBeNull()
  expect(() => gravarRodada(novaRodada('c1', 1))).not.toThrow()
})

test('gravarRodada não lança quando o armazenamento recusa', () => {
  vi.stubGlobal('sessionStorage', { ...armazenamento(), setItem: () => { throw new Error('quota') } })
  expect(() => gravarRodada(novaRodada('c1', 1))).not.toThrow()
})

test('progresso recomeça do zero depois de recomecarComPuladas e anda com o segundo passe', () => {
  let r = novaRodada('c', 5)
  r = registrar(r, 'A'); r = pular(r, 'B'); r = pular(r, 'C'); r = marcarSemTelefone(r, ['D'])
  const recomeco = recomecarComPuladas(r)
  expect(recomeco.anteriores).toBe(2)
  expect(progresso(recomeco)).toEqual({ feitas: 0, total: 2 })
  expect(progresso(pular(recomeco, 'B'))).toEqual({ feitas: 1, total: 2 })
  expect(progresso(registrar(pular(recomeco, 'B'), 'C'))).toEqual({ feitas: 2, total: 2 })
})

test('lerRodada exige anteriores numérico e não negativo', () => {
  const s = armazenamento()
  vi.stubGlobal('sessionStorage', s)
  const base = { consulta: 'c1', total: 3, registradas: [], puladas: [], semTelefone: [], atual: null }
  for (const anteriores of [undefined, 'x', -1, null]) {
    s.setItem(CHAVE_RODADA, JSON.stringify({ ...base, anteriores }))
    expect(lerRodada('c1')).toBeNull()
  }
  s.setItem(CHAVE_RODADA, JSON.stringify({ ...base, anteriores: 2 }))
  expect(lerRodada('c1')).toMatchObject({ anteriores: 2 })
})

test('descartarRodada apaga a rodada guardada, salvo quando manter diz que a empresa da vez fica', () => {
  const s = armazenamento()
  vi.stubGlobal('sessionStorage', s)
  gravarRodada(comAtual(novaRodada('c1', 3), lista[0]))
  const manter = vi.fn(() => true)
  descartarRodada(manter)
  expect(manter).toHaveBeenCalledWith(lista[0].id)
  expect(lerRodada('c1')).not.toBeNull()
  descartarRodada(() => false)
  expect(s.getItem(CHAVE_RODADA)).toBeNull()
  gravarRodada(novaRodada('c1', 3))
  const nunca = vi.fn(() => true)
  descartarRodada(nunca)
  expect(nunca).not.toHaveBeenCalled()
  expect(s.getItem(CHAVE_RODADA)).toBeNull()
  s.setItem(CHAVE_RODADA, '{quebrado')
  descartarRodada(() => true)
  expect(s.getItem(CHAVE_RODADA)).toBeNull()
})

test('descartarRodada não lança sem sessionStorage', () => {
  vi.stubGlobal('sessionStorage', undefined)
  expect(() => descartarRodada(() => false)).not.toThrow()
})
