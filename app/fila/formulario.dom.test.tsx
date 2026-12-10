// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect,test,vi } from 'vitest'
const replace=vi.hoisted(()=>vi.fn())
const resposta=vi.hoisted(()=>({destino:{tipo:'funil',negociacaoId:'n1'} as unknown}))
vi.mock('next/navigation',()=>({useRouter:()=>({replace})}))
vi.mock('./cartao',()=>({Cartao:()=>null}))
vi.mock('@/src/features/contato/formulario',()=>({FormularioContato:({rascunho,onDraftChange,onSaved,empresaId,rotuloSeguir}:{rascunho?:{nota:string};onDraftChange:(v:unknown)=>void;onSaved:(id:string,r:unknown)=>void;empresaId:string;rotuloSeguir?:string})=><div><p>{rascunho?.nota}</p><button onClick={()=>onDraftChange({tipo:'nao_liguei',nota:'Nota '+empresaId,proximoPasso:'',proximoPassoData:''})}>Anotar</button><button onClick={()=>onSaved(empresaId,{ok:true,erro:null,repetida:false,leituraDestino:{ok:true,destino:{tipo:'permanecer'}},chave:'confirmada',rascunho})}>Salvar</button>{rotuloSeguir&&<button onClick={()=>onSaved(empresaId,{ok:true,erro:null,repetida:false,leituraDestino:{ok:true,destino:resposta.destino},chave:'confirmada',rascunho,seguir:true})}>{rotuloSeguir}</button>}<button onClick={()=>onSaved(empresaId,{ok:true,erro:null,repetida:false,leituraDestino:{ok:true,destino:resposta.destino},chave:'confirmada',rascunho,seguir:false})}>Registrar com destino</button></div>}))
vi.mock('@/src/features/contato/linha-do-tempo',()=>({LinhaDoTempo:()=><div data-testid="linha"/>}))
import { Formulario } from './formulario'
import { RascunhosProvider } from './rascunhos'
import type { ResumoEmpresa } from '@/src/lib/empresa-visual'
test('provider preserva duas empresas ao navegar e limpa somente a empresa salva',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  const base:ResumoEmpresa={referencia:{tipo:'cadastro',empresaId:'A'},id:'A',nome:'Aurora',cnpj:null,cnae:null,atividade:null,bairro:null,cidade:null,uf:null,origens:['banco'],recebidaEm:null,situacao:'atendimento',versao:2,negociacaoId:null}
  async function mostrar(id:string){await act(async()=>root.render(<RascunhosProvider><Formulario empresa={{...base,id,referencia:{tipo:'cadastro',empresaId:id}}} fase="inicial" filtros={{}} contatos={[]}/></RascunhosProvider>))}
  async function clicar(nome:string){await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===nome)!.click())}
  try {await mostrar('A');await clicar('Anotar');await mostrar('B');await clicar('Anotar');await mostrar('A');expect(host.textContent).toContain('Nota A');await clicar('Salvar');await mostrar('B');expect(host.textContent).toContain('Nota B');await mostrar('A');expect(host.textContent).not.toContain('Nota A')}
  finally {await act(async()=>root.unmount());host.remove()}
})
const lateral={destinoAcoes:null,aoEditar:()=>{},aoSalvar:()=>{},aoMudarEnvio:()=>{},aoCancelar:()=>{}}
test('painel mostra telefones, última nota, formulário e histórico nessa ordem',async()=>{
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  const empresa:ResumoEmpresa={referencia:{tipo:'cadastro',empresaId:'A'},id:'A',nome:'Aurora',cnpj:null,cnae:null,atividade:null,bairro:null,cidade:null,uf:null,origens:['banco'],recebidaEm:null,situacao:'atendimento',versao:2,negociacaoId:null,telefones:['11988887777'],contatoNome:'Marta'}
  const contatos=[
    {id:'2',tipo:'ligacao',nota:'Pediu retorno na sexta '+'x'.repeat(200),proximoPasso:'Enviar proposta',proximoPassoData:null,criadoEm:new Date('2026-12-08T15:00:00Z'),autor:null},
    {id:'1',tipo:'ligacao',nota:'Nota antiga',proximoPasso:null,proximoPassoData:null,criadoEm:new Date('2026-12-01T15:00:00Z'),autor:null},
  ]
  try {
    await act(async()=>root.render(<RascunhosProvider><Formulario empresa={empresa} fase="inicial" filtros={{}} contatos={contatos} lateral={lateral}/></RascunhosProvider>))
    const html=host.innerHTML
    const telefone=html.indexOf('href="tel:')
    const nota=html.indexOf('Pediu retorno na sexta')
    const secao=html.indexOf('aria-label="Registrar atendimento"')
    const linha=html.indexOf('data-testid="linha"')
    expect(telefone).toBeGreaterThanOrEqual(0)
    expect(telefone).toBeLessThan(nota)
    expect(nota).toBeLessThan(secao)
    expect(secao).toBeLessThan(linha)
    expect(host.textContent).toContain('08/12/2026')
    expect(host.textContent).toContain('Próximo passo: Enviar proposta')
    expect(host.textContent).not.toContain('Nota antiga')
    expect(host.textContent).toContain('Pediu retorno na sexta '+'x'.repeat(139-'Pediu retorno na sexta '.length)+'…')
    expect(host.textContent).not.toContain('x'.repeat(140))
  } finally {await act(async()=>root.unmount());host.remove()}
})
function montar(empresa:ResumoEmpresa,contatos:unknown[],comLateral:boolean){
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  const pronto=act(async()=>root.render(<RascunhosProvider><Formulario empresa={empresa} fase="inicial" filtros={{}} contatos={contatos as never} lateral={comLateral?lateral:undefined}/></RascunhosProvider>))
  return {host,pronto,fechar:async()=>{await act(async()=>root.unmount());host.remove()}}
}
const base2:ResumoEmpresa={referencia:{tipo:'cadastro',empresaId:'A'},id:'A',nome:'Aurora',cnpj:null,cnae:null,atividade:null,bairro:null,cidade:null,uf:null,origens:['banco'],recebidaEm:null,situacao:'atendimento',versao:2,negociacaoId:null,telefones:['11988887777']}
const contato=(nota:string)=>({id:'9',tipo:'ligacao',nota,proximoPasso:null,proximoPassoData:null,criadoEm:new Date('2026-12-08T15:00:00Z'),autor:null})
test('sem lateral o Formulario não renderiza telefones, mas mantém a última nota',async()=>{
  const m=montar(base2,[contato('Nota recente')],false);await m.pronto
  try {expect(m.host.querySelectorAll('a[href^="tel:"]').length).toBe(0);expect(m.host.textContent).toContain('Nota recente')} finally {await m.fechar()}
})
test('painel lateral esconde telefones quando a empresa está indisponível ou arquivada',async()=>{
  for (const situacao of ['indisponivel','arquivada'] as const) {
    const m=montar({...base2,situacao},[],true);await m.pronto
    try {expect(m.host.querySelectorAll('a[href^="tel:"]').length).toBe(0)} finally {await m.fechar()}
  }
})
test('última nota só aparece com nota ou próximo passo, nunca só com a data',async()=>{
  const ultima=(host:HTMLElement)=>host.querySelector('section[aria-label="Última nota"]')
  for (const nota of [null,'','   ']) {
    const m=montar(base2,[{...contato(''),nota}],true);await m.pronto
    try {expect(ultima(m.host)).toBeNull()} finally {await m.fechar()}
  }
  const passo=montar(base2,[{...contato(''),nota:null,proximoPasso:'Enviar proposta'}],true);await passo.pronto
  try {expect(ultima(passo.host)?.textContent).toContain('Próximo passo: Enviar proposta')} finally {await passo.fechar()}
  const comNota=montar(base2,[contato('Falou com a Maria')],true);await comNota.pronto
  try {expect(ultima(comNota.host)?.textContent).toContain('Falou com a Maria')} finally {await comNota.fechar()}
})
test('a nota é cortada em 140 caracteres com reticências e nota curta fica sem elas',async()=>{
  const longa='a'.repeat(139)+'b'.repeat(10)
  const m=montar(base2,[contato(longa)],true);await m.pronto
  try {expect(m.host.textContent).toContain('a'.repeat(139)+'…');expect(m.host.textContent).not.toContain('b')} finally {await m.fechar()}
  const exata='c'.repeat(140)
  const n=montar(base2,[contato(exata)],true);await n.pronto
  try {expect(n.host.textContent).toContain(exata);expect(n.host.textContent).not.toContain('…')} finally {await n.fechar()}
})

test('Registrar e próxima só aparece com aoSalvarEProxima e entrega o aviso do destino sem navegar',async()=>{
  const aoSalvar=vi.fn(),aoSalvarEProxima=vi.fn()
  const clicar=async(host:HTMLElement,nome:string)=>act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent===nome)!.click())
  const sem=montar(base2,[],true);await sem.pronto
  try {expect(sem.host.textContent).not.toContain('Registrar e próxima')} finally {await sem.fechar()}
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
  const filtros={origem:'google',pagina:'3'}
  try {
    await act(async()=>root.render(<RascunhosProvider><Formulario empresa={{...base2,nome:'SANTA SECURITY'}} fase="inicial" filtros={filtros} contatos={[]} lateral={{...lateral,aoSalvar,aoSalvarEProxima}}/></RascunhosProvider>))
    resposta.destino={tipo:'funil',negociacaoId:'n1'}
    await clicar(host,'Registrar e próxima')
    expect(aoSalvarEProxima).toHaveBeenCalledExactlyOnceWith({texto:'SANTA SECURITY foi para o Funil.',href:'/funil?negociacao=n1'})
    expect(aoSalvar).not.toHaveBeenCalled();expect(replace).not.toHaveBeenCalled()
    resposta.destino={tipo:'sem_interesse'}
    await clicar(host,'Registrar e próxima')
    expect(aoSalvarEProxima).toHaveBeenLastCalledWith({texto:'SANTA SECURITY foi para Sem interesse.',href:'/fila/localizar?origem=google&disponibilidade=sem_interesse&pagina=1'})
    resposta.destino={tipo:'permanecer'}
    await clicar(host,'Registrar e próxima')
    expect(aoSalvarEProxima).toHaveBeenLastCalledWith(null)
    resposta.destino={tipo:'funil',negociacaoId:'n2'}
    await clicar(host,'Registrar com destino')
    expect(aoSalvarEProxima).toHaveBeenCalledTimes(3)
    expect(aoSalvar).toHaveBeenCalledOnce()
    aoSalvar.mock.calls[0][0]()
    expect(replace).toHaveBeenCalledWith('/funil?negociacao=n2')
  } finally {await act(async()=>root.unmount());host.remove();replace.mockClear()}
})
