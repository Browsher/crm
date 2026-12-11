import { expect, test } from 'vitest'
import { decodificarSessaoContato, prepararEnvio, rascunhoInicial, rascunhoAlterado, type EnvioContato } from './rascunho'

test('rascunho inicial da Prospecção não tem tipo', () => {
  expect(rascunhoInicial(false)).toEqual({ tipo: '', nota: '', proximoPasso: '', proximoPassoData: '', proximoPassoHora: '', telefone: '', canal: '' })
  expect(rascunhoAlterado(rascunhoInicial(false))).toBe(false)
})

test('rascunho com posse continua em acompanhamento', () => expect(rascunhoInicial(true).tipo).toBe('acompanhamento'))

test('sessão com tipo vazio e sessão antiga com nao_liguei são lidas sem erro', () => {
  const vazia = decodificarSessaoContato(JSON.stringify({ valor: { tipo: '', nota: '', proximoPasso: '', proximoPassoData: '' } }))
  expect(vazia.erro).toBeUndefined()
  expect(vazia.valor?.tipo).toBe('')
  const antiga = decodificarSessaoContato(JSON.stringify({ valor: { tipo: 'nao_liguei', nota: '', proximoPasso: '', proximoPassoData: '' } }))
  expect(antiga.erro).toBeUndefined()
  expect(antiga.valor?.tipo).toBe('nao_liguei')
  expect(decodificarSessaoContato(JSON.stringify({ valor: { tipo: 'inventado', nota: '', proximoPasso: '', proximoPassoData: '' } })).erro).toBe(true)
})

test('rascunhoAlterado compara com o ponto de partida sem escolha', () => {
  expect(rascunhoAlterado({ ...rascunhoInicial(false), tipo: 'nao_liguei' })).toBe(true)
})

test('qualquer campo ou escolha diferente identifica anotações a preservar', () => {
  for (const campo of ['nota', 'proximoPasso', 'proximoPassoData']) {
    expect(rascunhoAlterado({ ...rascunhoInicial(false), [campo]: ' ' })).toBe(true)
  }
  expect(rascunhoAlterado({ ...rascunhoInicial(false), tipo: 'interessado' })).toBe(true)
})

test('baseline de acompanhamento intocado e editado/revertido', () => {
  const inicial=rascunhoInicial(true)
  expect(rascunhoAlterado(inicial,inicial)).toBe(false)
  expect(rascunhoAlterado({...inicial,nota:'Editar'},inicial)).toBe(true)
  expect(rascunhoAlterado({...inicial},inicial)).toBe(false)
})

test('envio sem resultado escolhido não é preparado', () => {
  expect(() => prepararEnvio(null, 1, rascunhoInicial(false))).toThrow('Escolha o que aconteceu')
  expect(prepararEnvio(null, 1, { ...rascunhoInicial(false), tipo: 'nao_atendeu' }).valor.tipo).toBe('nao_atendeu')
})

// Fatia 2: número usado, canal e hora.
const ANTIGO = { tipo: 'nao_atendeu' as const, nota: 'Caixa postal', proximoPasso: '', proximoPassoData: '' }

test('rascunho inicial tem número, canal e hora vazios', () => {
  expect(rascunhoInicial(false)).toMatchObject({ proximoPassoHora: '', telefone: '', canal: '' })
})

test('rascunho antigo, sem os três campos, é lido com vazio; tipo errado é erro', () => {
  const lido = decodificarSessaoContato(JSON.stringify({ valor: ANTIGO, envio: { chave: 'k', versao: 3, valor: ANTIGO } }))
  expect(lido.erro).toBeUndefined()
  expect(lido.valor).toEqual({ ...ANTIGO, proximoPassoHora: '', telefone: '', canal: '' })
  expect(decodificarSessaoContato(JSON.stringify({ valor: { ...ANTIGO, telefone: 11 } })).erro).toBe(true)
  expect(decodificarSessaoContato(JSON.stringify({ valor: { ...ANTIGO, canal: 'sms' } })).erro).toBe(true)
  expect(decodificarSessaoContato(JSON.stringify({ valor: { ...ANTIGO, proximoPassoHora: null } })).erro).toBe(true)
})

test('envio salvo antes desta fatia volta igual quando o valor é o mesmo', () => {
  // Como ficou gravado na sessão antes da fatia 2: sem os três campos.
  const anterior = { chave: 'k', versao: 3, valor: ANTIGO } as unknown as EnvioContato
  expect(prepararEnvio(anterior, 9, { ...ANTIGO, proximoPassoHora: '', telefone: '', canal: '' })).toBe(anterior)
})

test('hora sem data vira vazio e mensagem enviada leva canal whatsapp', () => {
  const envio = prepararEnvio(null, 1, { ...rascunhoInicial(false), tipo: 'mensagem_enviada', proximoPassoHora: '15:00', telefone: '11987651201' })
  expect(envio.valor).toMatchObject({ proximoPassoHora: '', telefone: '11987651201', canal: 'whatsapp' })
  const comData = prepararEnvio(null, 1, { ...rascunhoInicial(false), tipo: 'retornar_depois', proximoPassoData: '2026-12-15', proximoPassoHora: '15:00', canal: 'ligacao' })
  expect(comData.valor).toMatchObject({ proximoPassoHora: '15:00', canal: 'ligacao' })
})

test('rascunhoAlterado ignora campos novos ausentes', () => {
  expect(rascunhoAlterado(ANTIGO as never, { ...rascunhoInicial(false), tipo: 'nao_atendeu', nota: 'Caixa postal' })).toBe(false)
})
