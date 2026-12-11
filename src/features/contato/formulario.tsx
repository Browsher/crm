'use client'
import { useActionState, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { prepararContatoAcao, registrarContatoAcao, type EstadoContato } from './acao'
import { ROTULO, TIPOS_CONTATO, type TipoContato } from './tipos'
import { validarContatoDireto } from './regras'
import { CamposLigacao, rascunhoDaLigacao } from './campos-ligacao'
import { completarRascunho, decodificarSessaoContato, lerSessaoContato, limparContatoConfirmado, prepararEnvio, rascunhoInicial, type EnvioContato, type RascunhoContato } from './rascunho'
import { NativeSelect } from '@/src/components/ui/native-select'
import type { CanalContato } from '@/src/lib/atendimento'
import { dataCivilSaoPaulo } from '@/src/lib/agenda-periodos'
import { linkTelefone } from '@/src/lib/telefone'
import { dataCurta, dataHoraCurta, dataTentarDeNovo } from '@/src/lib/tentativas'
import { Button } from '@/src/components/ui/button'
import { Choice } from '@/src/components/ui/choice'
import { Input } from '@/src/components/ui/input'
import { Label } from '@/src/components/ui/label'
import { Textarea } from '@/src/components/ui/textarea'
import { Alert } from '@/src/components/ui/alert'

// seguir: o envio veio do botão rotuloSeguir ("Registrar e próxima"); o comando gravado é o mesmo.
export type ConfirmacaoContato = Extract<EstadoContato, { ok: true }> & { chave: string; rascunho: RascunhoContato; seguir: boolean }
type Props = {
  empresaId: string; posse?: boolean; comDevolver?: boolean; tipoInicial?: TipoContato; voltarPara?: string
  versao?: number; fase?: 'inicial' | 'negociacao' | 'cliente'
  onCancel?: () => void; rotuloSalvar?: string; rotuloSeguir?: string
  somenteConfirmacao?: boolean
  rascunho?: RascunhoContato; onDraftChange?: (valor: RascunhoContato) => void
  onSaved?: (empresaId: string, confirmacao: ConfirmacaoContato) => void; bloqueado?: boolean; somenteLeitura?: boolean
  // A RPC respondeu com recusa (não vale para falha de transporte, cujo resultado é desconhecido).
  onFailed?: (empresaId: string, motivo: string | undefined) => void
  onPendingChange?: (valor: boolean) => void; visual?: 'fila' | 'ligacao'
  destinoAcoes?: HTMLElement | null
  // Fatia 2. "Número usado" só aparece com pelo menos um telefone.
  telefones?: string[]
  // Clique em Ligar/WhatsApp no TelefonesEmpresa: cada marca nova preenche o número e o canal.
  numeroEscolhido?: { telefone: string; canal: CanalContato; marca: number } | null
  retornoCombinado?: { data: string; hora: string | null } | null
}
const CANAL: Record<CanalContato, string> = { ligacao: 'ligação', whatsapp: 'WhatsApp' }
const INICIAL: EstadoContato = { erro: null, ok: false }
function assinarSessao(avisar: () => void) {
  window.addEventListener('crm-contato', avisar)
  return () => window.removeEventListener('crm-contato', avisar)
}
// A chave e a entrada ficam na sessão da aba ANTES da chamada. Recarregar a página
// não transforma uma resposta perdida em outro comando nem sincroniza uma aba antiga.
export function FormularioContato(props: Props) { return <EditorContato key={props.empresaId} {...props} /> }
function EditorContato({ empresaId, tipoInicial, versao, fase, somenteConfirmacao = false, rascunho, onDraftChange, onSaved, onFailed, bloqueado = false, somenteLeitura = false, onPendingChange, visual, onCancel, rotuloSalvar = 'Registrar', rotuloSeguir, destinoAcoes, telefones = [], numeroEscolhido, retornoCombinado }: Props) {
  const camposId = useId()
  const router = useRouter()
  const chaveStorage = 'crm:contato:v1:' + empresaId
  const [interno, setInterno] = useState<RascunhoContato>(() => ({ ...rascunhoInicial(false), tipo: tipoInicial ?? '' }))
  const [preparado, setPreparado] = useState<{ versao: number; fase: NonNullable<Props['fase']> } | null>(() => versao && fase ? { versao, fase } : null)
  const [retornoLido, setRetornoLido] = useState<Props['retornoCombinado']>(undefined)
  const snapshot = useSyncExternalStore(assinarSessao, () => lerSessaoContato(empresaId), () => null)
  const [confirmado, setConfirmado] = useState<string | null>(null)
  const sessao = decodificarSessaoContato(snapshot)
  const sessaoConfirmada = Boolean(sessao.envio && sessao.envio.chave === confirmado)
  const envio = sessaoConfirmada ? null : sessao.envio ?? null
  const [confirmacaoAnterior, setConfirmacaoAnterior] = useState(somenteConfirmacao)
  // A versão só é recapturada ao abrir edição após Iniciar/Retomar.
  // Revalidações de um editor já aberto e comandos desconhecidos mantêm o snapshot.
  if (confirmacaoAnterior !== somenteConfirmacao) {
    setConfirmacaoAnterior(somenteConfirmacao)
    if (confirmacaoAnterior && !somenteConfirmacao && !envio && versao && fase) setPreparado({ versao, fase })
  }
  const carregado = snapshot !== null && !sessao.erro
  const [erroPreparacao, setErroPreparacao] = useState('')
  // O rascunho do dono pode ter sido montado antes da fatia 2: completa com ''.
  const lido = completarRascunho((sessaoConfirmada ? undefined : sessao.valor) ?? rascunho ?? interno)
  const atual = visual === 'ligacao' ? rascunhoDaLigacao(lido) : lido
  const notificado = useRef<string | null>(null)
  useEffect(() => {
    if (notificado.current === snapshot) return
    notificado.current = snapshot
    const restaurado = decodificarSessaoContato(snapshot).valor
    if (restaurado) onDraftChange?.(restaurado)
  }, [snapshot, onDraftChange])
  useEffect(() => {
    let ativo = true
    if (!versao || !fase) prepararContatoAcao(empresaId).then(r => {
      if (!ativo) return
      if (r.ok && r.empresa.versao && !['sem_interesse','indisponivel'].includes(r.empresa.situacao)) { setPreparado({ versao: r.empresa.versao, fase: r.fase }); setRetornoLido(r.empresa.retornoCombinado ?? null) }
      else setErroPreparacao('Esta empresa não está disponível para registro.')
    }, () => { if (ativo) setErroPreparacao('Não foi possível preparar o atendimento. Recarregue para tentar novamente.') })
    return () => { ativo = false }
    // A leitura é da abertura do editor; revalidação não atualiza a versão de uma aba antiga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])
  function salvar(valor: RascunhoContato, comando: EnvioContato | null) {
    sessionStorage.setItem(chaveStorage, JSON.stringify({ valor, envio: comando }))
    window.dispatchEvent(new Event('crm-contato'))
  }
  function limpar() {
    sessionStorage.removeItem(chaveStorage)
    window.dispatchEvent(new Event('crm-contato'))
  }
  function alterar(mudanca: Partial<RascunhoContato>) {
    const proximo = { ...atual, ...mudanca }
    salvar(proximo, envio); setInterno(proximo); onDraftChange?.(proximo)
  }
  const [estado, agir, pendente] = useActionState(async (_anterior: EstadoContato, dados: FormData): Promise<EstadoContato> => {
    const seguir = dados.get('seguir') === '1'
    if (bloqueado || !carregado || !envio && (somenteConfirmacao || !preparado)) return { ok: false, erro: 'Aguarde a preparação do atendimento.' }
    if (!envio && atual.tipo === '') return { ok: false, erro: null }
    try { onPendingChange?.(true) } catch { /* A guarda local não altera o resultado da gravação. */ }
    let comando: EnvioContato
    let r: EstadoContato
    try {
      comando = envio ?? prepararEnvio(null, preparado!.versao, atual)
      salvar(atual, comando)
      const form = new FormData()
      form.set('id', empresaId); form.set('chave', comando.chave); form.set('versao', String(comando.versao))
      for (const [campo, valor] of Object.entries(comando.valor)) form.set(campo, valor)
      r = await registrarContatoAcao(INICIAL, form)
    } catch (erro) {
      try { onPendingChange?.(false) } catch { /* Guarda local. */ }
      return { ok: false, erro: erro instanceof Error && erro.message.includes('envio anterior') ? erro.message : 'Não foi possível confirmar o envio. Suas anotações foram preservadas. Tente novamente com os mesmos dados.' }
    }
    // A partir daqui a RPC já respondeu: falhas locais não tornam o resultado desconhecido.
    try {
      if (r.ok) {
        setConfirmado(comando.chave)
        let correspondente = true
        let limpo = false
        try { limpo = limparContatoConfirmado(empresaId, comando.chave); correspondente = limpo } catch {
          r = { ...r, aviso: 'Atendimento registrado. Atualize a página para conferir as anotações desta aba.' }
        }
        if (correspondente) {
          setInterno(rascunhoInicial(false)); setPreparado(null)
          try { if (!onSaved) onDraftChange?.(rascunhoInicial(false)) } catch { r = { ...r, aviso: 'Atendimento registrado. Atualize a página para conferir os dados.' } }
          try { onSaved?.(empresaId, { ...r, chave: comando.chave, rascunho: atual, seguir }) } catch { r = { ...r, aviso: 'Atendimento registrado. Não foi possível abrir o destino. Atualize a página ou abra o Funil.' } }
          try { router.refresh() } catch { r = { ...r, aviso: 'Atendimento registrado. Atualize a página para conferir os dados.' } }
          if (limpo) {
            try {
              const novo = await prepararContatoAcao(empresaId)
              if (novo.ok && novo.empresa.versao && !['sem_interesse','indisponivel'].includes(novo.empresa.situacao)) setPreparado({ versao: novo.empresa.versao, fase: novo.fase })
            } catch { r = { ...r, aviso: 'Atendimento registrado. Recarregue para preparar outro atendimento.' } }
          }
        }
      } else {
        if (r.motivo && !['sem_permissao','nao_encontrada'].includes(r.motivo)) {
          try { salvar(atual, { ...comando, resolvido: true }) } catch { /* Preservar o comando original é seguro para replay. */ }
        }
        try { onFailed?.(empresaId, r.motivo) } catch { /* Quem ouve não altera o resultado da gravação. */ }
      }
      return r
    } finally { try { onPendingChange?.(false) } catch { /* Guarda local. */ } }
  }, INICIAL)
  const congelado = pendente || somenteLeitura || Boolean(envio && !envio.resolvido)
  const marcaAplicada = useRef<number | null>(null)
  useEffect(() => {
    // Com o formulário escondido (só confirmação), o clique não vira rascunho que ninguém vê.
    if (!numeroEscolhido || congelado || somenteConfirmacao && !envio || marcaAplicada.current === numeroEscolhido.marca) return
    marcaAplicada.current = numeroEscolhido.marca
    alterar({ telefone: numeroEscolhido.telefone, canal: atual.tipo === 'mensagem_enviada' ? 'whatsapp' : numeroEscolhido.canal })
    // Só a marca nova dispara: alterar e atual mudam a cada tecla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numeroEscolhido?.marca, congelado, somenteConfirmacao, envio])
  // Saindo de "Mandei mensagem", o canal volta ao do último clique no mesmo número, ou a nenhum.
  const canalDoClique = (): RascunhoContato['canal'] => numeroEscolhido && numeroEscolhido.telefone === atual.telefone ? numeroEscolhido.canal : ''
  const numerosOferecidos = telefones.map(linkTelefone).filter(n => n !== null)
    .filter((n, i, todos) => todos.findIndex(o => o.digitos === n.digitos) === i)
  const faseAtual = preparado?.fase ?? fase
  const retorno = retornoCombinado !== undefined ? retornoCombinado : retornoLido
  const semData = (atual.tipo === 'nao_atendeu' || atual.tipo === 'mensagem_enviada') && !atual.proximoPassoData && faseAtual !== undefined && faseAtual !== 'cliente'
  const avisoRetorno = !semData ? null : retorno
    ? `Seu retorno de ${dataHoraCurta(retorno.data, retorno.hora)} continua marcado.`
    : `Sem data, volta no seu Meu dia em ${dataCurta(dataTentarDeNovo(dataCivilSaoPaulo(new Date()), atual.tipo as 'nao_atendeu' | 'mensagem_enviada'))} para tentar de novo.`
  const oferecidos = TIPOS_CONTATO.filter(t => t !== 'acompanhamento' || preparado?.fase !== 'inicial' && preparado !== null)
  const mensagemConfirmacao = estado.ok ? estado.repetida ? 'Envio anterior confirmado. Dados atualizados.' : 'Atendimento registrado.' : null
  const avisoConfirmacao = estado.ok ? estado.aviso || (estado.leituraDestino?.ok === false ? 'Atendimento registrado. Não foi possível abrir o destino. Atualize a página ou abra o Funil.' : null) : null
  if (somenteConfirmacao && !envio) return mensagemConfirmacao ? <div><p role="status">{mensagemConfirmacao}</p>{avisoConfirmacao && <p role="status">{avisoConfirmacao}</p>}</div> : null
  const numeroUsado = numerosOferecidos.length > 0 && <label className="grid gap-1">Número usado
    <span className="flex flex-wrap items-center gap-2">
      <NativeSelect name="telefone" value={atual.telefone} disabled={congelado}
        onChange={e => alterar({ telefone: e.target.value, canal: atual.tipo === 'mensagem_enviada' ? 'whatsapp' : '' })}>
        <option value="">Não informar</option>
        {numerosOferecidos.map(n => <option key={n.digitos} value={n.digitos}>{n.texto}</option>)}
      </NativeSelect>
      {atual.canal && <span className="text-sm text-muted-foreground">· {CANAL[atual.canal]}</span>}
    </span>
  </label>
  const formularioId = camposId + '-formulario'
  // Uma regra para todo botão que registra: sem resultado escolhido, nada é enviado.
  const semResultado = !envio && atual.tipo === ''
  // No modo ligação a trava também espera o que o banco exigiria, como o retorno com texto e data.
  const incompleto = visual === 'ligacao' && !envio && !validarContatoDireto(atual, 'inicial').ok
  const dicaId = camposId + '-dica'
  // Sem resultado vale a dica de sempre; com resultado e o retorno pela metade, diz o que falta.
  const dica = semResultado ? 'Escolha o que aconteceu' : incompleto ? 'Preencha quando e o que fazer no retorno.' : null
  const acoesComplementares = <>
    {!envio && !onCancel && <Button type="button" variant="ghost" disabled={pendente || destinoAcoes !== undefined && bloqueado} onClick={() => { limpar(); setInterno(rascunhoInicial(false)); onDraftChange?.(rascunhoInicial(false)) }}>Descartar anotações</Button>}
    {envio?.resolvido && <Button type="button" variant="outline" disabled={destinoAcoes !== undefined && (pendente || bloqueado)} onClick={async () => {
      const r = await prepararContatoAcao(empresaId)
      if (!r.ok || !r.empresa.versao || ['sem_interesse','indisponivel'].includes(r.empresa.situacao)) { setErroPreparacao('Esta empresa não está disponível para registro.'); return }
      salvar(atual, null); setPreparado({ versao: r.empresa.versao, fase: r.fase }); router.refresh()
    }}>Atualizar atendimento para novo envio</Button>}
  </>
  // Registrar e "Registrar e próxima" enviam o mesmo comando: a mesma trava vale para os dois.
  const registroBloqueado = pendente || bloqueado || !envio && !preparado || !carregado || Boolean(envio?.resolvido) || semResultado || incompleto
  const acoes = <>
    {onCancel && <Button type="button" variant="outline" disabled={pendente || bloqueado} onClick={onCancel}>Cancelar</Button>}
    <Button type="submit" form={formularioId} className={onCancel ? 'min-w-0 px-2' : 'self-start'} disabled={registroBloqueado} aria-describedby={dica ? dicaId : undefined}>{pendente ? 'Registrando…' : envio && !envio.resolvido ? 'Confirmar envio anterior' : rotuloSalvar}</Button>
    {rotuloSeguir && <Button type="submit" form={formularioId} name="seguir" value="1" variant="outline" className={onCancel ? 'col-span-2 min-w-0 px-2' : 'self-start'} disabled={registroBloqueado} aria-describedby={dica ? dicaId : undefined}>{rotuloSeguir}</Button>}
    {dica && <p id={dicaId} className="col-span-2 self-center text-sm text-muted-foreground">{dica}</p>}
  </>
  return <form id={formularioId} data-visual={visual} action={agir} onSubmit={e => { if (pendente || bloqueado || semResultado || incompleto) e.preventDefault() }} className="flex flex-col gap-4">
    <input type="hidden" name="id" value={empresaId} />
    {(estado.erro || erroPreparacao || sessao.erro) && <Alert variant="danger">{estado.erro || erroPreparacao || 'Não foi possível recuperar as anotações desta aba.'}</Alert>}
    {mensagemConfirmacao && <p role="status">{mensagemConfirmacao}</p>}
    {avisoConfirmacao && <p role="status">{avisoConfirmacao}</p>}
    {visual === 'ligacao' ? <>
    <CamposLigacao atual={atual} alterar={alterar} congelado={congelado} idBase={camposId} />
    {numeroUsado}
    {avisoRetorno && <p role="note" className="text-sm text-muted-foreground">{avisoRetorno}</p>}
    </> : <>
    <fieldset className="grid gap-2"><legend className="text-sm font-medium">O que aconteceu na ligação</legend>{oferecidos.map(t => <label key={t} className="flex min-h-11 items-center gap-3 rounded-md border border-border px-3 py-2 text-sm"><Choice type="radio" name="tipo" value={t} disabled={congelado} checked={atual.tipo === t} onChange={() => alterar(t === 'mensagem_enviada' ? { tipo: t, canal: 'whatsapp' } : atual.tipo === 'mensagem_enviada' ? { tipo: t, canal: canalDoClique() } : { tipo: t })} />{ROTULO[t]}</label>)}</fieldset>
    {numeroUsado}
    <Label htmlFor={camposId + '-nota'}>Nota</Label><Textarea id={camposId + '-nota'} name="nota" rows={3} maxLength={2000} readOnly={congelado} value={atual.nota} onChange={e => alterar({ nota: e.target.value })} />
    <label>Próximo passo<Input name="proximoPasso" value={atual.proximoPasso} maxLength={2000} readOnly={congelado} onChange={e => alterar({ proximoPasso: e.target.value })} /></label>
    <div className="grid grid-cols-[1fr_auto] gap-2">
      <label>Data do próximo passo<Input type="date" name="proximoPassoData" value={atual.proximoPassoData} readOnly={congelado} onChange={e => alterar(e.target.value ? { proximoPassoData: e.target.value } : { proximoPassoData: '', proximoPassoHora: '' })} /></label>
      <label>Hora do próximo passo<Input type="time" name="proximoPassoHora" value={atual.proximoPassoHora} readOnly={congelado} disabled={!atual.proximoPassoData} onChange={e => alterar({ proximoPassoHora: e.target.value })} /></label>
    </div>
    {avisoRetorno && <p role="note" className="text-sm text-muted-foreground">{avisoRetorno}</p>}
    {atual.tipo === 'sem_interesse' && <p>Sem interesse encerra a negociação e cancela os próximos passos.</p>}
    {(atual.tipo === 'interessado' || atual.tipo === 'retornar_depois') && <p>A empresa segue no seu Funil.</p>}
    </>}
    {destinoAcoes === undefined
      ? <footer className={onCancel ? 'sticky bottom-0 grid grid-cols-2 gap-2 border-t border-border bg-background py-4' : 'contents'}>{acoes}</footer>
      : destinoAcoes && createPortal(<div className="grid gap-2"><div className={onCancel ? 'grid grid-cols-2 gap-2' : 'flex gap-2'}>{acoes}</div>{acoesComplementares}</div>, destinoAcoes)}
    {destinoAcoes === undefined && acoesComplementares}
  </form>
}
