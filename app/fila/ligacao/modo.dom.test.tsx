// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { CHAVE_RODADA, urlLigacao, type EmpresaLigacao, type Rodada } from '@/src/lib/modo-ligacao'
import type { FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import type { Contato } from '@/src/features/contato/historico'

const m = vi.hoisted(() => ({ pagina: vi.fn(), historico: vi.fn(), gravar: vi.fn(), detalhes: vi.fn(), preparar: vi.fn(), marcar: vi.fn(), desmarcar: vi.fn() }))
vi.mock('./acoes', () => ({ lerPaginaLigacaoAcao: m.pagina, lerHistoricoLigacaoAcao: m.historico }))
vi.mock('@/src/features/contato/acao', () => ({ registrarContatoAcao: m.gravar, prepararContatoAcao: m.preparar }))
vi.mock('@/app/empresas/busca/detalhe-acao', () => ({ lerDetalhesEmpresaAcao: m.detalhes }))
vi.mock('@/src/features/telefones/acao', () => ({ marcarTelefoneAcao: m.marcar, desmarcarTelefoneAcao: m.desmarcar }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }))
vi.mock('next/link', () => ({
  default: ({ prefetch, scroll, replace, onNavigate, ...props }: ComponentProps<'a'> & { prefetch?: boolean; scroll?: boolean; replace?: boolean; onNavigate?: unknown }) => {
    void prefetch; void scroll; void replace; void onNavigate
    return <a {...props} />
  },
  useLinkStatus: () => ({ pending: false }),
}))
import { ModoLigacao } from './modo'
import { ComecarLigacao } from '../localizar/comecar-ligacao'

const FILTROS: FiltrosPessoais = { nicho: 'Restaurantes', disponibilidade: 'disponivel' }
const empresa = (id: string, extra: Partial<EmpresaLigacao> = {}): EmpresaLigacao => ({
  id, versao: 1, nome: 'Empresa ' + id.toUpperCase(), cnpj: null, cnae: null, cep: null, porte: 'ME', abertura: '2015-03-02',
  bairro: 'Savassi', cidade: 'Belo Horizonte', uf: 'MG', origens: ['google'], nichos: ['Restaurantes'], regioes: [],
  entrada: '2026-12-01T10:00:00Z', situacao: 'a_contatar', recebidaEm: '2026-12-01T10:00:00Z',
  telefones: ['31988887777'], contatoNome: null, whatsappConfirmado: null, ...extra,
})
const contato = (id: string, nota: string): Contato => ({ id, tipo: 'nao_atendeu', nota, proximoPasso: null, proximoPassoData: null, criadoEm: new Date('2026-12-01T12:00:00Z'), autor: 'Ana' })
function paginas(lista: Record<number, EmpresaLigacao[]>, total: number) {
  m.pagina.mockImplementation(async (_f: FiltrosPessoais, p: number) => ({ ok: true, empresas: lista[p] ?? [], total }))
}
function semearRodada(r: Partial<Rodada>) {
  const base: Rodada = { consulta: urlLigacao(FILTROS, true), total: 0, registradas: [], puladas: [], semTelefone: [], atual: null, anteriores: 0 }
  sessionStorage.setItem(CHAVE_RODADA, JSON.stringify({ ...base, ...r }))
}
const rodada = (): Rodada => JSON.parse(sessionStorage.getItem(CHAVE_RODADA)!)

let host: HTMLDivElement, root: ReturnType<typeof createRoot>
beforeEach(() => {
  sessionStorage.clear(); vi.clearAllMocks()
  history.replaceState(null, '', '/')
  m.historico.mockResolvedValue({ ok: true, contatos: [] })
  m.preparar.mockResolvedValue({ ok: false })
  m.detalhes.mockReturnValue(new Promise(() => {}))
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() })

async function esperar() {
  for (let i = 0; i < 10; i++) await act(async () => { await new Promise(r => setTimeout(r, 0)) })
}
async function montar(pularSemTelefone = true) {
  await act(async () => root.render(<ModoLigacao filtros={FILTROS} pularSemTelefone={pularSemTelefone} rotuloFiltros="Minha prospecção: Restaurantes" />))
  await esperar()
}
const nomeDaVez = () => document.querySelector('h2')?.textContent
const botao = (texto: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === texto)
const link = (texto: string) => [...document.querySelectorAll<HTMLAnchorElement>('a')].find(a => a.textContent === texto)
const radios = () => [...host.querySelectorAll<HTMLInputElement>('input[type=radio]')]
const marcado = () => radios().find(r => r.checked)?.value
async function clicar(el: HTMLElement) { await act(async () => el.click()); await esperar() }
async function tecla(alvo: EventTarget, key: string) {
  await act(async () => { alvo.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
}

test('mostra a primeira empresa A contatar com número grande, Ligar e 0 de N', async () => {
  paginas({ 1: [empresa('a'), empresa('b'), empresa('c')] }, 3)
  await montar()
  expect(host.textContent).toContain('Modo ligação')
  expect(host.textContent).toContain('Minha prospecção: Restaurantes')
  expect(host.textContent).toContain('A contatar')
  expect(nomeDaVez()).toBe('Empresa A')
  expect(host.textContent).toContain('Telefone principal')
  expect(host.textContent).toContain('(31) 98888-7777')
  const ligar = host.querySelector<HTMLAnchorElement>('a[href^="tel:+55"]')!
  expect(ligar.textContent).toBe('Ligar')
  expect(ligar.getAttribute('href')).toBe('tel:+5531988887777')
  expect(link('WhatsApp')!.getAttribute('href')).toBe('https://wa.me/5531988887777')
  expect(host.textContent).toContain('0 de 3')
  const sair = link('Sair')!.getAttribute('href')!
  expect(sair.startsWith('/fila/localizar?')).toBe(true)
  expect(sair).toContain('nicho=Restaurantes')
  expect(sair).not.toContain('disponibilidade')
  expect(m.pagina).toHaveBeenCalledWith(FILTROS, 1)
  expect(rodada()).toMatchObject({ total: 3, atual: { id: 'a' } })
  expect(host.textContent).toContain('Sobre a empresa')
  expect(host.textContent).toContain('Google')
  expect(host.textContent).toContain('2015')
  expect(host.textContent).not.toContain('Outro número')
})

test('com o nome do contato, mostra Falar com no lugar de Telefone principal', async () => {
  paginas({ 1: [empresa('a', { contatoNome: 'Marta' })] }, 1)
  await montar()
  expect(host.textContent).toContain('Falar com Marta')
  expect(host.textContent).not.toContain('Telefone principal')
})

test('pula sem telefone quando pedido e conta no progresso', async () => {
  paginas({ 1: [empresa('a', { telefones: [] }), empresa('b')] }, 2)
  await montar()
  expect(nomeDaVez()).toBe('Empresa B')
  expect(host.textContent).toContain('1 de 2')
  expect(rodada().semTelefone).toEqual(['a'])
})

test('sem pedir para pular, a empresa sem telefone aparece', async () => {
  paginas({ 1: [empresa('a', { telefones: [] }), empresa('b')] }, 2)
  await montar(false)
  expect(nomeDaVez()).toBe('Empresa A')
  expect(host.textContent).toContain('Sem telefone cadastrado')
  expect(host.querySelector('a[href^="tel:"]')).toBeNull()
})

test('Registrar e próxima mostra a seguinte e o aviso de Funil quando houver', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  m.gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'funil', negociacaoId: 'n1' } } })
  await montar()
  await tecla(document.body, '4')
  await clicar(botao('Registrar e próxima')!)
  expect(m.gravar).toHaveBeenCalledOnce()
  expect((m.gravar.mock.calls[0][1] as FormData).get('id')).toBe('a')
  expect(nomeDaVez()).toBe('Empresa B')
  expect(host.textContent).toContain('Empresa A foi para o Funil.')
  expect(link('Abrir')!.getAttribute('href')).toBe('/funil?negociacao=n1')
  expect(host.textContent).toContain('1 de 2')
  expect(rodada().registradas).toEqual(['a'])
  expect(marcado()).toBeUndefined()
})

test('registro que permanece em A contatar avança sem aviso', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  m.gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } })
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(host.textContent).not.toContain('foi para')
})

test('Pular esta empresa mostra a seguinte sem chamar registrarContatoAcao', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  await montar()
  await clicar(botao('Pular esta empresa')!)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(m.gravar).not.toHaveBeenCalled()
  expect(rodada().puladas).toEqual(['a'])
  expect(host.textContent).toContain('1 de 2')
})

test('procura na página seguinte quando a primeira está toda pulada', async () => {
  const primeira = Array.from({ length: 20 }, (_, i) => empresa('p' + (i + 1)))
  semearRodada({ total: 25, puladas: primeira.map(e => e.id) })
  paginas({ 1: primeira, 2: [empresa('p21')] }, 25)
  await montar()
  expect(m.pagina).toHaveBeenCalledWith(FILTROS, 2)
  expect(nomeDaVez()).toBe('Empresa P21')
})

test('Ver histórico fica desativado com Nenhum contato registrado ainda', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  await montar()
  expect(m.historico).toHaveBeenCalledWith('a')
  const ver = botao('Ver histórico')!
  expect(ver.disabled).toBe(true)
  expect(document.getElementById(ver.getAttribute('aria-describedby')!)!.textContent).toBe('Nenhum contato registrado ainda')
})

test('falha ao ler o histórico também desativa Ver histórico', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  m.historico.mockResolvedValue({ ok: false })
  await montar()
  const ver = botao('Ver histórico')!
  expect(ver.disabled).toBe(true)
  expect(document.getElementById(ver.getAttribute('aria-describedby')!)!.textContent).toBe('Nenhum contato registrado ainda')
})

test('Ver histórico (2) abre a linha do tempo sem mudar o resultado marcado', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  m.historico.mockResolvedValue({ ok: true, contatos: [contato('c1', 'Caiu na caixa postal'), contato('c2', 'Recepção pediu para ligar à tarde')] })
  await montar()
  await tecla(document.body, '1')
  const ver = botao('Ver histórico (2)')!
  expect(ver.disabled).toBe(false)
  await clicar(ver)
  const painel = document.querySelector('[role="dialog"]')!
  expect(painel.textContent).toContain('Caiu na caixa postal')
  expect(painel.textContent).toContain('Recepção pediu para ligar à tarde')
  await tecla(painel.querySelector('h2') ?? painel, '3')
  expect(marcado()).toBe('nao_atendeu')
})

test('empresa que mudou em outra aba mostra o erro e deixa Pular', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  m.gravar.mockResolvedValue({ ok: false, motivo: 'desatualizada', erro: 'Esta empresa mudou em outra tela. Atualize e tente de novo.' })
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(nomeDaVez()).toBe('Empresa A')
  expect(host.textContent).toContain('Esta empresa mudou em outra tela. Atualize e tente de novo.')
  const pular = botao('Pular esta empresa')!
  expect(pular.disabled).toBe(false)
  await clicar(pular)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(rodada().puladas).toEqual(['a'])
  expect(rodada().registradas).toEqual([])
})

test('recarregar volta para a empresa da vez guardada na rodada', async () => {
  semearRodada({ total: 3, puladas: ['a', 'b'], atual: empresa('c') })
  await montar()
  expect(m.pagina).not.toHaveBeenCalled()
  expect(nomeDaVez()).toBe('Empresa C')
  expect(host.textContent).toContain('2 de 3')
})

test('Ver ficha abre os dados e mantém o resultado marcado', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  await montar()
  await tecla(document.body, '2')
  expect(marcado()).toBe('retornar_depois')
  await clicar(botao('Ver ficha')!)
  expect(m.detalhes).toHaveBeenCalledWith({ tipo: 'cadastro', empresaId: 'a' })
  const painel = document.querySelector('[data-painel-lateral]')!
  expect(painel.textContent).toContain('Dados da empresa')
  await tecla(painel.querySelector('h2')!, '3')
  expect(marcado()).toBe('retornar_depois')
  await clicar(botao('Fechar')!)
  expect(document.querySelector('[data-painel-lateral]')).toBeNull()
  expect(marcado()).toBe('retornar_depois')
  expect(nomeDaVez()).toBe('Empresa A')
})

test('Outro número só aparece com mais de um telefone', async () => {
  paginas({ 1: [empresa('a'), empresa('b', { telefones: ['31988887777', '3133334444', '31977776666'] })] }, 2)
  await montar()
  expect(host.textContent).not.toContain('Outro número')
  await clicar(botao('Pular esta empresa')!)
  const outro = botao('Outro número (2)')!
  expect(host.querySelector('a[aria-label^="Ligar para"]')).toBeNull()
  await clicar(outro)
  expect(host.querySelectorAll('a[aria-label^="Ligar para"]')).toHaveLength(3)
  expect(host.textContent).toContain('(31) 3333-4444')
})

const regiaoDoAviso = () => host.querySelector('main > [role="status"]')
const cabecalho = () => host.querySelector('main > header')

test('action recusada na leitura mostra o erro com Tentar novamente, e tentar de novo carrega', async () => {
  m.pagina.mockRejectedValueOnce(new Error('Failed to fetch'))
  await montar()
  expect(host.textContent).not.toContain('Carregando empresas')
  expect(host.textContent).toContain('Não foi possível carregar as empresas. Tente novamente.')
  paginas({ 1: [empresa('a')] }, 1)
  await clicar(botao('Tentar novamente')!)
  expect(nomeDaVez()).toBe('Empresa A')
})

test('action recusada ao procurar a próxima também mostra o erro e tentar de novo continua', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  await montar()
  m.pagina.mockRejectedValueOnce(new Error('Failed to fetch'))
  await clicar(botao('Pular esta empresa')!)
  expect(host.textContent).toContain('Não foi possível carregar as empresas. Tente novamente.')
  await clicar(botao('Tentar novamente')!)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(rodada().puladas).toEqual(['a'])
})

test('depois de Pular, o foco vai para o nome da nova empresa e o cabeçalho continua o mesmo', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  await montar()
  const antes = cabecalho()
  await clicar(botao('Pular esta empresa')!)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(document.activeElement).toBe(document.querySelector('h2'))
  expect(cabecalho()).toBe(antes)
})

test('depois de Registrar, o foco vai para a nova empresa e o aviso troca de texto na mesma região', async () => {
  paginas({ 1: [empresa('a'), empresa('b'), empresa('c')] }, 3)
  m.gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'funil', negociacaoId: 'n1' } } })
  await montar()
  const regiao = regiaoDoAviso()
  expect(regiao).not.toBeNull()
  expect(regiao!.textContent).toBe('')
  await tecla(document.body, '4')
  await clicar(botao('Registrar e próxima')!)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(document.activeElement).toBe(document.querySelector('h2'))
  expect(regiaoDoAviso()).toBe(regiao)
  expect(regiao!.textContent).toContain('Empresa A foi para o Funil.')
  m.gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'sem_interesse' } } })
  await tecla(document.body, '3')
  await clicar(botao('Registrar e próxima')!)
  expect(nomeDaVez()).toBe('Empresa C')
  expect(regiaoDoAviso()).toBe(regiao)
  expect(regiao!.textContent).toContain('Empresa B foi para Sem interesse.')
})

test('ao abrir a página o foco não é tirado do lugar', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  await montar()
  expect(document.activeElement).toBe(document.body)
})

const RASCUNHO = { tipo: 'nao_atendeu', nota: '', proximoPasso: '', proximoPassoData: '' }
function semearEnvio(id: string, extra: { resolvido?: boolean; versao?: number } = {}) {
  sessionStorage.setItem('crm:contato:v1:' + id, JSON.stringify({ valor: RASCUNHO, envio: { chave: 'k-' + id, versao: 1, valor: RASCUNHO, ...extra } }))
}
const sessaoDe = (id: string) => sessionStorage.getItem('crm:contato:v1:' + id)
const contagem = (rotulo: string) => [...host.querySelectorAll('dt')].find(dt => dt.textContent === rotulo)?.nextElementSibling?.textContent
const dialogo = () => document.querySelector('[role="dialog"]')
const ok = { ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } }

test('com envio pendente, Pular e Sair ficam desativados', async () => {
  semearRodada({ total: 2, atual: empresa('a') })
  semearEnvio('a')
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  await montar()
  expect(nomeDaVez()).toBe('Empresa A')
  expect(botao('Confirmar envio anterior')).toBeDefined()
  expect(botao('Pular esta empresa')!.disabled).toBe(true)
  expect(link('Sair')).toBeUndefined()
  expect(botao('Sair')!.disabled).toBe(true)
})

test('recarregar com envio pendente mostra a empresa dele mesmo fora da lista', async () => {
  semearRodada({ total: 3, puladas: ['a'], atual: empresa('c') })
  semearEnvio('c')
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  m.gravar.mockResolvedValue({ ...ok, repetida: true })
  await montar()
  expect(nomeDaVez()).toBe('Empresa C')
  expect(m.pagina).not.toHaveBeenCalled()
  expect(botao('Pular esta empresa')!.disabled).toBe(true)
  await clicar(botao('Confirmar envio anterior')!)
  expect((m.gravar.mock.calls[0][1] as FormData).get('chave')).toBe('k-c')
  expect(nomeDaVez()).toBe('Empresa B')
  expect(rodada().registradas).toEqual(['c'])
  expect(link('Sair')).toBeDefined()
})

test('enquanto o registro está em voo, Pular e Sair ficam desativados e a resposta avança uma vez', async () => {
  paginas({ 1: [empresa('a'), empresa('b'), empresa('c')] }, 3)
  let responder!: (r: typeof ok) => void
  m.gravar.mockReturnValue(new Promise(r => { responder = r }))
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(botao('Pular esta empresa')!.disabled).toBe(true)
  expect(botao('Sair')!.disabled).toBe(true)
  await act(async () => responder(ok))
  await esperar()
  expect(nomeDaVez()).toBe('Empresa B')
  expect(rodada()).toMatchObject({ registradas: ['a'], puladas: [] })
  expect(botao('Pular esta empresa')!.disabled).toBe(false)
  expect(link('Sair')).toBeDefined()
})

test('Pular com resultado marcado descarta o rascunho da empresa', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  await montar()
  await tecla(document.body, '1')
  expect(sessaoDe('a')).not.toBeNull()
  await clicar(botao('Pular esta empresa')!)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(sessaoDe('a')).toBeNull()
  expect(rodada().puladas).toEqual(['a'])
})

test('depois de desatualizada, Pular descarta o comando resolvido e o recomeço envia com a versão nova', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  m.gravar.mockResolvedValue({ ok: false, motivo: 'desatualizada', erro: 'Esta empresa mudou em outra tela. Atualize e tente de novo.' })
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(JSON.parse(sessaoDe('a')!).envio.resolvido).toBe(true)
  await clicar(botao('Pular esta empresa')!)
  expect(sessaoDe('a')).toBeNull()
  paginas({ 1: [empresa('a', { versao: 2 })] }, 1)
  m.gravar.mockResolvedValue(ok)
  await clicar(botao('Recomeçar com as puladas')!)
  expect(nomeDaVez()).toBe('Empresa A')
  expect(host.textContent).not.toContain('Esta empresa mudou em outra tela')
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect((m.gravar.mock.calls[1][1] as FormData).get('versao')).toBe('2')
})

test('Sair com resultado marcado pede confirmação', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  await montar()
  await tecla(document.body, '1')
  await clicar(link('Sair')!)
  expect(dialogo()!.textContent).toContain('Descartar alterações?')
  expect(dialogo()!.textContent).toContain('Empresa A')
  await clicar(botao('Continuar editando')!)
  expect(dialogo()).toBeNull()
  expect(nomeDaVez()).toBe('Empresa A')
  expect(marcado()).toBe('nao_atendeu')
})

test('fim da rodada mostra as contagens e Recomeçar com as puladas volta só as puladas', async () => {
  paginas({ 1: [empresa('a', { telefones: [] }), empresa('b'), empresa('c'), empresa('d')] }, 4)
  m.gravar.mockResolvedValue(ok)
  await montar()
  expect(nomeDaVez()).toBe('Empresa B')
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  await clicar(botao('Pular esta empresa')!)
  await clicar(botao('Pular esta empresa')!)
  expect(host.textContent).toContain('Você ligou para todas as empresas desta rodada')
  expect(document.activeElement).toBe(document.querySelector('h2'))
  expect(host.textContent).toContain('4 de 4')
  expect(contagem('Registradas')).toBe('1')
  expect(contagem('Puladas')).toBe('2')
  expect(contagem('Puladas sem telefone')).toBe('1')
  expect(link('Voltar para Localizar')!.getAttribute('href')).toBe(link('Sair')!.getAttribute('href'))
  await clicar(botao('Recomeçar com as puladas')!)
  expect(nomeDaVez()).toBe('Empresa C')
  expect(document.activeElement).toBe(document.querySelector('h2'))
  expect(host.textContent).toContain('0 de 2')
  await clicar(botao('Pular esta empresa')!)
  expect(nomeDaVez()).toBe('Empresa D')
  await clicar(botao('Pular esta empresa')!)
  expect(host.textContent).toContain('Você ligou para todas as empresas desta rodada')
  expect(host.textContent).toContain('2 de 2')
})

test('fim sem puladas não mostra Recomeçar com as puladas', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  m.gravar.mockResolvedValue(ok)
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(host.textContent).toContain('Você ligou para todas as empresas desta rodada')
  expect(contagem('Registradas')).toBe('1')
  expect(contagem('Puladas')).toBe('0')
  expect(contagem('Puladas sem telefone')).toBe('0')
  expect(botao('Recomeçar com as puladas')).toBeUndefined()
  expect(link('Voltar para Localizar')!.getAttribute('href')).toContain('/fila/localizar?')
})

const EXPLICACAO = 'Confirme o envio anterior para pular ou sair.'
const descricaoDe = (el: HTMLElement) => document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent

test('Pular e Sair desativados por envio pendente dizem o motivo', async () => {
  semearRodada({ total: 2, atual: empresa('a') })
  semearEnvio('a')
  await montar()
  expect(descricaoDe(botao('Pular esta empresa')!)).toBe(EXPLICACAO)
  expect(descricaoDe(botao('Sair')!)).toBe(EXPLICACAO)
})

test('sem envio pendente não há explicação de bloqueio', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  await montar()
  expect(host.textContent).not.toContain(EXPLICACAO)
  expect(botao('Pular esta empresa')!.hasAttribute('aria-describedby')).toBe(false)
})

test('empresa que deixou de ser sua libera Pular e Sair mesmo com o envio sem resolver', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  m.gravar.mockResolvedValue({ ok: false, motivo: 'nao_encontrada', erro: 'Empresa não encontrada.' })
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(botao('Confirmar envio anterior')).toBeDefined()
  expect(link('Sair')).toBeDefined()
  expect(host.textContent).not.toContain(EXPLICACAO)
  const pular = botao('Pular esta empresa')!
  expect(pular.disabled).toBe(false)
  await clicar(pular)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(rodada().puladas).toEqual(['a'])
})

test('com a resposta perdida, um link do CRM abre a confirmação de envio pendente', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  m.gravar.mockRejectedValue(new Error('Failed to fetch'))
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(botao('Confirmar envio anterior')).toBeDefined()
  expect(botao('Pular esta empresa')!.disabled).toBe(true)
  const menu = document.createElement('a')
  menu.href = '/funil'
  menu.textContent = 'Funil'
  document.body.append(menu)
  try {
    await clicar(menu)
    expect(dialogo()!.textContent).toContain('Fechar com envio pendente?')
    expect(botao('Fechar mantendo envio')).toBeDefined()
    await clicar(botao('Voltar ao atendimento')!)
    expect(dialogo()).toBeNull()
  } finally { menu.remove() }
})

test('com a resposta perdida, Voltar do navegador abre a confirmação de envio pendente', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  m.gravar.mockRejectedValue(new Error('Failed to fetch'))
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  await act(async () => history.back())
  await esperar()
  expect(dialogo()!.textContent).toContain('Fechar com envio pendente?')
})

test('com resultado marcado, a confirmação oferece Fechar mantendo rascunho', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  await montar()
  await tecla(document.body, '1')
  await clicar(link('Sair')!)
  expect(botao('Fechar mantendo rascunho')).toBeDefined()
  expect(botao('Descartar alterações')).toBeDefined()
})

test('sem sessionStorage, Pular continua funcionando', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  const falha = () => { throw new DOMException('Storage indisponível', 'SecurityError') }
  const espioes = (['getItem', 'setItem', 'removeItem'] as const).map(f => vi.spyOn(Storage.prototype, f).mockImplementation(falha))
  try {
    await montar()
    expect(nomeDaVez()).toBe('Empresa A')
    const pular = botao('Pular esta empresa')!
    expect(pular.disabled).toBe(false)
    await clicar(pular)
    expect(nomeDaVez()).toBe('Empresa B')
    expect(link('Sair')).toBeDefined()
  } finally { espioes.forEach(e => e.mockRestore()) }
})

test('a leitura que o formulário faz depois de registrar A não trava a empresa seguinte', async () => {
  paginas({ 1: [empresa('a'), empresa('b'), empresa('c')] }, 3)
  m.gravar.mockResolvedValue(ok)
  let preparar!: (r: { ok: false }) => void
  m.preparar.mockReturnValue(new Promise(r => { preparar = r }))
  // A guarda tira a marca de A do histórico com history.back() e só termina um quadro depois
  // do popstate. No CI as esperas acabam antes desse quadro; aqui o quadro demora de propósito.
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => setTimeout(() => f(performance.now()), 500) as unknown as number)
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  await montar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  await act(async () => { await new Promise<void>(resolve => requestAnimationFrame(() => resolve())) })
  expect(m.preparar).toHaveBeenCalledWith('a')
  expect(nomeDaVez()).toBe('Empresa B')
  const pular = botao('Pular esta empresa')!
  expect(pular.disabled).toBe(false)
  expect(pular.hasAttribute('aria-describedby')).toBe(false)
  expect(host.textContent).not.toContain(EXPLICACAO)
  expect(link('Sair')).toBeDefined()
  const menu = document.createElement('a')
  menu.href = '/funil'
  let barrado: boolean | null = null
  menu.addEventListener('click', e => { barrado = e.defaultPrevented; e.preventDefault() })
  document.body.append(menu)
  try {
    await clicar(menu)
    expect(barrado).toBe(false)
    expect(dialogo()).toBeNull()
  } finally { menu.remove() }
  await clicar(pular)
  expect(nomeDaVez()).toBe('Empresa C')
  expect(rodada()).toMatchObject({ registradas: ['a'], puladas: ['b'] })
  await act(async () => preparar({ ok: false }))
  await esperar()
  expect(nomeDaVez()).toBe('Empresa C')
})

// Fatia 2 no modo: o número tocado vai no contato, e o Outro número mostra riscados e tentativas.
const OK_REGISTRO = { ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } }
// O link tel: ou wa.me não navega no teste: o clique só precisa chegar ao React.
function semNavegar() {
  const parar = (e: Event) => e.preventDefault()
  document.addEventListener('click', parar, true)
  return () => document.removeEventListener('click', parar, true)
}
const enviado = () => m.gravar.mock.calls[0][1] as FormData
const numeroUsado = () => [...host.querySelectorAll('label')].find(l => l.textContent?.startsWith('Número usado'))?.querySelector('select')

test('Ligar da tela grava o número e o canal ligação no Não atendeu', async () => {
  paginas({ 1: [empresa('a'), empresa('b')] }, 2)
  m.gravar.mockResolvedValue(OK_REGISTRO)
  await montar()
  const soltar = semNavegar()
  await clicar(host.querySelector<HTMLAnchorElement>('a[href^="tel:+55"]')!)
  soltar()
  expect(numeroUsado()!.value).toBe('31988887777')
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(enviado().get('tipo')).toBe('nao_atendeu')
  expect(enviado().get('telefone')).toBe('31988887777')
  expect(enviado().get('canal')).toBe('ligacao')
})

test('WhatsApp da tela grava o canal WhatsApp', async () => {
  paginas({ 1: [empresa('a')] }, 1)
  m.gravar.mockResolvedValue(OK_REGISTRO)
  await montar()
  const soltar = semNavegar()
  await clicar(link('WhatsApp')!)
  soltar()
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(enviado().get('telefone')).toBe('31988887777')
  expect(enviado().get('canal')).toBe('whatsapp')
})

test('o número escolhido numa empresa não passa para a seguinte', async () => {
  paginas({ 1: [empresa('a'), empresa('b', { telefones: ['31977776666'] })] }, 2)
  m.gravar.mockResolvedValue(OK_REGISTRO)
  await montar()
  const soltar = semNavegar()
  await clicar(host.querySelector<HTMLAnchorElement>('a[href^="tel:+55"]')!)
  soltar()
  await clicar(botao('Pular esta empresa')!)
  expect(nomeDaVez()).toBe('Empresa B')
  expect(numeroUsado()!.value).toBe('')
})

const TELEFONES_AGORA = {
  lista: ['31988887777', '31933334444'],
  riscados: [{ numero: '31911112222', motivo: 'nao_existe', por: 'Ana', em: '2026-12-09T12:00:00Z' }],
  tentativasPorNumero: { '31933334444': { semResposta: 2, ultimaEm: '2026-12-09', falouEm: null } },
  whatsappConfirmado: null, retornoCombinado: null,
}

test('Outro número mostra a situação por número e os riscados, e o Ligar dele vai no contato', async () => {
  paginas({ 1: [empresa('a', { telefones: ['31988887777', '31933334444', '31911112222'] })] }, 1)
  m.historico.mockResolvedValue({ ok: true, contatos: [], marcacoes: [], telefones: TELEFONES_AGORA })
  m.gravar.mockResolvedValue(OK_REGISTRO)
  await montar()
  // A lista de agora já vem sem o riscado: Outro número conta só o que se pode ligar.
  await clicar(botao('Outro número (1)')!)
  expect(host.textContent).toContain('2× sem resposta · última 09/12')
  expect(host.textContent).toContain('Não existe · Ana')
  const soltar = semNavegar()
  await clicar(host.querySelector<HTMLAnchorElement>('a[aria-label="Ligar para (31) 93333-4444"]')!)
  soltar()
  expect(numeroUsado()!.value).toBe('31933334444')
  await tecla(document.body, '1')
  await clicar(botao('Registrar e próxima')!)
  expect(enviado().get('telefone')).toBe('31933334444')
  expect(enviado().get('canal')).toBe('ligacao')
})

test('marcar um número no Outro número relê os telefones e tira o riscado do Ligar', async () => {
  paginas({ 1: [empresa('a', { telefones: ['31988887777', '31933334444'] })] }, 1)
  m.historico.mockResolvedValue({ ok: true, contatos: [], marcacoes: [], telefones: { ...TELEFONES_AGORA, riscados: [] } })
  m.marcar.mockResolvedValue({ ok: true, alterada: true })
  await montar()
  await clicar(botao('Outro número (1)')!)
  m.historico.mockResolvedValue({ ok: true, contatos: [], marcacoes: [], telefones: { ...TELEFONES_AGORA, lista: ['31933334444'],
    riscados: [{ numero: '31988887777', motivo: 'outra_empresa', por: 'Eu', em: '2026-12-10T12:00:00Z' }] } })
  await clicar(host.querySelector<HTMLButtonElement>('button[aria-label="Marcar número (31) 98888-7777"]')!)
  await clicar(botao('É de outra empresa')!)
  expect(m.marcar).toHaveBeenCalledWith('a', '31988887777', 'outra_empresa')
  expect(m.historico).toHaveBeenCalledTimes(2)
  expect(host.querySelector<HTMLAnchorElement>('a[href^="tel:+55"]')!.getAttribute('href')).toBe('tel:+5531933334444')
  expect(host.textContent).not.toContain('Outro número')
})

// Começar pelo painel da Localizar é uma rodada nova, mesmo com os mesmos filtros na mesma aba.
async function comecarPeloPainel() {
  const painel = document.createElement('div'); document.body.append(painel)
  const raiz = createRoot(painel)
  await act(async () => raiz.render(<ComecarLigacao filtros={{ nicho: 'Restaurantes' }} nichos={['Restaurantes']} bairros={[]} />))
  await clicar([...document.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === 'Modo ligação')!)
  const comecar = [...document.querySelectorAll<HTMLAnchorElement>('a')].find(a => a.textContent?.startsWith('Começar'))!
  expect(comecar.getAttribute('href')).toBe(urlLigacao(FILTROS, true))
  const soltar = semNavegar()
  await clicar(comecar)
  soltar()
  await act(async () => raiz.unmount()); painel.remove()
}

test('Começar pelo painel com a rodada antiga na aba recomeça com N novo e 0 de N', async () => {
  semearRodada({ total: 30, registradas: ['x1', 'x2'], puladas: ['a', 'b'], atual: null })
  paginas({ 1: [empresa('a'), empresa('b'), empresa('c')] }, 3)
  await comecarPeloPainel()
  expect(sessionStorage.getItem(CHAVE_RODADA)).toBeNull()
  await montar()
  expect(nomeDaVez()).toBe('Empresa A')
  expect(host.textContent).toContain('0 de 3')
})

test('Começar pelo painel mantém a rodada cuja empresa da vez tem envio sem resposta', async () => {
  semearRodada({ total: 30, puladas: ['a'], atual: empresa('c') })
  sessionStorage.setItem('crm:contato:v1:c', JSON.stringify({ valor: { tipo: 'nao_atendeu', nota: '', proximoPasso: '', proximoPassoData: '' },
    envio: { chave: 'k1', versao: 1, valor: { tipo: 'nao_atendeu', nota: '', proximoPasso: '', proximoPassoData: '' } } }))
  paginas({ 1: [empresa('a'), empresa('b'), empresa('c')] }, 3)
  await comecarPeloPainel()
  expect(rodada()).toMatchObject({ atual: { id: 'c' }, puladas: ['a'] })
  await montar()
  expect(nomeDaVez()).toBe('Empresa C')
  expect(botao('Confirmar envio anterior')).toBeTruthy()
})

test('Outro número só aponta aria-controls para a lista quando ela existe', async () => {
  paginas({ 1: [empresa('a', { telefones: ['31988887777', '3133334444'] })] }, 1)
  await montar()
  const outro = botao('Outro número (1)')!
  expect(outro.getAttribute('aria-expanded')).toBe('false')
  expect(outro.hasAttribute('aria-controls')).toBe(false)
  await clicar(outro)
  expect(outro.getAttribute('aria-expanded')).toBe('true')
  expect(document.getElementById(outro.getAttribute('aria-controls')!)).not.toBeNull()
})

test('com todos os números riscados, o modo mostra os riscados com Desfazer', async () => {
  paginas({ 1: [empresa('a', { telefones: ['31988887777'] })] }, 1)
  m.historico.mockResolvedValue({ ok: true, contatos: [], marcacoes: [], telefones: { ...TELEFONES_AGORA, lista: [],
    riscados: [{ numero: '31988887777', motivo: 'nao_existe', por: 'Ana', em: '2026-12-09T12:00:00Z' }] } })
  m.desmarcar.mockResolvedValue({ ok: true, alterada: true })
  await montar()
  expect(host.querySelector('a[href^="tel:"]')).toBeNull()
  expect(host.textContent).toContain('Sem telefone cadastrado')
  expect(host.textContent).toContain('Não existe · Ana')
  await clicar(host.querySelector<HTMLButtonElement>('button[aria-label="Desfazer marcação de (31) 98888-7777"]')!)
  expect(m.desmarcar).toHaveBeenCalledWith('a', '31988887777')
  expect(m.historico).toHaveBeenCalledTimes(2)
})
