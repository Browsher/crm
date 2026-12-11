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

// Fatia 2: número usado, hora e avisos do retorno automático.
const campo = <T extends Element>(seletor: string) => host.querySelector<T>(seletor)!
function digitar(el: HTMLInputElement | HTMLSelectElement, valor: string) {
  const prototipo = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(prototipo, 'value')!.set!.call(el, valor)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}
const DOIS = ['11987651201', '11977776666']

test('Número usado só aparece com telefones e numeroEscolhido o preenche com o canal', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" />))
  expect(host.querySelector('select[name=telefone]')).toBeNull()
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" telefones={DOIS} />))
  const select = () => campo<HTMLSelectElement>('select[name=telefone]')
  expect([...select().options].map(o => o.textContent)).toEqual(['Não informar', '(11) 98765-1201', '(11) 97777-6666'])
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" telefones={DOIS} numeroEscolhido={{ telefone: '11977776666', canal: 'ligacao', marca: 1 }} />))
  expect(select().value).toBe('11977776666')
  expect(host.textContent).toContain('· ligação')
  await act(async () => digitar(select(), '11987651201'))
  expect(select().value).toBe('11987651201')
  expect(host.textContent).not.toContain('· ligação')
})

test('Mandei mensagem no WhatsApp vem depois de Liguei, não falei e põe o canal WhatsApp', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" telefones={DOIS} />))
  const valores = [...host.querySelectorAll<HTMLInputElement>('input[type=radio]')].map(r => r.value)
  expect(valores.indexOf('mensagem_enviada')).toBe(valores.indexOf('nao_atendeu') + 1)
  await act(async () => campo<HTMLInputElement>('input[value=mensagem_enviada]').click())
  expect(host.textContent).toContain('· WhatsApp')
})

test('hora fica desabilitada sem data e some quando a data é apagada', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" />))
  const hora = () => campo<HTMLInputElement>('input[name=proximoPassoHora]')
  const data = () => campo<HTMLInputElement>('input[name=proximoPassoData]')
  expect(hora().type).toBe('time')
  expect(hora().disabled).toBe(true)
  await act(async () => digitar(data(), '2026-12-15'))
  expect(hora().disabled).toBe(false)
  await act(async () => digitar(hora(), '15:00'))
  expect(hora().value).toBe('15:00')
  await act(async () => digitar(data(), ''))
  expect(hora().value).toBe('')
  expect(hora().disabled).toBe(true)
})

test('sem data, avisa quando volta sozinho ou que o retorno combinado continua', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-11T15:00:00Z')) // sexta em São Paulo
  try {
    await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" />))
    await act(async () => campo<HTMLInputElement>('input[value=nao_atendeu]').click())
    expect(host.textContent).toContain('Sem data, volta no seu Meu dia em 15/12 para tentar de novo.')
    await act(async () => campo<HTMLInputElement>('input[value=mensagem_enviada]').click())
    expect(host.textContent).toContain('Sem data, volta no seu Meu dia em 14/12 para tentar de novo.')
    await act(async () => digitar(campo<HTMLInputElement>('input[name=proximoPassoData]'), '2026-12-20'))
    expect(host.textContent).not.toContain('Sem data, volta')
    await act(async () => root.render(<FormularioContato empresaId="q" versao={2} fase="negociacao" retornoCombinado={{ data: '2026-12-12', hora: '15:00' }} />))
    await act(async () => campo<HTMLInputElement>('input[value=nao_atendeu]').click())
    expect(host.textContent).toContain('Seu retorno de 12/12 às 15:00 continua marcado.')
    expect(host.textContent).not.toContain('Sem data, volta')
    await act(async () => root.render(<FormularioContato empresaId="c" versao={2} fase="cliente" />))
    await act(async () => campo<HTMLInputElement>('input[value=nao_atendeu]').click())
    expect(host.textContent).not.toMatch(/Sem data, volta|continua marcado/)
  } finally { vi.useRealTimers() }
})

test('o envio leva número, canal e hora', async () => {
  gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } })
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" telefones={DOIS} numeroEscolhido={{ telefone: '11987651201', canal: 'ligacao', marca: 7 }} />))
  await act(async () => campo<HTMLInputElement>('input[value=retornar_depois]').click())
  await act(async () => digitar(campo<HTMLInputElement>('input[name=proximoPassoData]'), '2026-12-15'))
  await act(async () => digitar(campo<HTMLInputElement>('input[name=proximoPassoHora]'), '15:00'))
  await act(async () => campo<HTMLButtonElement>('button[type=submit]').click())
  const form = gravar.mock.calls[0][1] as FormData
  expect([form.get('telefone'), form.get('canal'), form.get('proximoPassoHora')]).toEqual(['11987651201', 'ligacao', '15:00'])
})

test('com o formulário escondido (empresa a contatar), clicar em Ligar não cria rascunho', async () => {
  const rascunho = vi.fn()
  await act(async () => root.render(<FormularioContato empresaId="oculta" versao={2} fase="inicial" somenteConfirmacao onDraftChange={rascunho}
    telefones={DOIS} numeroEscolhido={{ telefone: '11987651201', canal: 'ligacao', marca: 1 }} />))
  expect(sessionStorage.getItem('crm:contato:v1:oculta')).toBeNull()
  expect(rascunho).not.toHaveBeenCalled()
})

test('sair de Mandei mensagem devolve o canal do último clique, ou nenhum', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={2} fase="inicial" telefones={DOIS} numeroEscolhido={{ telefone: '11987651201', canal: 'ligacao', marca: 1 }} />))
  await act(async () => campo<HTMLInputElement>('input[value=mensagem_enviada]').click())
  expect(host.textContent).toContain('· WhatsApp')
  await act(async () => campo<HTMLInputElement>('input[value=nao_atendeu]').click())
  expect(host.textContent).toContain('· ligação')
  expect(host.textContent).not.toContain('· WhatsApp')
  await act(async () => root.render(<FormularioContato empresaId="q" versao={2} fase="inicial" />))
  await act(async () => campo<HTMLInputElement>('input[value=mensagem_enviada]').click())
  await act(async () => campo<HTMLInputElement>('input[value=nao_atendeu]').click())
  expect(host.textContent).not.toMatch(/· (WhatsApp|ligação)/)
})
