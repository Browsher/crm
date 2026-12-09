'use client'

import { BotaoLink } from '@/src/components/ui/botao-link'
import { RegiaoPendente } from '@/src/components/ui/regiao-pendente'
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/src/components/ui/button'
import { Input } from '@/src/components/ui/input'
import { NativeSelect } from '@/src/components/ui/native-select'
import { EstadoVazio } from '@/src/components/crm/estado-vazio'
import { PainelFiltros } from '@/src/components/crm/painel-filtros'
import { Cartao } from '../cartao'
import type { ConsultaAtendimentoPessoal } from '@/src/server/prospeccao-pessoal'
import { UFS } from '@/src/features/busca-empresas/filtros'
import { urlPessoal, type FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'


import { useRetomadaBloqueada } from './recuperacao-retomada'
import { ID_CONTINUAR_FIM, ID_TITULO_RESULTADOS } from './navegacao'
import { assinarPedido, consultaDaPagina, consumirPedido, ContextoOrdemLocalizar, destinoContinuar, guardarOrdem, interpretarPedido, lerPedidoBruto, ordemDaPagina, type AvisoDestino, type ContextoOrdem, type InicioProxima } from './proxima'
import styles from './pessoal.module.css'

type Props={filtros:FiltrosPessoais;dados:ConsultaAtendimentoPessoal;recolhido:boolean}
type Chegada={fim:boolean;aviso:AvisoDestino|null;indisponivel:boolean}
export function LocalizarPessoal({filtros,dados,recolhido:inicial}:Props) {
  const router=useRouter()
  const bloquearRetomada=useRetomadaBloqueada()
  const [recolhido,setRecolhido]=useState(inicial)
  const [mais,setMais]=useState(false)
  const [pendente,iniciar]=useTransition()
  const formulario=useRef<HTMLFormElement>(null)
  function valores():FiltrosPessoais {
    return Object.fromEntries(new FormData(formulario.current!).entries()) as FiltrosPessoais
  }
  function pesquisar(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const v=valores()
    setRecolhido(true)
    iniciar(()=>router.push(urlPessoal(v,1,true),{scroll:false}))
  }
  const pagina=Number(filtros.pagina||1)
  const pathname=usePathname()
  const consulta=consultaDaPagina(filtros)
  // "Registrar e próxima": o pedido vale com o painel já fechado e a lista de volta nesta consulta.
  const naConsulta=pathname==='/fila/localizar'
  const pedidoBruto=useSyncExternalStore(assinarPedido,lerPedidoBruto,()=>null)
  const [pedidoVisto,setPedidoVisto]=useState<string|null>(null)
  // indisponivel: a próxima não começou e o card dela não diz por quê (saiu da página, card ocupado).
  const [chegada,setChegada]=useState<Chegada|null>(null)
  if(pedidoBruto!==pedidoVisto&&(pedidoBruto===null||naConsulta)){
    setPedidoVisto(pedidoBruto)
    const pedido=interpretarPedido(pedidoBruto,consulta)
    const id=pedido?.empresaId
    // Com a próxima nesta página, quem decide é o card dela (ver o efeito abaixo). Sem próxima,
    // ou se ela saiu da página (nada é iniciado), a lista avisa.
    if(pedido)setChegada(id&&dados.empresas.some(e=>e.id===id)?null:{fim:id===null,aviso:pedido.aviso,indisponivel:id!==null})
  }
  const cartoes=useRef(new Map<string,(aviso:AvisoDestino|null)=>InicioProxima>())
  // Ler e remover: Strict Mode, refresh e nova leitura não iniciam a próxima outra vez.
  useEffect(()=>{
    if(!naConsulta||pedidoBruto===null)return
    const pedido=consumirPedido(consulta)
    if(!pedido?.empresaId)return
    const inicio=cartoes.current.get(pedido.empresaId)?.(pedido.aviso)
    // Iniciada, o aviso vai para o painel dela. Senão, fica na lista; e, se o card não disse
    // por que não começou, a lista diz.
    if(inicio==='avisado'&&pedido.aviso)setChegada({fim:false,aviso:pedido.aviso,indisponivel:false})
    if(inicio==='ocupado')setChegada({fim:false,aviso:pedido.aviso,indisponivel:true})
  },[naConsulta,pedidoBruto,consulta])
  // "Continuar" relê a mesma página; só vai à seguinte se a relida não tiver card de atendimento.
  const [releitura,setReleitura]=useState<ConsultaAtendimentoPessoal|null>(null)
  const [seguinte,setSeguinte]=useState<string|null>(null)
  if(releitura&&releitura!==dados){
    setReleitura(null);setChegada(null)
    if(destinoContinuar(ordemDaPagina(dados.empresas,consulta).itens.length,pagina,dados.total)==='seguinte')setSeguinte(urlPessoal(filtros,pagina+1,true))
  }
  const seguida=useRef<string|null>(null)
  useEffect(()=>{
    if(!seguinte||seguida.current===seguinte)return
    seguida.current=seguinte
    iniciar(()=>router.push(seguinte))
  },[seguinte,router])
  function continuar(){setReleitura(dados);iniciar(()=>router.refresh())}
  // "Fim desta página" recebe o foco em "Continuar", o próximo passo de quem vinha do painel.
  const botaoContinuar=useRef<HTMLButtonElement>(null)
  const fim=Boolean(chegada?.fim)
  useEffect(()=>{if(fim)botaoContinuar.current?.focus({preventScroll:true})},[fim])
  const ordem:ContextoOrdem={
    guardarOrdem:(aviso,empresaId)=>guardarOrdem({...ordemDaPagina(dados.empresas,consulta),...(aviso?{aviso,avisoPara:empresaId}:{})}),
    registrarProxima:(empresaId,iniciarProxima)=>{
      cartoes.current.set(empresaId,iniciarProxima)
      return ()=>{if(cartoes.current.get(empresaId)===iniciarProxima)cartoes.current.delete(empresaId)}
    },
  }
  const origem=filtros.origem==='google'?'Buscas no Google':filtros.origem==='banco'?'Banco de empresas':'Google e banco de empresas'
  return <ContextoOrdemLocalizar.Provider value={ordem}>
    {recolhido&&<div className={styles.resumo}><div><strong>Filtros da pesquisa</strong><p>{[filtros.nicho,filtros.endereco,filtros.nome,filtros.cnpj,filtros.cnae,filtros.cidade,filtros.uf].filter(Boolean).join(' · ')||'Todos os nichos e bairros'}</p></div><Button variant="outline" onClick={()=>setRecolhido(false)} aria-expanded={false} aria-controls="filtros-pessoais">Editar filtros</Button></div>}
    <form ref={formulario} id="filtros-pessoais" className={styles.formulario} hidden={recolhido} onSubmit={pesquisar}>
      <PainelFiltros className={styles.filtros} acoes={<div className={styles.acoes}><small>Pressione Enter para pesquisar e recolher os filtros.</small><div><BotaoLink href={urlPessoal({origem:filtros.origem,disponibilidade:filtros.disponibilidade})} variant="outline">Limpar filtros</BotaoLink><Button type="submit" disabled={pendente}>{pendente?'Pesquisando…':'Pesquisar empresas'}</Button></div></div>}>
      <div className={styles.campos}>
      <input type="hidden" name="origem" value={filtros.origem||''}/>
      <div className={styles.principais}>
        <div><label htmlFor="nicho-pessoal">Nicho</label><NativeSelect id="nicho-pessoal" name="nicho" defaultValue={filtros.nicho||''} onChange={e=>{const v=valores();v.nicho=e.target.value;v.endereco='';iniciar(()=>router.push(urlPessoal(v),{scroll:false}))}}><option value="">Todos os nichos</option>{dados.nichos.map(n=><option key={n}>{n}</option>)}</NativeSelect></div>
        <div><label htmlFor="endereco-pessoal">Endereço</label><NativeSelect id="endereco-pessoal" name="endereco" aria-describedby="endereco-pessoal-ajuda" defaultValue={filtros.endereco||''}><option value="">Todos os bairros disponíveis</option>{dados.bairros.map(b=><option key={b}>{b}</option>)}</NativeSelect><small id="endereco-pessoal-ajuda">Bairros com empresas no nicho escolhido.</small></div>
      </div>
      <section className={styles.mais}><h2><button type="button" aria-expanded={mais} aria-controls="mais-filtros-pessoais" aria-labelledby="mais-filtros-titulo" aria-describedby="mais-filtros-descricao" onClick={()=>setMais(!mais)}><span><strong id="mais-filtros-titulo">Mais filtros</strong><small id="mais-filtros-descricao">Refine por nome, CNPJ, localização e dados cadastrais.</small></span><ChevronDown aria-hidden="true" className={mais?styles.aberto:''}/></button></h2>
        <div id="mais-filtros-pessoais" hidden={!mais} className={styles.avancados}>
          <section><h3>Identificação</h3><div className={styles.grade}>
            <label>Nome da empresa<Input name="nome" defaultValue={filtros.nome} maxLength={100} autoComplete="off" type="search" placeholder="Ex.: Armarinhos Horizonte…"/></label>
            <label>CNPJ<Input name="cnpj" defaultValue={filtros.cnpj} maxLength={18} autoComplete="off" inputMode="numeric" placeholder="Ex.: 11.222.333/0001-81…"/></label>
            <label>CNAE principal<Input name="cnae" defaultValue={filtros.cnae} maxLength={12} autoComplete="off" placeholder="Ex.: 4755-5/02…"/></label>
          </div></section>
          <section><h3>Região e CEP</h3><div className={styles.grade}>
            <label>Estado<NativeSelect name="uf" defaultValue={filtros.uf||''}><option value="">Todos</option>{UFS.map(uf=><option key={uf}>{uf}</option>)}</NativeSelect></label>
            <label>Cidade<Input name="cidade" defaultValue={filtros.cidade} maxLength={100} autoComplete="off" placeholder="Ex.: São Paulo…"/></label>
            <label>CEP<Input name="cep" defaultValue={filtros.cep} maxLength={9} inputMode="numeric" autoComplete="off" placeholder="Ex.: 03010-000…"/></label>
          </div></section>
          <section><h3>Atendimento</h3><div className={styles.grade}><label>Disponibilidade<NativeSelect name="disponibilidade" defaultValue={filtros.disponibilidade||''}><option value="">Todas</option><option value="disponivel">A contatar</option><option value="comigo">Em atendimento</option><option value="sem_interesse">Sem interesse</option></NativeSelect></label></div></section>
          <section><h3>Dados cadastrais</h3><div className={styles.grade}>
            <label>Porte<NativeSelect name="porte" defaultValue={filtros.porte||''}><option value="">Todos</option><option value="MEI">MEI</option><option value="ME">Microempresa (ME)</option><option value="EPP">Pequeno porte (EPP)</option><option value="DEMAIS">Demais portes</option><option value="sem">Sem informação</option></NativeSelect></label>
            <label>Abertura a partir de<Input name="aberturaDe" defaultValue={filtros.aberturaDe} type="date" autoComplete="off"/></label>
            <label>Abertura até<Input name="aberturaAte" defaultValue={filtros.aberturaAte} type="date" autoComplete="off"/></label>
          </div></section>
        </div>
      </section>
      </div></PainelFiltros>
    </form>
    <RegiaoPendente as="section" aria-labelledby={ID_TITULO_RESULTADOS} pendente={pendente} className={styles.resultados}>
      <header className={styles.cabecalho}><div><h2 id={ID_TITULO_RESULTADOS} tabIndex={-1}>Todas as minhas empresas</h2><p>{filtros.disponibilidade==='sem_interesse'?'Sem interesse · ':''}{origem}</p></div><p role="status">{dados.total} {dados.total===1?'empresa':'empresas'}</p></header>
      {chegada&&<div role="status" className={styles.chegada}>
        {chegada.aviso&&<p>{chegada.aviso.texto}<BotaoLink href={chegada.aviso.href} variant="outline" size="sm">Abrir</BotaoLink></p>}
        {chegada.indisponivel&&<p>Esta empresa não está mais disponível para atendimento.</p>}
        {chegada.fim&&<div className={styles.fim}><h3>Fim desta página</h3><Button ref={botaoContinuar} id={ID_CONTINUAR_FIM} type="button" onClick={continuar} disabled={pendente}>Continuar</Button></div>}
      </div>}
      {dados.empresas.length===0?<EstadoVazio nivelTitulo={3} titulo="Nenhuma empresa com esses filtros" descricao="Edite os filtros ou busque novas empresas na Prospecção." acao={{rotulo:'Editar filtros',aoAcionar:()=>setRecolhido(false),variante:'outline'}}/>:<ul className={styles.cartoes}>{dados.empresas.map(e=><li key={e.id}>
        <Cartao empresa={e} filtros={filtros} bloquearRetomada={bloquearRetomada} consultaRecolhida={recolhido} />
      </li>)}</ul>}
      {(pagina>1||pagina*20<dados.total)&&<nav aria-label="Páginas das minhas empresas" className={styles.paginacao}>{pagina>1&&<BotaoLink href={urlPessoal(filtros,pagina-1,true)} variant="outline">Página anterior</BotaoLink>}<span>Página {pagina}</span>{pagina*20<dados.total&&<BotaoLink href={urlPessoal(filtros,pagina+1,true)} variant="outline">Próxima página</BotaoLink>}</nav>}
    </RegiaoPendente>
  </ContextoOrdemLocalizar.Provider>
}
