import { describe, expect, test } from 'vitest'
import { DESFECHO_SUGERIDO, EXIGE_POSSE, ROTULO, TIPOS_CONTATO, ehTipo } from './tipos'

describe('TIPOS_CONTATO', () => {
  test('tem os sete tipos da spec, e nenhum a mais', () => {
    expect([...TIPOS_CONTATO]).toEqual([
      'nao_liguei',
      'nao_atendeu',
      'mensagem_enviada',
      'retornar_depois',
      'sem_interesse',
      'interessado',
      'acompanhamento',
    ])
  })

  test('todo tipo tem rotulo e desfecho sugerido', () => {
    for (const t of TIPOS_CONTATO) {
      expect(ROTULO[t]).toBeTruthy()
      expect(['nenhum', 'assumir', 'devolver']).toContain(DESFECHO_SUGERIDO[t])
    }
  })

  // O único tipo de posse. Se algum dia outro entrar, este teste obriga a
  // decidir conscientemente em vez de deixar acontecer.
  test('acompanhamento e o unico tipo de posse', () => {
    const dePosse = TIPOS_CONTATO.filter((t) => EXIGE_POSSE[t])
    expect(dePosse).toEqual(['acompanhamento'])
  })

  test('interessado e retorno assumem; outros de reserva devolvem', () => {
    expect(DESFECHO_SUGERIDO.interessado).toBe('assumir')
    expect(DESFECHO_SUGERIDO.nao_liguei).toBe('devolver')
    expect(DESFECHO_SUGERIDO.nao_atendeu).toBe('devolver')
    expect(DESFECHO_SUGERIDO.retornar_depois).toBe('assumir')
    expect(DESFECHO_SUGERIDO.sem_interesse).toBe('devolver')
    expect(DESFECHO_SUGERIDO.acompanhamento).toBe('nenhum')
    expect(DESFECHO_SUGERIDO.mensagem_enviada).toBe('devolver')
  })

  test('mandei mensagem vem logo depois de não atendeu, com o rótulo da spec', () => {
    expect(TIPOS_CONTATO[2]).toBe('mensagem_enviada')
    expect(ROTULO.mensagem_enviada).toBe('Mandei mensagem no WhatsApp')
  })
})

describe('ehTipo', () => {
  test('aceita tipo da lista', () => {
    expect(ehTipo('nao_liguei')).toBe(true)
  })

  test('recusa tipo fora da lista — e e a UNICA defesa que existe, porque o banco so exige nao-vazio', () => {
    expect(ehTipo('inventado')).toBe(false)
  })

  // Includes sobre tupla, não indexação de objeto: sem isso 'toString' passaria.
  test('nome de propriedade herdada nao e tipo', () => {
    expect(ehTipo('toString')).toBe(false)
  })
})
