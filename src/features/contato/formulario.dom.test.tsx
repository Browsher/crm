// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FormularioContato } from './formulario'
const gravar = vi.hoisted(() => vi.fn())
vi.mock('./acao', () => ({ registrarContatoAcao: gravar, prepararContatoAcao: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let host: HTMLDivElement, destino: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { sessionStorage.clear(); gravar.mockReset(); host = document.createElement('div'); destino = document.createElement('div'); document.body.append(host, destino); root = createRoot(host) })
afterEach(async () => { await act(async () => root.unmount()); host.remove(); destino.remove() })
const marcados = () => [...host.querySelectorAll<HTMLInputElement>('input[type=radio]')].filter(r => r.checked)
const dica = (botao: HTMLButtonElement) => { const id = botao.getAttribute('aria-describedby'); return id ? document.getElementById(id)?.textContent : undefined }

test('Prospecção abre sem resultado marcado e Registrar espera a escolha', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" />))
  expect(host.querySelectorAll('input[type=radio]').length).toBeGreaterThan(0)
  expect(marcados()).toHaveLength(0)
  const registrar = host.querySelector<HTMLButtonElement>('button[type=submit]')!
  expect(registrar.disabled).toBe(true)
  expect(dica(registrar)).toBe('Escolha o que aconteceu')
  await act(async () => host.querySelector<HTMLInputElement>('input[value=nao_atendeu]')!.click())
  expect(marcados().map(r => r.value)).toEqual(['nao_atendeu'])
  expect(registrar.disabled).toBe(false)
  expect(registrar.hasAttribute('aria-describedby')).toBe(false)
  expect(host.textContent).not.toContain('Escolha o que aconteceu')
})

test('a dica acompanha os botões no destino externo', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" destinoAcoes={destino} onCancel={vi.fn()} />))
  const registrar = destino.querySelector<HTMLButtonElement>('button[type=submit]')!
  expect(registrar.disabled).toBe(true)
  expect(dica(registrar)).toBe('Escolha o que aconteceu')
  expect(destino.textContent).toContain('Escolha o que aconteceu')
})

test('envio forçado sem resultado escolhido não chega ao servidor', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" />))
  await act(async () => host.querySelector('form')!.requestSubmit())
  expect(gravar).not.toHaveBeenCalled()
  expect(sessionStorage.getItem('crm:contato:v1:p') ?? '').not.toContain('"envio":{')
})

test('rascunho sem escolha restaurado da sessão não vira erro, e o antigo com Não liguei mantém a escolha', async () => {
  sessionStorage.setItem('crm:contato:v1:novo', JSON.stringify({ valor: { tipo: '', nota: 'Retomar', proximoPasso: '', proximoPassoData: '' }, envio: null }))
  await act(async () => root.render(<FormularioContato empresaId="novo" versao={2} fase="inicial" />))
  expect(host.textContent).not.toContain('Não foi possível recuperar as anotações desta aba.')
  expect(host.querySelector('textarea')!.value).toBe('Retomar')
  expect(marcados()).toHaveLength(0)
  sessionStorage.setItem('crm:contato:v1:antigo', JSON.stringify({ valor: { tipo: 'nao_liguei', nota: 'Antes', proximoPasso: '', proximoPassoData: '' }, envio: null }))
  await act(async () => root.render(<FormularioContato empresaId="antigo" versao={2} fase="inicial" />))
  expect(marcados().map(r => r.value)).toEqual(['nao_liguei'])
  expect(host.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false)
})

test('tipo inicial explícito continua marcado', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="negociacao" tipoInicial="acompanhamento" />))
  expect(marcados().map(r => r.value)).toEqual(['acompanhamento'])
  expect(host.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(false)
})

test('com rotuloSeguir, Registrar e próxima nasce desativado com a mesma dica e envia seguir', async () => {
  const salvo = vi.fn()
  gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } })
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" destinoAcoes={destino} onCancel={vi.fn()} onSaved={salvo} rotuloSeguir="Registrar e próxima" />))
  const botoes = () => [...destino.querySelectorAll<HTMLButtonElement>('button[type=submit]')]
  const seguir = () => botoes().find(b => b.textContent === 'Registrar e próxima')!
  expect(botoes().map(b => b.textContent)).toEqual(['Registrar', 'Registrar e próxima'])
  expect(seguir().disabled).toBe(true)
  expect(dica(seguir())).toBe('Escolha o que aconteceu')
  await act(async () => host.querySelector<HTMLInputElement>('input[value=nao_atendeu]')!.click())
  expect(seguir().disabled).toBe(false)
  expect(seguir().hasAttribute('aria-describedby')).toBe(false)
  await act(async () => seguir().click())
  expect(gravar).toHaveBeenCalledOnce()
  expect(salvo).toHaveBeenCalledOnce()
  expect(salvo.mock.calls[0][1].seguir).toBe(true)
})

test('Registrar continua enviando sem seguir, e sem rotuloSeguir não há segundo botão', async () => {
  const salvo = vi.fn()
  gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } })
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" onSaved={salvo} rotuloSeguir="Registrar e próxima" />))
  await act(async () => host.querySelector<HTMLInputElement>('input[value=nao_atendeu]')!.click())
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Registrar')!.click())
  expect(salvo.mock.calls[0][1].seguir).toBe(false)
  await act(async () => root.render(<FormularioContato empresaId="q" versao={2} fase="inicial" />))
  expect(host.textContent).not.toContain('Registrar e próxima')
  expect(host.querySelectorAll('button[type=submit]')).toHaveLength(1)
})

test('falha ao registrar por Registrar e próxima não avança e mantém o rascunho', async () => {
  const salvo = vi.fn()
  gravar.mockResolvedValue({ ok: false, erro: 'Esta empresa mudou.', motivo: 'conflito' })
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" onSaved={salvo} rotuloSeguir="Registrar e próxima" />))
  await act(async () => host.querySelector<HTMLInputElement>('input[value=nao_atendeu]')!.click())
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Registrar e próxima')!.click())
  expect(gravar).toHaveBeenCalledOnce()
  expect(salvo).not.toHaveBeenCalled()
  expect(host.textContent).toContain('Esta empresa mudou.')
  expect(sessionStorage.getItem('crm:contato:v1:p')).toContain('nao_atendeu')
})
