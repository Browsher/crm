'use client'
import { BotaoLink } from '@/src/components/ui/botao-link'
import { useContext, useEffect, useId, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CardEmpresa } from '@/src/components/crm/card-empresa'
import { EmpresaDialogo } from '@/src/components/crm/empresa-dialogo'
import { ContextoAtendimentoLista } from '@/src/components/crm/contexto-atendimento'
import { ContextoResultadoBusca } from '@/src/components/crm/contexto-resultado-busca'
import { Button } from '@/src/components/ui/button'
import { acaoEmpresa, type AcaoEmpresa, type ReferenciaEmpresa, type ResumoEmpresa } from '@/src/lib/empresa-visual'
import { urlPessoal, type FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import { textoDoMotivo } from '@/src/features/contato/mensagens'
import { iniciarAtendimentoAcao, retomarAtendimentoAcao } from './atendimento/acoes'
import { idGatilhoAtendimento, urlAtendimento, urlAtendimentoLateral } from './localizar/navegacao'
import { useRetomadaNaConsulta } from './localizar/recuperacao-retomada'
import { ContextoOrdemLocalizar, type AvisoDestino, type InicioProxima } from './localizar/proxima'

export function Cartao({ empresa, filtros = {}, hrefCarteira, bloquearRetomada = false, escopoConsulta, naFichaCarteira, consultaRecolhida }: {
  empresa: ResumoEmpresa; filtros?: FiltrosPessoais; hrefCarteira?: string; bloquearRetomada?: boolean; escopoConsulta?: string
  naFichaCarteira?: 'direta' | 'interceptada'
  consultaRecolhida?: boolean
}) {
  const router = useRouter()
  const retomarNaConsulta = useRetomadaNaConsulta()
  const resultadoBusca = useContext(ContextoResultadoBusca)
  const atendimentoNaLista = useContext(ContextoAtendimentoLista)
  const atendimentoLateral = resultadoBusca?.atendimento ?? atendimentoNaLista
  const ordemLocalizar = useContext(ContextoOrdemLocalizar)
  const idCartao = useId()
  const [consulta, setConsulta] = useState<{ referencia: ReferenciaEmpresa; gatilho: HTMLButtonElement; escopo?: string } | null>(null)
  if (consulta && consulta.escopo !== escopoConsulta) setConsulta(null)
  const [erro, setErro] = useState('')
  const [confirmarNaConsulta, setConfirmarNaConsulta] = useState(false)
  const [resolvido, setResolvido] = useState<boolean | { versaoAtendimento: number }>(false)
  if (typeof resolvido === 'object' && empresa.versao !== null && empresa.versao >= resolvido.versaoAtendimento) {
    setResolvido(false)
  }
  const [pendente, iniciar] = useTransition()
  const ocupado = useRef(false)
  const chaveResolvida = useRef<string | null>(null)
  const storage = 'crm:acao-empresa:v1:' + empresa.id
  const idAcao = empresa.id && atendimentoLateral ? atendimentoLateral.prefixoAcao + empresa.id + (atendimentoNaLista ? idCartao : '')
    : consultaRecolhida !== undefined && empresa.id ? idGatilhoAtendimento(empresa.id) : undefined
  function atualizar() {
    if (atendimentoLateral) atendimentoLateral.atualizar()
    else router.refresh()
  }
  function abrirAtendimento(id: string, aviso: AvisoDestino | null = null) {
    if (atendimentoLateral && idAcao) atendimentoLateral.abrir(id, idAcao)
    else if (consultaRecolhida === undefined) router.push(urlAtendimento(id, filtros))
    else {
      // A ordem da página vale a partir desta abertura, para "Registrar e próxima".
      ordemLocalizar?.guardarOrdem(aviso, id)
      router.push(urlAtendimentoLateral(id, filtros, consultaRecolhida), { scroll: false })
    }
  }
  function destino(acao: Extract<AcaoEmpresa, { href: string }>) {
    if (acao.tipo === 'carteira' && hrefCarteira?.startsWith(acao.href + '?')) return hrefCarteira
    return acao.href
  }
  // O resultado só interessa a "Registrar e próxima": 'avisado' quando o próprio card já mostra o motivo.
  function acionar(acao: AcaoEmpresa, avisoAbertura: AvisoDestino | null = null): InicioProxima {
    if (ocupado.current || resolvido || atendimentoLateral?.bloqueado) return 'ocupado'
    let salvo: string | null
    try {
      salvo = sessionStorage.getItem(storage)
      const c: unknown = salvo ? JSON.parse(salvo) : null
      // O comando transmitido tem precedência sobre a ação do snapshot atual.
      // Identificados só podem sair pelo controlador autenticado da consulta.
      if (c && typeof c === 'object' && 'usuarioId' in c) {
        if (retomarNaConsulta?.({ empresaId: empresa.id ?? '' }, filtros, consultaRecolhida)) return 'iniciado'
        if (!retomarNaConsulta || ('tipo' in c && c.tipo === 'retomar')) {
          setConfirmarNaConsulta(true)
          setErro('Há um envio identificado pendente. Abra Localizar empresas para conferir e confirmar a retomada.')
          return 'avisado'
        }
      }
    } catch { setErro('Não foi possível recuperar o envio anterior. Confira o armazenamento desta aba.'); return 'avisado' }
    if (bloquearRetomada && acao.tipo === 'retomar') return 'ocupado'
    if (acao.tipo === 'retomar' && retomarNaConsulta?.(acao, filtros, consultaRecolhida)) return 'iniciado'
    const comandoLateral = idAcao ? atendimentoLateral?.travarComando(idAcao) : undefined
    if (atendimentoLateral && !comandoLateral) return 'ocupado'
    ocupado.current = true
    iniciar(async () => {
      try {
        if ('href' in acao && !salvo) {
          if (acao.tipo === 'continuar' && empresa.id) {
            abrirAtendimento(empresa.id, avisoAbertura)
            return
          }
          const href = destino(acao)
          if (acao.tipo === 'carteira' && hrefCarteira === href) router.push(href, { scroll: false })
          else router.push(href)
          return
        }
        const comando = salvo ? JSON.parse(salvo) : 'empresaId' in acao ? { id: acao.empresaId, chave: crypto.randomUUID(), versao: acao.versao, tipo: acao.tipo } : null
        if (!comando) return
        sessionStorage.setItem(storage, JSON.stringify(comando))
        const form = new FormData()
        form.set('id', comando.id); form.set('chave', comando.chave); form.set('versao', String(comando.versao))
        const r = await (comando.tipo === 'retomar' ? retomarAtendimentoAcao : iniciarAtendimentoAcao)(form)
        chaveResolvida.current = comando.chave
        if (!r.ok) { setErro(textoDoMotivo(r.motivo)); setResolvido(!['sem_permissao','nao_encontrada'].includes(r.motivo)); return }
        // RPC confirmada: limpeza/navegação não podem anunciar resultado desconhecido.
        setResolvido(true)
        setErro('Envio confirmado. Atualize a página para conferir a situação atual.')
        try {
          const atual = sessionStorage.getItem(storage)
          if (atual && JSON.parse(atual).chave !== comando.chave) return
          sessionStorage.removeItem(storage)
          if (comandoLateral && !comandoLateral.estaAtivo()) {
            if (atendimentoNaLista && comando.id === empresa.id && !r.aviso) {
              setResolvido({ versaoAtendimento: r.versao })
              setErro('')
              atualizar()
            }
            return
          }
          const leitura = r.leituraDestino
          if (!leitura?.ok || leitura.destino.tipo === 'indisponivel') { atualizar(); return }
          const d = leitura.destino
          setErro(r.aviso ?? '')
          if (d.tipo === 'atendimento') {
            abrirAtendimento(d.empresaId, avisoAbertura)
            // O card fica montado sob a lateral. Libere-o quando a lista mostrar a versão confirmada.
            if ((consultaRecolhida !== undefined || atendimentoLateral) && d.empresaId === empresa.id && !r.aviso) {
              setResolvido({ versaoAtendimento: r.versao })
            }
          }
          if (d.tipo === 'funil') router.push('/funil?negociacao=' + encodeURIComponent(d.negociacaoId))
          if (d.tipo === 'carteira') {
            if (naFichaCarteira && d.empresaId === empresa.id) { router.refresh(); return }
            const canonico = '/carteira/' + encodeURIComponent(d.empresaId)
            const href = hrefCarteira?.startsWith(canonico + '?') ? hrefCarteira : canonico
            if (naFichaCarteira === 'direta') location.assign(href)
            else if (hrefCarteira === href) router.push(href, { scroll: false })
            else router.push(href)
          }
          if (d.tipo === 'sem_interesse') router.push(urlPessoal({ ...filtros, disponibilidade: 'sem_interesse' }, 1))
        } catch { setErro('Envio confirmado. Atualize a página para conferir a situação atual.') }
      } catch { setErro('Não foi possível confirmar. Tente novamente para confirmar o mesmo envio.') }
      finally { ocupado.current = false; comandoLateral?.liberar() }
    })
    return 'iniciado'
  }
  // "Registrar e próxima": a lista chama este card quando o pedido é dele, e o card roda o
  // mesmo comando do clique (mesma chave idempotente, mesmo sessionStorage). Se a ação mudou
  // desde que a ordem foi guardada, nada é iniciado, e o card mostra o erro que o clique no
  // botão vencido traria do banco (atendimento_executar): sem_permissao se a empresa passou a
  // outro vendedor, desatualizada nos demais casos (versão ou situação mudou).
  useEffect(() => {
    if (!ordemLocalizar || !empresa.id) return
    return ordemLocalizar.registrarProxima(empresa.id, aviso => {
      const acao = acaoEmpresa(empresa)
      if (acao?.tipo === 'iniciar' || acao?.tipo === 'continuar') return acionar(acao, aviso)
      setErro(textoDoMotivo(empresa.motivoIndisponibilidade === 'outro_responsavel' ? 'sem_permissao' : 'desatualizada'))
      return 'avisado'
    })
  })
  return <div aria-busy={pendente}><CardEmpresa empresa={empresa} idAcao={idAcao} aoVer={resultadoBusca?.verEmpresa ?? ((referencia, gatilho) => setConsulta({ referencia, gatilho, escopo: escopoConsulta }))} aoAcionar={acao => { acionar(acao) }} acaoBloqueada={atendimentoLateral?.bloqueado || (bloquearRetomada && empresa.situacao === 'sem_interesse')} consultaBloqueada={atendimentoLateral?.consultaBloqueada} />
    {erro && <p role="alert">{erro}</p>}
    {confirmarNaConsulta && <BotaoLink href={urlPessoal(filtros, Number(filtros.pagina || 1))} variant="outline">Confirmar em Localizar empresas</BotaoLink>}
    {resolvido && <Button variant="outline" disabled={atendimentoLateral?.bloqueado} onClick={() => {
      try {
        const salvo = sessionStorage.getItem(storage)
        if (salvo && JSON.parse(salvo).chave === chaveResolvida.current) sessionStorage.removeItem(storage)
        setResolvido(false); setErro(''); atualizar()
      } catch { setErro('Envio resolvido. Atualize a página para conferir as anotações desta aba.') }
    }}>Atualizar empresa</Button>}
    {consulta && <EmpresaDialogo referencia={consulta.referencia} origem={consulta.gatilho} aoFechar={() => setConsulta(null)} />}
  </div>
}
