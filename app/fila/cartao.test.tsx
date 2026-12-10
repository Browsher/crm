// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, expect, test, vi } from 'vitest'
const iniciar=vi.hoisted(()=>vi.fn())
const push=vi.hoisted(()=>vi.fn())
const refresh=vi.hoisted(()=>vi.fn())
vi.mock('./atendimento/acoes',()=>({iniciarAtendimentoAcao:iniciar,retomarAtendimentoAcao:iniciar}))
vi.mock('next/navigation',()=>({useRouter:()=>({push,refresh})}))
vi.mock('@/src/components/crm/empresa-dialogo',()=>({EmpresaDialogo:({aoFechar}:{aoFechar:()=>void})=><div role="dialog"><button onClick={aoFechar}>Fechar</button></div>}))
import { StrictMode } from 'react'
import { Cartao } from './cartao'
import { textoDoMotivo } from '@/src/features/contato/mensagens'
import { ContextoOrdemLocalizar, type ContextoOrdem } from './localizar/proxima'
import type { ResumoEmpresa } from '@/src/lib/empresa-visual'
const empresa:ResumoEmpresa={referencia:{tipo:'cadastro',empresaId:'A'},id:'A',nome:'Aurora',cnpj:null,cnae:null,atividade:null,bairro:null,cidade:null,uf:null,origens:['google'],recebidaEm:null,situacao:'a_contatar',versao:2,negociacaoId:null}
let root:ReturnType<typeof createRoot>,host:HTMLDivElement
beforeEach(()=>{sessionStorage.clear();vi.clearAllMocks();host=document.createElement('div');document.body.append(host);root=createRoot(host)})
afterEach(async()=>{await act(async()=>root.unmount());host.remove()})
async function montar(e=empresa,hrefCarteira?:string, naFichaCarteira?:'direta'|'interceptada'){await act(async()=>root.render(<Cartao empresa={e} filtros={{origem:'google',pagina:'3'}} hrefCarteira={hrefCarteira} naFichaCarteira={naFichaCarteira}/>))}
async function clicar(texto:string){await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===texto)!.click())}
test('Ver empresa usa diálogo informativo, fechar não inicia nem navega',async()=>{
  await montar();await clicar('Ver empresa');expect(host.querySelector('[role=dialog]')).not.toBeNull()
  await clicar('Fechar');expect(iniciar).not.toHaveBeenCalled();expect(push).not.toHaveBeenCalled()
})
test('mudar o escopo fecha somente a consulta e preserva o envio pendente do card', async () => {
  const montarEscopo = async (escopoConsulta: string) => {
    await act(async () => root.render(<Cartao empresa={empresa} escopoConsulta={escopoConsulta} />))
  }
  iniciar.mockRejectedValueOnce(new Error('rede'))
  await montarEscopo('busca A')
  await clicar('Iniciar atendimento')
  const comando = sessionStorage.getItem('crm:acao-empresa:v1:A')
  expect(comando).not.toBeNull()
  await clicar('Ver empresa')
  expect(host.querySelector('[role=dialog]')).not.toBeNull()
  await montarEscopo('busca B')
  expect(host.querySelector('[role=dialog]')).toBeNull()
  expect(host.querySelector('[role=alert]')?.textContent).toContain('confirmar o mesmo envio')
  expect(sessionStorage.getItem('crm:acao-empresa:v1:A')).toBe(comando)
  await montarEscopo('busca A')
  expect(host.querySelector('[role=dialog]')).toBeNull()
  await clicar('Ver empresa')
  expect(host.querySelector('[role=dialog]')).not.toBeNull()
})
test('recusa temporária de autorização não abandona chave de início desconhecido',async()=>{
  iniciar.mockRejectedValueOnce(new Error('rede'));await montar();await clicar('Iniciar atendimento')
  const primeiro=Object.fromEntries(iniciar.mock.calls[0][0])
  iniciar.mockResolvedValueOnce({ok:false,motivo:'sem_permissao'});await clicar('Iniciar atendimento')
  expect(host.textContent).not.toContain('Atualizar empresa')
  iniciar.mockResolvedValueOnce({ok:true,versao:3,repetida:true,leituraDestino:{ok:true,destino:{tipo:'atendimento',empresaId:'A'}}});await clicar('Iniciar atendimento')
  expect(Object.fromEntries(iniciar.mock.calls[2][0])).toEqual(primeiro)
  expect(sessionStorage.getItem('crm:acao-empresa:v1:A')).toBeNull()
})
test('início perdido repete mesma chave/versão mesmo após remount, depois abre empresa explícita',async()=>{
  iniciar.mockRejectedValueOnce(new Error('rede'));await montar();await clicar('Iniciar atendimento')
  const primeiro=Object.fromEntries(iniciar.mock.calls[0][0])
  await act(async()=>root.render(null));await montar({...empresa,versao:20})
  iniciar.mockResolvedValueOnce({ok:true,versao:3,repetida:true,leituraDestino:{ok:true,destino:{tipo:'atendimento',empresaId:'A'}}});await clicar('Iniciar atendimento')
  expect(Object.fromEntries(iniciar.mock.calls[1][0])).toEqual(primeiro)
  expect(push).toHaveBeenCalledWith('/fila/atendimento/A?origem=google&pagina=3')
  expect(refresh).not.toHaveBeenCalled()
})
test('continuar conserva filtros e snapshot sem vínculo não ganha comando',async()=>{
  await montar({...empresa,situacao:'atendimento'});await clicar('Continuar atendimento')
  expect(push).toHaveBeenCalledWith('/fila/atendimento/A?origem=google&pagina=3')
  await montar({...empresa,id:null,versao:null,referencia:{tipo:'busca',buscaId:'B',cnpj:'12345678000199'},situacao:'indisponivel'})
  expect([...host.querySelectorAll('button')].map(b=>b.textContent)).toEqual(['Ver empresa'])
  expect(iniciar).not.toHaveBeenCalled()
})
test('resposta de início perdida é confirmada mesmo quando a leitura já mostra atendimento',async()=>{
  iniciar.mockRejectedValueOnce(new Error('rede'));await montar();await clicar('Iniciar atendimento')
  const primeiro=Object.fromEntries(iniciar.mock.calls[0][0])
  await montar({...empresa,situacao:'atendimento',versao:3})
  iniciar.mockResolvedValueOnce({ok:true,versao:3,repetida:true,leituraDestino:{ok:true,destino:{tipo:'atendimento',empresaId:'A'}}});await clicar('Continuar atendimento')
  expect(iniciar).toHaveBeenCalledTimes(2)
  expect(Object.fromEntries(iniciar.mock.calls[1][0])).toEqual(primeiro)
  expect(sessionStorage.getItem('crm:acao-empresa:v1:A')).toBeNull()
})
test('Localizar abre o atendimento lateral após confirmar o início perdido e conserva o gatilho na lista', async () => {
  const filtros = { origem: 'banco', nome: 'Aurora', pagina: '2' } as const
  const renderizar = async (e: ResumoEmpresa) => {
    await act(async () => root.render(<Cartao empresa={e} filtros={filtros} consultaRecolhida />))
  }
  const lateral = '/fila/localizar/atendimento/A?origem=banco&nome=Aurora&pagina=2&pesquisado=1'
  iniciar.mockRejectedValueOnce(new Error('rede'))
  await renderizar(empresa)
  const gatilho = [...host.querySelectorAll('button')].find(b => b.textContent === 'Iniciar atendimento')!
  await clicar('Iniciar atendimento')
  const comando = Object.fromEntries(iniciar.mock.calls[0][0])
  expect(push).not.toHaveBeenCalled()

  await renderizar({ ...empresa, situacao: 'atendimento', versao: 3 })
  iniciar.mockResolvedValueOnce({ ok: true, versao: 3, repetida: true, leituraDestino: { ok: true, destino: { tipo: 'atendimento', empresaId: 'A' } } })
  await clicar('Continuar atendimento')
  expect(Object.fromEntries(iniciar.mock.calls[1][0])).toEqual(comando)
  expect(push).toHaveBeenLastCalledWith(lateral, { scroll: false })
  expect(gatilho).toBe(document.getElementById('continuar-atendimento-A'))
  expect(sessionStorage.getItem('crm:acao-empresa:v1:A')).toBeNull()

  await clicar('Continuar atendimento')
  expect(push).toHaveBeenCalledTimes(2)
  expect(iniciar).toHaveBeenCalledTimes(2)
})
test('abrir carteira conserva filtros locais após confirmar comando desconhecido',async()=>{
  iniciar.mockRejectedValueOnce(new Error('rede'))
  await montar({...empresa,situacao:'sem_interesse'});await clicar('Retomar atendimento')
  const primeiro=Object.fromEntries(iniciar.mock.calls[0][0])
  const href='/carteira/A?de=meu-dia&nome=Aurora&retorno=hoje'
  await montar({...empresa,situacao:'cliente',versao:3},href)
  iniciar.mockRejectedValueOnce(new Error('rede'));await clicar('Abrir na carteira')
  expect(push).not.toHaveBeenCalled()
  expect(Object.fromEntries(iniciar.mock.calls[1][0])).toEqual(primeiro)
  iniciar.mockResolvedValueOnce({ok:true,versao:3,repetida:true,leituraDestino:{ok:true,destino:{tipo:'carteira',empresaId:'A'}}});await clicar('Abrir na carteira')
  expect(Object.fromEntries(iniciar.mock.calls[2][0])).toEqual(primeiro)
  expect(push).toHaveBeenCalledWith(href, { scroll: false })
})
test('carteira ignora destino externo e conserva destino canônico',async()=>{
  await montar({...empresa,situacao:'cliente'},'https://example.com/fora');await clicar('Abrir na carteira')
  expect(push).toHaveBeenCalledWith('/carteira/A')
})

test('replay de retomar agora vendido usa destino atual em vez da ação antiga',async()=>{
 iniciar.mockRejectedValueOnce(new Error('rede'));await montar({...empresa,situacao:'sem_interesse'});await clicar('Retomar atendimento')
 iniciar.mockResolvedValueOnce({ok:true,versao:3,repetida:true,leituraDestino:{ok:true,destino:{tipo:'carteira',empresaId:'A'}}})
 await clicar('Retomar atendimento')
 expect(push).toHaveBeenCalledWith('/carteira/A')
 expect(push).not.toHaveBeenCalledWith('/fila/atendimento/A?origem=google&pagina=3')
})
test('retomada na ficha atual revalida sem criar uma entrada nem perder filtros', async () => {
 const href = '/carteira/A?nome=Aurora&uf=SP'
 history.replaceState(null, '', href)
 try {
  iniciar.mockResolvedValueOnce({ ok: true, versao: 3, leituraDestino: { ok: true, destino: { tipo: 'carteira', empresaId: 'A' } } })
  await montar({ ...empresa, situacao: 'sem_interesse' }, undefined, 'direta')
  await clicar('Retomar atendimento')
  expect(refresh).toHaveBeenCalledOnce()
  expect(push).not.toHaveBeenCalled()
  expect(location.pathname + location.search).toBe(href)
 } finally { history.replaceState(null, '', '/') }
})
test('retomada na ficha preserva o destino autorizado de outra empresa', async () => {
 iniciar.mockResolvedValueOnce({ ok: true, versao: 3, leituraDestino: { ok: true, destino: { tipo: 'carteira', empresaId: 'B' } } })
 await montar({ ...empresa, situacao: 'sem_interesse' }, undefined, 'interceptada')
 await clicar('Retomar atendimento')
 expect(push).toHaveBeenCalledWith('/carteira/B')
 expect(refresh).not.toHaveBeenCalled()
})
test('destino indisponível e falha de limpeza não anunciam mutação desconhecida',async()=>{
 iniciar.mockImplementation(async()=>{vi.spyOn(Storage.prototype,'removeItem').mockImplementation(()=>{throw new Error('storage')});return {ok:true,versao:3,repetida:true,leituraDestino:{ok:false,motivo:'leitura_indisponivel'}}})
 await montar();await clicar('Iniciar atendimento')
 expect(push).not.toHaveBeenCalled()
 expect(host.textContent).toContain('Envio confirmado')
 expect(host.textContent).not.toContain('Tente novamente para confirmar')
 vi.restoreAllMocks()
})

test('Atualizar empresa após confirmar A não descarta comando B mais recente',async()=>{
 const novo={id:'A',tipo:'iniciar',chave:'B',versao:9}
 iniciar.mockImplementation(async()=>{sessionStorage.setItem('crm:acao-empresa:v1:A',JSON.stringify(novo));return {ok:true,versao:3,repetida:true,leituraDestino:{ok:true,destino:{tipo:'atendimento',empresaId:'A'}}}})
 await montar();await clicar('Iniciar atendimento')
 await clicar('Atualizar empresa')
 expect(JSON.parse(sessionStorage.getItem('crm:acao-empresa:v1:A')!)).toEqual(novo)
 expect(push).not.toHaveBeenCalled()
})

test('retomada com destino confirmado navega sem refresh concorrente na consulta Sem interesse',async()=>{
 iniciar.mockResolvedValueOnce({ok:true,versao:3,repetida:false,leituraDestino:{ok:true,destino:{tipo:'atendimento',empresaId:'A'}}})
 await montar({...empresa,situacao:'sem_interesse'});await clicar('Retomar atendimento')
 expect(push).toHaveBeenCalledWith('/fila/atendimento/A?origem=google&pagina=3')
 expect(refresh).not.toHaveBeenCalled()
})

test.each([['sem_interesse','Retomar atendimento'],['a_contatar','Iniciar atendimento'],['atendimento','Continuar atendimento']] as const)('comando identificado no snapshot %s exige Provider e oferece retorno seguro a Localizar',async(situacao,rotulo)=>{
 const comando={id:'A',tipo:'retomar',usuarioId:'eu',chave:'identificada',versao:1}
 sessionStorage.setItem('crm:acao-empresa:v1:A',JSON.stringify(comando))
 await montar({...empresa,situacao});await clicar(rotulo)
 expect(iniciar).not.toHaveBeenCalled();expect(push).not.toHaveBeenCalled()
 expect(sessionStorage.getItem('crm:acao-empresa:v1:A')).toBe(JSON.stringify(comando))
 const link=host.querySelector<HTMLAnchorElement>('a[href*="/fila/localizar"]')
 expect(link).not.toBeNull();expect(link?.textContent).toContain('Confirmar')
})

const filtrosLocalizar = { origem: 'banco', pagina: '2' } as const
type Iniciar = (aviso: { texto: string; href: string } | null) => 'iniciado' | 'avisado' | 'ocupado'
function contextoLocalizar() {
  const cartoes = new Map<string, Iniciar>()
  const contexto: ContextoOrdem = {
    guardarOrdem: vi.fn(),
    registrarProxima: vi.fn((id: string, iniciarProxima: Iniciar) => {
      cartoes.set(id, iniciarProxima)
      return () => { if (cartoes.get(id) === iniciarProxima) cartoes.delete(id) }
    }),
  }
  return { contexto, cartoes }
}
async function montarNaLocalizar(e: ResumoEmpresa, contexto: ContextoOrdem) {
  await act(async () => root.render(<StrictMode><ContextoOrdemLocalizar.Provider value={contexto}><Cartao empresa={e} filtros={filtrosLocalizar} consultaRecolhida /></ContextoOrdemLocalizar.Provider></StrictMode>))
}
test('pedido de próxima para este card inicia pelo mesmo comando uma vez, em StrictMode, e abre o painel com o aviso', async () => {
  const aviso = { texto: 'Bravo foi para o Funil.', href: '/funil?negociacao=n1' }
  const { contexto, cartoes } = contextoLocalizar()
  iniciar.mockResolvedValueOnce({ ok: true, versao: 3, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'atendimento', empresaId: 'A' } } })
  await montarNaLocalizar(empresa, contexto)
  expect(iniciar).not.toHaveBeenCalled()
  let resultado: string | undefined
  await act(async () => { resultado = cartoes.get('A')!(aviso) })
  expect(resultado).toBe('iniciado')
  expect(iniciar).toHaveBeenCalledOnce()
  expect(Object.fromEntries(iniciar.mock.calls[0][0])).toMatchObject({ id: 'A', versao: '2' })
  expect(contexto.guardarOrdem).toHaveBeenCalledExactlyOnceWith(aviso, 'A')
  expect(push).toHaveBeenCalledExactlyOnceWith('/fila/localizar/atendimento/A?origem=banco&pagina=2&pesquisado=1', { scroll: false })
  expect(sessionStorage.getItem('crm:acao-empresa:v1:A')).toBeNull()
})
// Spec: o erro aparece no card da próxima como quando o vendedor clica nele. O clique no
// "Iniciar" vencido volta do banco com 'desatualizada' (versão ou situação mudou) ou, se a
// empresa passou a outro vendedor, 'sem_permissao'; o card mostra o mesmo textoDoMotivo.
test.each([
  [{ situacao: 'em_negociacao', negociacaoId: 'n9' }, 'desatualizada'],
  [{ situacao: 'sem_interesse' }, 'desatualizada'],
  [{ situacao: 'indisponivel', motivoIndisponibilidade: 'pendente' }, 'desatualizada'],
  [{ situacao: 'indisponivel', motivoIndisponibilidade: 'outro_responsavel' }, 'sem_permissao'],
] as const)('pedido de próxima para empresa que mudou (%j) não inicia nada e o card mostra o erro do clique (%s)', async (mudanca, motivo) => {
  const { contexto, cartoes } = contextoLocalizar()
  await montarNaLocalizar({ ...empresa, ...mudanca }, contexto)
  let resultado: string | undefined
  await act(async () => { resultado = cartoes.get('A')!(null) })
  expect(resultado).toBe('avisado')
  expect(iniciar).not.toHaveBeenCalled()
  expect(push).not.toHaveBeenCalled()
  expect(host.querySelector('[role=alert]')?.textContent).toBe(textoDoMotivo(motivo))
})
test('pedido de próxima em atendimento só abre o painel, e o card sai do registro ao desmontar', async () => {
  const { contexto, cartoes } = contextoLocalizar()
  await montarNaLocalizar({ ...empresa, situacao: 'atendimento' }, contexto)
  await act(async () => cartoes.get('A')!(null))
  expect(iniciar).not.toHaveBeenCalled()
  expect(contexto.guardarOrdem).toHaveBeenCalledExactlyOnceWith(null, 'A')
  expect(push).toHaveBeenCalledExactlyOnceWith('/fila/localizar/atendimento/A?origem=banco&pagina=2&pesquisado=1', { scroll: false })
  await act(async () => root.render(null))
  expect(cartoes.has('A')).toBe(false)
})
test('clique que abre o painel lateral guarda a ordem antes de navegar', async () => {
  const ordem: string[] = []
  push.mockImplementationOnce(() => { ordem.push('push') })
  const { contexto } = contextoLocalizar()
  vi.mocked(contexto.guardarOrdem).mockImplementation(() => { ordem.push('ordem') })
  await montarNaLocalizar({ ...empresa, situacao: 'atendimento' }, contexto)
  await clicar('Continuar atendimento')
  expect(ordem).toEqual(['ordem', 'push'])
  expect(contexto.guardarOrdem).toHaveBeenCalledWith(null, 'A')
})
test('pedido de próxima com o card ocupado não inicia e responde ocupado', async () => {
  const { contexto, cartoes } = contextoLocalizar()
  iniciar.mockResolvedValueOnce({ ok: false, motivo: 'conflito' })
  await montarNaLocalizar(empresa, contexto)
  await clicar('Iniciar atendimento')
  expect(iniciar).toHaveBeenCalledOnce()
  let resultado: string | undefined
  await act(async () => { resultado = cartoes.get('A')!(null) })
  expect(resultado).toBe('ocupado')
  expect(iniciar).toHaveBeenCalledOnce()
})
