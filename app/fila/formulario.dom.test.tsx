// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect,test,vi } from 'vitest'
vi.mock('next/navigation',()=>({useRouter:()=>({replace:vi.fn()})}))
vi.mock('./cartao',()=>({Cartao:()=>null}))
vi.mock('@/src/features/contato/formulario',()=>({FormularioContato:({rascunho,onDraftChange,onSaved,empresaId}:{rascunho?:{nota:string};onDraftChange:(v:unknown)=>void;onSaved:(id:string,r:unknown)=>void;empresaId:string})=><div><p>{rascunho?.nota}</p><button onClick={()=>onDraftChange({tipo:'nao_liguei',nota:'Nota '+empresaId,proximoPasso:'',proximoPassoData:''})}>Anotar</button><button onClick={()=>onSaved(empresaId,{ok:true,erro:null,repetida:false,leituraDestino:{ok:true,destino:{tipo:'permanecer'}},chave:'confirmada',rascunho})}>Salvar</button></div>}))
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
test('a nota é cortada em 140 caracteres com reticências e nota curta fica sem elas',async()=>{
  const longa='a'.repeat(139)+'b'.repeat(10)
  const m=montar(base2,[contato(longa)],true);await m.pronto
  try {expect(m.host.textContent).toContain('a'.repeat(139)+'…');expect(m.host.textContent).not.toContain('b')} finally {await m.fechar()}
  const exata='c'.repeat(140)
  const n=montar(base2,[contato(exata)],true);await n.pronto
  try {expect(n.host.textContent).toContain(exata);expect(n.host.textContent).not.toContain('…')} finally {await n.fechar()}
})
