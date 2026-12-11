import { expect, test } from 'vitest'
import { DIAS_TENTAR_DE_NOVO, dataHoraCurta, dataTentarDeNovo, somarDiasUteis, textoTentativas } from './tentativas'

// Referência: 10/12/2026 é quinta-feira.
test.each([
  ['2026-12-10', 2, '2026-12-14'], // quinta + 2 → segunda
  ['2026-12-11', 2, '2026-12-15'], // sexta + 2 → terça
  ['2026-12-12', 2, '2026-12-15'], // sábado + 2 → terça
  ['2026-12-13', 1, '2026-12-14'], // domingo + 1 → segunda
  ['2026-12-09', 1, '2026-12-10'], // quarta + 1 → quinta
  ['2026-12-11', 1, '2026-12-14'], // sexta + 1 → segunda
  ['2026-12-31', 1, '2027-01-01'], // virada de ano: feriado conta como dia útil
])('somarDiasUteis(%s, %i) = %s', (data, dias, esperado) => {
  expect(somarDiasUteis(data, dias)).toBe(esperado)
})

test('não atendeu volta em 2 dias úteis, mensagem em 1', () => {
  expect(DIAS_TENTAR_DE_NOVO).toEqual({ nao_atendeu: 2, mensagem_enviada: 1 })
  expect(dataTentarDeNovo('2026-12-11', 'nao_atendeu')).toBe('2026-12-15')
  expect(dataTentarDeNovo('2026-12-11', 'mensagem_enviada')).toBe('2026-12-14')
})

test('textoTentativas', () => {
  expect(textoTentativas(1)).toBe('1 tentativa')
  expect(textoTentativas(3)).toBe('3 tentativas')
})

test('dataHoraCurta', () => {
  expect(dataHoraCurta('2026-12-12', '15:00')).toBe('12/12 às 15:00')
  expect(dataHoraCurta('2026-12-12', null)).toBe('12/12')
})
