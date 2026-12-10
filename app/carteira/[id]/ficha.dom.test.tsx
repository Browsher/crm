// @vitest-environment jsdom

import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { EmpresaComigo } from '@/src/lib/agenda-atendimento'
import type { Contato } from '@/src/features/contato/historico'
import { RegistrarVisita } from '../../fila/localizar/registrar-visita'

const substituirRota = vi.hoisted(() => vi.fn())
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), back: vi.fn(), refresh: vi.fn(), replace: substituirRota }) }))
vi.mock('@/src/components/crm/tema', () => ({ useTemaCrm: () => 'light' }))
const acao = vi.hoisted(() => ({ executar: (async () => ({ erro: null, ok: false })) as (...args: unknown[]) => Promise<{ erro: string | null; ok: boolean }> }))
vi.mock('@/src/features/contato/acao', () => ({ registrarContatoAcao: (anterior: unknown, form: unknown) => acao.executar(anterior, form), prepararContatoAcao: async () => ({ok:true,fase:'negociacao',empresa:{versao:2,situacao:'primeiro_contato'}}) }))
const registrarVisita = vi.hoisted(() => vi.fn<(empresaId: string) => Promise<{ erro: string | null }>>(async () => ({ erro: null })))
vi.mock('../../fila/localizar/registrar-visita-acao', () => ({ registrarVisitaAcao: registrarVisita }))

const { Ficha } = await import('./ficha')

const EMPRESA: EmpresaComigo = {
  id:'a',cnpj:'11222333000181',razaoSocial:'Aurora',nomeFantasia:null,cnaePrincipal:null,
  ultimoContato:null,contatoNome:null,telefone:'11999999999',telefones:['11999999999'],whatsappConfirmado:null,email:null,cep:null,endereco:null,
  situacao: 'atendimento', versao: 1, reservadoAte:null,posse:true,proximoPasso:null,proximoPassoData:null,situacaoRetorno:'sem_data',vencido:false,
}

let raiz: ReturnType<typeof createRoot> | null = null
let host: HTMLDivElement | null = null
afterEach(async () => {
  if (raiz) await act(async () => raiz?.unmount())
  host?.remove()
  raiz = null
  host = null
  sessionStorage.clear()
  history.replaceState(null, '', '/')
  vi.restoreAllMocks()
  registrarVisita.mockClear()
  substituirRota.mockClear()
})

async function renderizar(empresa: EmpresaComigo, cliente: boolean, contatos: Contato[] = [], fundo?: ReactNode, visita?: ReactNode) {
  await act(async () => raiz?.render(<Ficha usuarioId="teste" empresa={empresa} cliente={cliente} contatos={contatos} fundo={fundo} visita={visita} voltarPara="/carteira?nome=Aurora" />))
}

async function montar(empresa = EMPRESA, cliente = false, contatos: Contato[] = [], visita?: ReactNode) {
  host = document.createElement('div')
  document.body.append(host)
  raiz = createRoot(host)
  await renderizar(empresa, cliente, contatos, undefined, visita)
  return host
}

const contato: Contato = { id: 'contato', tipo: 'acompanhamento', nota: 'Retornar ao cliente', autor: null, proximoPasso: null, proximoPassoData: null, criadoEm: new Date('2026-10-01T12:00:00Z') }
const venda: Contato = { ...contato, id: 'venda', tipo: 'venda_registrada', nota: 'Compra anterior', venda: { centavos: '12550', data: '2026-10-01' } }

async function clicarNaFicha(nome: string | RegExp, escopo: ParentNode = document) {
  const botao = [...escopo.querySelectorAll('button')].find(b => typeof nome === 'string' ? b.textContent === nome : nome.test(b.textContent ?? ''))
  expect(botao).toBeDefined()
  await act(async () => botao!.click())
}

describe('Lateral do cliente', () => {
  test('na ficha direta, Fechar volta à Carteira filtrada sem repetir o link no painel', async () => {
    await montar({ ...EMPRESA, situacao: 'cliente' }, true)
    const lateral = document.querySelector('[data-painel-lateral]')!
    expect(lateral.querySelector('a[href="/carteira?nome=Aurora"]')).toBeNull()
    await clicarNaFicha('Fechar', lateral)
    expect(substituirRota).toHaveBeenCalledWith('/carteira?nome=Aurora')
  })

  test('menu troca níveis de dados no mesmo painel e devolve o foco ao item anterior', async () => {
    await montar({ ...EMPRESA, situacao: 'cliente', contatoNome: 'Dona Aurora' }, true)
    const lateral = document.querySelector('[data-painel-lateral]')!
    expect(lateral).not.toBeNull()
    const menu = lateral.querySelector('nav')!
    expect([...menu.querySelectorAll('button')].map(b => b.textContent)).toEqual(['Atendimento e próximo passo', 'Dados da empresa', 'Histórico'])
    await clicarNaFicha('Dados da empresa', lateral)
    expect(document.querySelector('[data-painel-lateral]')).toBe(lateral)
    expect([...lateral.querySelectorAll('nav button')].map(b => b.textContent)).toEqual(['Contato e localização', 'Cadastro e origem', 'Atividades e sócios'])
    await clicarNaFicha('Contato e localização', lateral)
    expect(lateral.textContent).toContain('Dona Aurora')
    await clicarNaFicha('Voltar', lateral)
    expect(document.activeElement?.textContent).toBe('Contato e localização')
    await clicarNaFicha('Voltar', lateral)
    expect(document.activeElement?.textContent).toBe('Dados da empresa')
  })

  test('histórico mantém o filtro e recebe a tarefa de venda na mesma lateral', async () => {
    await montar({ ...EMPRESA, situacao: 'cliente' }, true, [contato, venda])
    const lateral = document.querySelector('[data-painel-lateral]')!
    expect(lateral).not.toBeNull()
    await clicarNaFicha('Histórico', lateral)
    await clicarNaFicha(/^Vendas/, lateral)
    await clicarNaFicha('Registrar venda', lateral.querySelector('[data-painel-rodape]')!)
    expect(document.querySelectorAll('[data-painel-lateral]')).toHaveLength(1)
    expect(document.querySelector('[data-painel-lateral]')).toBe(lateral)
    expect(lateral.querySelector('input[name=valor]')).not.toBeNull()
    await clicarNaFicha('Voltar', lateral)
    expect(lateral.querySelector('button[aria-pressed=true]')?.textContent).toMatch(/^Vendas/)
    expect(lateral.textContent).toContain('Compra anterior')
    expect(lateral.textContent).not.toContain('Retornar ao cliente')
  })

  test('atendimento protege o rascunho com confirmação central e deixa ações no rodapé', async () => {
    await montar({ ...EMPRESA, situacao: 'cliente' }, true)
    const lateral = document.querySelector('[data-painel-lateral]')!
    expect(lateral).not.toBeNull()
    await clicarNaFicha('Atendimento e próximo passo', lateral)
    await clicarNaFicha('Registrar atendimento', lateral)
    const nota = lateral.querySelector('textarea')!
    expect(nota).toBe(document.activeElement)
    expect(lateral.querySelector('[data-painel-rodape] button[type=submit]')?.textContent).toBe('Salvar atendimento')
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(nota, 'Rascunho protegido')
      nota.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    const confirmacao = document.querySelector('[data-slot=dialog-content]')!
    expect(lateral.contains(confirmacao)).toBe(false)
    expect(confirmacao.textContent).toContain('Descartar alterações?')
    await clicarNaFicha('Continuar editando', confirmacao)
    expect(lateral.querySelector('textarea')).toBe(nota)
    expect(nota.value).toBe('Rascunho protegido')
  })

  test('repetir Voltar na confirmação devolve o foco ao controle que abriu o descarte', async () => {
    await montar({ ...EMPRESA, situacao: 'cliente' }, true)
    const lateral = document.querySelector('[data-painel-lateral]')!
    await clicarNaFicha('Atendimento e próximo passo', lateral)
    await clicarNaFicha('Registrar atendimento', lateral)
    const nota = lateral.querySelector('textarea')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(nota, 'Rascunho protegido')
      nota.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(document.activeElement).toBe(nota)
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    expect(document.activeElement?.textContent).toBe('Continuar editando')
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    await clicarNaFicha('Continuar editando', document.querySelector('[data-slot=dialog-content]')!)
    await vi.waitFor(() => expect(document.activeElement).toBe(nota))
    expect(nota.value).toBe('Rascunho protegido')
  })

  test('cliente em Sem interesse conserva histórico e pode confirmar o envio anterior, sem criar trabalho', async () => {
    const valor = { tipo: 'acompanhamento', nota: 'Nota pendente', proximoPasso: '', proximoPassoData: '' }
    sessionStorage.setItem('crm:contato:v1:a', JSON.stringify({ valor, envio: { chave: 'original', versao: 2, valor } }))
    await montar({ ...EMPRESA, situacao: 'sem_interesse' }, true, [contato])
    const lateral = document.querySelector('[data-painel-lateral]')!
    await clicarNaFicha('Histórico', lateral)
    expect(lateral.textContent).toContain('Retornar ao cliente')
    await clicarNaFicha('Voltar', lateral)
    await clicarNaFicha('Atendimento e próximo passo', lateral)
    expect(lateral.textContent).toContain('Retome o atendimento antes de registrar novo trabalho.')
    expect([...lateral.querySelectorAll('button')].find(b => b.textContent === 'Registrar atendimento')?.disabled).toBe(true)
    expect([...lateral.querySelectorAll('button')].some(b => b.textContent === 'Registrar venda')).toBe(false)
    await clicarNaFicha('Conferir atendimento anterior', lateral)
    expect(lateral.querySelector('textarea')?.readOnly).toBe(true)
    expect(lateral.querySelector('[data-painel-rodape] button[type=submit]')?.textContent).toBe('Confirmar envio anterior')
  })
})

describe('Ficha no navegador', () => {
  test('revalida a primeira venda de um prospecto sem edição e mostra a carteira e a recompra', async () => {
    const tela = await montar()
    expect(tela.textContent).toContain('Em prospecção')
    await renderizar({ ...EMPRESA, situacao: 'cliente' }, true, [venda], <main>Minha carteira</main>)
    expect(tela.textContent).toContain('Minha carteira')
    const lateral = document.querySelector('[data-painel-lateral]')
    expect(lateral?.textContent).toContain('Registrar venda')
    expect(tela.textContent).not.toContain('Em prospecção')
  })

  test('a mesma visita fica montada quando a primeira venda muda a composição', async () => {
    await montar(EMPRESA, false, [], <RegistrarVisita empresaId={EMPRESA.id} />)
    expect(registrarVisita).toHaveBeenCalledOnce()
    await renderizar({ ...EMPRESA, situacao: 'cliente' }, true, [venda], <main>Minha carteira</main>, <RegistrarVisita empresaId={EMPRESA.id} />)
    expect(document.querySelector('[data-painel-lateral]')).not.toBeNull()
    expect(registrarVisita).toHaveBeenCalledOnce()
    expect(registrarVisita).toHaveBeenCalledWith(EMPRESA.id)
  })

  test('conserva a edição legada até retirar a guarda e só então troca para a ficha do cliente', async () => {
    const voltar = vi.spyOn(history, 'back').mockImplementation(() => {})
    const tela = await montar()
    await clicarNaFicha('Registrar atendimento', tela)
    const nota = tela.querySelector('textarea')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(nota, 'Nota anterior à venda')
      nota.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await renderizar({ ...EMPRESA, situacao: 'cliente' }, true, [venda], <main>Minha carteira</main>)
    expect(tela.querySelector('textarea')).toBe(nota)
    expect(nota.value).toBe('Nota anterior à venda')
    expect(document.querySelector('[data-painel-lateral]')).toBeNull()
    await clicarNaFicha('Cancelar atendimento', tela)
    await clicarNaFicha('Descartar e continuar')
    expect(voltar).toHaveBeenCalledOnce()
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    expect(tela.textContent).toContain('Minha carteira')
    expect(document.querySelector('[data-painel-lateral]')?.textContent).toContain('Registrar venda')
  })

  test('mostra uma vez na nova lateral o recibo do atendimento iniciado em prospecção', async () => {
    vi.spyOn(history, 'back').mockImplementation(() => {})
    const executarAnterior = acao.executar
    let confirmar!: (estado: { ok: true; erro: null }) => void
    const resposta = new Promise<{ ok: true; erro: null }>(resolve => { confirmar = resolve })
    const executar = vi.fn(() => resposta)
    acao.executar = executar
    try {
      const tela = await montar()
      await clicarNaFicha('Registrar atendimento', tela)
      await act(async () => tela.querySelector<HTMLInputElement>('input[value=nao_atendeu]')!.click())
      await act(async () => tela.querySelector('form')!.requestSubmit())
      expect(executar).toHaveBeenCalledOnce()

      await renderizar({ ...EMPRESA, situacao: 'cliente' }, true, [venda], <main>Minha carteira</main>)
      expect(tela.querySelector('form')).not.toBeNull()
      expect(document.querySelector('[data-painel-lateral]')).toBeNull()

      await act(async () => confirmar({ ok: true, erro: null }))
      await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
      const lateral = document.querySelector('[data-painel-lateral]')
      expect(tela.querySelector('form')).toBeNull()
      expect(lateral).not.toBeNull()
      const recibos = [...document.querySelectorAll('[role=status]')].filter(p => p.textContent === 'Atendimento registrado.')
      expect(recibos).toHaveLength(1)
      expect(lateral?.contains(recibos[0])).toBe(true)
    } finally { acao.executar = executarAnterior }
  })

  test('arquivada confirma somente o envio desconhecido da aba, sem abrir novo registro', async () => {
    const valor={tipo:'nao_liguei',nota:'Sem resposta',proximoPasso:'Retornar',proximoPassoData:'2030-10-01'}
    const salvo=JSON.stringify({valor,envio:{chave:'original',versao:2,valor}})
    sessionStorage.setItem('crm:contato:v1:a',salvo)
    const tela=await montar({...EMPRESA,situacao:'sem_interesse'})
    expect([...tela.querySelectorAll('button')].find(b=>b.textContent==='Confirmar envio anterior')?.disabled).toBe(false)
    expect([...tela.querySelectorAll('button')].find(b=>b.textContent==='Registrar atendimento')?.disabled).toBe(true)
    expect(sessionStorage.getItem('crm:contato:v1:a')).toBe(salvo)
    expect(tela.querySelector<HTMLTextAreaElement>('textarea')?.readOnly).toBe(true)
  })
  test('descarte externo preserva comando desconhecido e permite fechar mantendo trabalho', async () => {
    vi.spyOn(history,'back').mockImplementation(()=>{})
    const valor={tipo:'acompanhamento',nota:'Sem resposta',proximoPasso:'Retornar',proximoPassoData:'2030-10-01'}
    const salvo=JSON.stringify({valor,envio:{chave:'original',versao:2,valor}})
    sessionStorage.setItem('crm:contato:v1:a',salvo)
    const tela=await montar()
    const clicar=async(nome:string)=>act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent===nome)!.click())
    await clicar('Registrar atendimento');await clicar('Cancelar atendimento');await clicar('Descartar e continuar')
    expect(document.body.textContent).toContain('Confirme o envio anterior')
    expect(sessionStorage.getItem('crm:contato:v1:a')).toBe(salvo)
    await clicar('Fechar mantendo rascunho')
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    expect(tela.querySelector('form')).toBeNull()
    expect(sessionStorage.getItem('crm:contato:v1:a')).toBe(salvo)
    vi.restoreAllMocks()
  })
  test('abre o editor real e move o foco para a nota', async () => {
    const tela = await montar()
    await act(async () => [...tela.querySelectorAll('button')].find(b => b.textContent === 'Registrar atendimento')?.click())
    expect(tela.querySelector('form[data-visual="fila"]')).not.toBeNull()
    expect(tela.querySelector('textarea')).toBe(document.activeElement)
    expect(tela.querySelector('[name=desfecho]')).toBeNull()
  })

  test('cancelar descarte preserva rascunho e empresa selecionada', async () => {
    const tela = await montar()
    await act(async () => [...tela.querySelectorAll('button')].find(b => b.textContent === 'Registrar atendimento')?.click())
    const nota = tela.querySelector('textarea')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(nota, 'Não perder')
      nota.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const evento = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(evento)
    expect(evento.defaultPrevented).toBe(true)
    await act(async () => [...tela.querySelectorAll('button')].find(b => b.textContent === 'Cancelar atendimento')?.click())
    expect(document.body.textContent).toContain('Descartar as alterações?')
    await act(async () => [...document.body.querySelectorAll('button')].find(b => b.textContent === 'Cancelar')?.click())
    expect(tela.querySelector('textarea')?.value).toBe('Não perder')
    const historico = [...tela.querySelectorAll<HTMLButtonElement>('[role=tab]')].find(b => b.textContent === 'Histórico')
    expect(historico).toBeTruthy()
    await act(async () => historico!.click())
    expect(tela.querySelector('textarea')).toBe(nota)
    expect(nota.value).toBe('Não perder')
    expect(new FormData(tela.querySelector<HTMLFormElement>('form[data-visual="fila"]')!).get('id')).toBe(EMPRESA.id)
    // Em prospecção o resultado começa sem escolha; o rascunho preservado também.
    expect(new FormData(tela.querySelector<HTMLFormElement>('form[data-visual="fila"]')!).get('tipo')).toBeNull()
    expect(tela.querySelector('[name=posse]')).toBeNull()
  })

  test('voltar do navegador pede confirmação quando existe rascunho', async () => {
    const tela = await montar()
    await act(async () => [...tela.querySelectorAll('button')].find(b => b.textContent === 'Registrar atendimento')?.click())
    const nota = tela.querySelector('textarea')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(nota, 'Rascunho')
      nota.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    expect(document.body.textContent).toContain('Descartar as alterações?')
    expect(tela.querySelector('textarea')?.value).toBe('Rascunho')
  })

  test('voltar durante envio mantém o editor e não abre descarte', async () => {
    let concluir!: (estado: { erro: string | null; ok: boolean }) => void
    acao.executar = () => new Promise<{ erro: string | null; ok: boolean }>(resolve => { concluir = resolve })
    const tela = await montar()
    await act(async () => [...tela.querySelectorAll('button')].find(b => b.textContent === 'Registrar atendimento')?.click())
    const preencher = async (campo: HTMLInputElement | HTMLTextAreaElement, valor: string) => act(async () => {
      const prototipo = campo instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(prototipo, 'value')!.set!.call(campo, valor)
      campo.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => tela.querySelector<HTMLInputElement>('input[value=nao_atendeu]')!.click())
    await preencher(tela.querySelector('textarea')!, 'Em gravação')
    await preencher(tela.querySelector<HTMLInputElement>('input[name="proximoPasso"]')!, 'Retornar')
    await preencher(tela.querySelector<HTMLInputElement>('input[name="proximoPassoData"]')!, '2030-10-01')
    await act(async () => [...tela.querySelectorAll('button')].find(b => b.textContent === 'Registrar')?.click())
    for (let tentativa = 0; tentativa < 5 && ![...tela.querySelectorAll('button')].some(b => b.textContent === 'Registrando…'); tentativa++) {
      await act(async () => new Promise(resolve => setTimeout(resolve, 0)))
    }
    expect([...tela.querySelectorAll('button')].find(b => b.textContent === 'Registrando…')?.disabled).toBe(true)
    await act(async () => window.dispatchEvent(new PopStateEvent('popstate')))
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(tela.querySelector('textarea')?.value).toBe('Em gravação')
    await act(async () => concluir({ erro: 'Falha temporária', ok: false }))
    acao.executar = async () => ({ erro: null, ok: false })
  })
})


test('histórico vazio informa título e explicação sem criar uma operação', async () => {
  const tela = await montar()
  await act(async () => [...tela.querySelectorAll<HTMLButtonElement>('[role=tab]')].find(b => b.textContent === 'Histórico')!.click())
  const painel = tela.querySelector('[role=tabpanel]:not([hidden])')!
  expect(painel.querySelector('h3')?.textContent).toBe('Ainda não há uma atividade registrada.')
  expect(painel.textContent).toContain('Os atendimentos registrados nesta empresa aparecerão aqui.')
  expect(painel.querySelector('a, button')).toBeNull()
})

test('acompanhamento intocado fecha sem descarte usando baseline da abertura',async()=>{
 const tela=await montar({...EMPRESA,situacao:'primeiro_contato'})
 const clicar=async(nome:string)=>act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent===nome)!.click())
 await clicar('Registrar atendimento')
 expect(tela.querySelector<HTMLInputElement>('input[value=acompanhamento]')?.checked).toBe(true)
 await clicar('Cancelar atendimento')
 expect(document.body.textContent).not.toContain('Descartar as alterações?')
 expect(tela.querySelector('form')).toBeNull()
})

test('reverter edição para acompanhamento inicial remove pedido de descarte',async()=>{
 vi.spyOn(history,'back').mockImplementation(()=>{})
 const tela=await montar({...EMPRESA,situacao:'primeiro_contato'})
 const clicar=async(nome:string)=>act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent===nome)!.click())
 await clicar('Registrar atendimento')
 const campo=tela.querySelector('textarea')!
 for(const texto of ['Mudança','']){
  await act(async()=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(campo,texto);campo.dispatchEvent(new Event('input',{bubbles:true}))})
 }
 await clicar('Cancelar atendimento')
 expect(document.body.textContent).not.toContain('Descartar as alterações?')
 vi.restoreAllMocks()
})
test('comando desconhecido intocado continua protegido mesmo com rascunho igual ao baseline',async()=>{
 vi.spyOn(history,'back').mockImplementation(()=>{})
 const valor={tipo:'acompanhamento',nota:'',proximoPasso:'',proximoPassoData:''}
 const salvo=JSON.stringify({valor,envio:{chave:'anterior',versao:2,valor}})
 sessionStorage.setItem('crm:contato:v1:a',salvo)
 const tela=await montar({...EMPRESA,situacao:'primeiro_contato'})
 const clicar=async(nome:string)=>act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent===nome)!.click())
 await clicar('Registrar atendimento');await clicar('Cancelar atendimento')
 expect(document.body.textContent).toContain('Descartar as alterações?')
 expect(tela.querySelector('textarea')!.readOnly).toBe(true)
 expect(sessionStorage.getItem('crm:contato:v1:a')).toBe(salvo)
 vi.restoreAllMocks()
})
test('sucesso de contato fecha editor da ficha sem navegar ao Funil',async()=>{
 vi.spyOn(history,'back').mockImplementation(()=>{})
 acao.executar=async()=>({ok:true,erro:null,repetida:false,leituraDestino:{ok:true,destino:{tipo:'funil',negociacaoId:'atual'}}})
 const tela=await montar()
 await act(async()=>[...tela.querySelectorAll('button')].find(b=>b.textContent==='Registrar atendimento')!.click())
 await act(async()=>tela.querySelector<HTMLInputElement>('input[value=nao_atendeu]')!.click())
 await act(async()=>tela.querySelector('form')!.requestSubmit())
 await act(async()=>window.dispatchEvent(new PopStateEvent('popstate')))
 expect(tela.querySelector('form')).toBeNull()
 expect(tela.querySelector('h1')!.textContent).toBe('Aurora')
 expect(tela.textContent).not.toContain('Atendimento registrado.')
 acao.executar=async()=>({erro:null,ok:false})
 vi.restoreAllMocks()
})
