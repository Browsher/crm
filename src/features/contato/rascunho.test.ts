import { expect, test } from 'vitest'
import { decodificarSessaoContato, prepararEnvio, rascunhoInicial, rascunhoAlterado } from './rascunho'

test('rascunho inicial da Prospecção não tem tipo', () => {
  expect(rascunhoInicial(false)).toEqual({ tipo: '', nota: '', proximoPasso: '', proximoPassoData: '' })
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
  expect(rascunhoAlterado({ tipo: 'nao_liguei', nota: '', proximoPasso: '', proximoPassoData: '' })).toBe(true)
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
