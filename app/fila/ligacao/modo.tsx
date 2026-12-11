'use client'
import { useEffect, useEffectEvent, useId, useRef, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import { Alert } from '@/src/components/ui/alert'
import { BotaoLink } from '@/src/components/ui/botao-link'
import { Button } from '@/src/components/ui/button'
import { Dialog, DialogContent } from '@/src/components/ui/dialog'
import { ConfirmacaoPainelCrm } from '@/src/components/crm/confirmacao-painel'
import { useGuardaPainelEdicao } from '@/src/components/crm/guarda-painel-edicao'
import { useTemaCrm } from '@/src/components/crm/tema'
import { FormularioContato, type ConfirmacaoContato } from '@/src/features/contato/formulario'
import type { Contato, MarcacaoTelefone } from '@/src/features/contato/historico'
import { desmarcarTelefoneAcao, marcarTelefoneAcao } from '@/src/features/telefones/acao'
import type { CanalContato } from '@/src/lib/atendimento'
import { contatoPendente, decodificarSessaoContato, descartarRascunhoContato, lerSessaoContato, rascunhoAlterado } from '@/src/features/contato/rascunho'
import { comAtual, escolherProxima, gravarRodada, lerRodada, marcarSemTelefone, novaRodada, progresso, pular, recomecarComPuladas, registrar, urlLigacao, type EmpresaLigacao, type Rodada } from '@/src/lib/modo-ligacao'
import { urlPessoal, type FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import { avisoDoDestino, type AvisoDestino } from '../localizar/proxima'
import { lerHistoricoLigacaoAcao, lerPaginaLigacaoAcao, type TelefonesLigacao } from './acoes'
import { CabecalhoLigacao, EmpresaFoco } from './empresa-foco'
import { FimDaRodada } from './fim'
import styles from './ligacao.module.css'

// O formulário grava o rascunho e o comando na sessão da aba e avisa pelo evento crm-contato.
function assinarContato(avisar: () => void) {
  window.addEventListener('crm-contato', avisar)
  return () => window.removeEventListener('crm-contato', avisar)
}
function anotado(empresaId: string) {
  const valor = decodificarSessaoContato(lerSessaoContato(empresaId)).valor
  return valor ? rascunhoAlterado(valor) : false
}
// Sem sessionStorage nada foi guardado, então nada está pendente: a rodada segue em memória.
// contatoPendente responde "pendente" nesse caso, o que é seguro para os outros editores.
const semSessao = (empresaId: string) => lerSessaoContato(empresaId) === '!erro'
const pendenteNaSessao = (empresaId: string) => !semSessao(empresaId) && contatoPendente(empresaId)
// A empresa deixou de ser do vendedor: confirmar o mesmo envio não vai mudar a resposta.
const RECUSAS_DEFINITIVAS = ['nao_encontrada', 'sem_permissao']

// O mesmo LIMIT da prospeccao_pessoal (db/migracoes/0064_telefones_resumos.sql).
const POR_PAGINA = 20

type Pagina = Awaited<ReturnType<typeof lerPaginaLigacaoAcao>>
const FALHA_LEITURA = 'Não foi possível carregar as empresas. Tente novamente.'

// A action também pode ser recusada no transporte (sem rede, 500, action que sumiu depois
// de um deploy). Vira o mesmo erro com "Tentar novamente", em vez de carregar para sempre.
async function lerPagina(filtros: FiltrosPessoais, pagina: number): Promise<Pagina> {
  try { return await lerPaginaLigacaoAcao(filtros, pagina) } catch { return { ok: false, erro: FALHA_LEITURA } }
}
type Situacao = { tipo: 'carregando' } | { tipo: 'pronto' } | { tipo: 'erro'; erro: string }

export function ModoLigacao({ filtros, pularSemTelefone, rotuloFiltros }: { filtros: FiltrosPessoais; pularSemTelefone: boolean; rotuloFiltros: string }) {
  const consulta = urlLigacao(filtros, pularSemTelefone)
  // Para a Localizar e o aviso de Sem interesse, sem o "disponível" que o modo impõe.
  const daLocalizar = { ...filtros, disponibilidade: undefined }
  const [rodada, setRodada] = useState<Rodada | null>(null)
  const [situacao, setSituacao] = useState<Situacao>({ tipo: 'carregando' })
  const [aviso, setAviso] = useState<AvisoDestino | null>(null)
  const [historico, setHistorico] = useState<{ empresaId: string; contatos: Contato[]; marcacoes: MarcacaoTelefone[]; telefones: TelefonesLigacao | null } | null>(null)
  // Marcar ou desfazer um número pede a mesma leitura de novo, sem esconder a que já está na tela.
  const [releitura, setReleitura] = useState(0)
  // O último Ligar ou WhatsApp tocado, como o aoUsar da Localizar: cada toque é uma marca nova.
  const [numeroEscolhido, setNumeroEscolhido] = useState<{ empresaId: string; telefone: string; canal: CanalContato; marca: number } | null>(null)
  const marcas = useRef(0)
  const [focarTitulo, setFocarTitulo] = useState(false)
  // Cada procura ganha um número; resposta de uma procura antiga (StrictMode, clique novo) é descartada.
  const geracao = useRef(0)
  // A resposta de um registro chama aoRegistrar com a closure de quando foi enviado;
  // a comparação tem de ser com a rodada de agora, não com a daquele render.
  const rodadaAgora = useRef<Rodada | null>(null)
  const atual = situacao.tipo === 'pronto' ? rodada?.atual ?? null : null
  const atualId = atual?.id ?? null
  // Comando na sessão sem resposta: em voo ou com a resposta perdida.
  const envioPendente = useSyncExternalStore(assinarContato, () => atualId !== null && pendenteNaSessao(atualId), () => false)
  // Empresa do envio em voo, pelo onPendingChange do formulário; a ref responde na hora
  // para a guarda. É por empresa: depois de gravar A, o formulário ainda relê A com a
  // rodada já em B, e essa leitura não pode travar B.
  const [emVoo, setEmVoo] = useState<string | null>(null)
  const emVooAgora = useRef<string | null>(null)
  const emVooNaAtual = atualId !== null && emVoo === atualId
  // Empresa cuja última resposta nesta tela foi uma recusa definitiva.
  const [recusada, setRecusada] = useState<string | null>(null)
  const travado = emVooNaAtual || envioPendente && recusada !== atualId
  const idMotivoBloqueio = useId()

  function guardar(r: Rodada) {
    gravarRodada(r)
    rodadaAgora.current = r
    setRodada(r)
  }

  // A empresa da vez guardada vale sem ler nada. Senão, a primeira da lista que a rodada
  // ainda não fez; registrar tira a empresa do filtro, então a busca recomeça da página 1.
  async function procurar(inicial: Rodada, minha: number, primeira?: Pagina) {
    let r = inicial
    if (r.atual) { guardar(r); setSituacao({ tipo: 'pronto' }); return }
    for (let pagina = 1; ; pagina++) {
      const lida = pagina === 1 && primeira ? primeira : await lerPagina(filtros, pagina)
      if (geracao.current !== minha) return
      if (!lida.ok) { guardar(r); setSituacao({ tipo: 'erro', erro: lida.erro }); return }
      const escolha = escolherProxima(lida.empresas, r, pularSemTelefone)
      if (escolha.semTelefone.length) r = marcarSemTelefone(r, escolha.semTelefone)
      if (escolha.empresa) { guardar(comAtual(r, escolha.empresa)); setSituacao({ tipo: 'pronto' }); return }
      if (lida.empresas.length === 0 || pagina * POR_PAGINA >= lida.total) { guardar(comAtual(r, null)); setSituacao({ tipo: 'pronto' }); return }
    }
  }

  // A rodada mora na sessão da aba, que o servidor não lê: abrir depois de montar evita
  // um HTML diferente do servidor. A página troca a chave quando a consulta muda.
  async function comecar() {
    const minha = ++geracao.current
    const guardada = lerRodada(consulta)
    if (guardada) return procurar(guardada, minha)
    const primeira = await lerPagina(filtros, 1)
    if (geracao.current !== minha) return
    if (!primeira.ok) { setSituacao({ tipo: 'erro', erro: primeira.erro }); return }
    return procurar(novaRodada(consulta, primeira.total), minha, primeira)
  }

  function seguir(r: Rodada) {
    const minha = ++geracao.current
    guardar(r)
    setFocarTitulo(true)
    setSituacao({ tipo: 'carregando' })
    void procurar(r, minha)
  }

  const abrir = useEffectEvent(() => { void comecar() })
  useEffect(() => { abrir() }, [consulta])

  useEffect(() => {
    if (!atualId) return
    let ativo = true
    lerHistoricoLigacaoAcao(atualId).then(
      r => { if (ativo) setHistorico({ empresaId: atualId, contatos: r.ok ? r.contatos : [], marcacoes: r.ok ? r.marcacoes ?? [] : [], telefones: r.ok ? r.telefones ?? null : null }) },
      () => { if (ativo) setHistorico({ empresaId: atualId, contatos: [], marcacoes: [], telefones: null }) },
    )
    return () => { ativo = false }
  }, [atualId, releitura])

  function usarNumero(empresaId: string, telefone: string, canal: CanalContato) {
    setNumeroEscolhido({ empresaId, telefone, canal, marca: ++marcas.current })
  }
  const marcacao = (empresaId: string) => ({
    marcar: async (telefone: string, motivo: Parameters<typeof marcarTelefoneAcao>[2]) => {
      const r = await marcarTelefoneAcao(empresaId, telefone, motivo)
      if (r.ok) setReleitura(n => n + 1)
      return r.ok
    },
    desmarcar: async (telefone: string) => {
      const r = await desmarcarTelefoneAcao(empresaId, telefone)
      if (r.ok) setReleitura(n => n + 1)
      return r.ok
    },
  })

  function aoRegistrar(empresaId: string, confirmacao: ConfirmacaoContato) {
    const r = rodadaAgora.current
    if (!r?.atual || r.atual.id !== empresaId) return
    const destino = confirmacao.leituraDestino?.ok ? confirmacao.leituraDestino.destino : null
    setAviso(destino?.tipo === 'funil' || destino?.tipo === 'sem_interesse' ? avisoDoDestino(r.atual.nome, destino, daLocalizar) : null)
    seguir(registrar(r, empresaId))
  }

  function mudarEnvio(empresaId: string, valor: boolean) {
    const de = (anterior: string | null) => valor ? empresaId : anterior === empresaId ? null : anterior
    emVooAgora.current = de(emVooAgora.current)
    queueMicrotask(() => setEmVoo(de))
  }
  const envioEmVooDaAtual = () => {
    const id = rodadaAgora.current?.atual?.id
    return id !== undefined && emVooAgora.current === id
  }

  function aoFalhar(empresaId: string, motivo: string | undefined) {
    setRecusada(motivo && RECUSAS_DEFINITIVAS.includes(motivo) ? empresaId : null)
  }

  // O rascunho sai junto, inclusive um comando já resolvido (versão velha depois de
  // "desatualizada"): senão voltaria na Localizar e no recomeço. Envio sem resposta fica
  // e segura o Pular, salvo recusa definitiva ou sessão indisponível (nada guardado).
  function aoPular() {
    const r = rodadaAgora.current
    if (!r?.atual || envioEmVooDaAtual()) return
    const id = r.atual.id
    if (!descartarRascunhoContato(id) && recusada !== id && !semSessao(id)) return
    setAviso(null)
    seguir(pular(r, r.atual.id))
  }

  function aoRecomecar() {
    const r = rodadaAgora.current
    if (!r) return
    setAviso(null)
    seguir(recomecarComPuladas(r))
  }

  const lido = atual && historico?.empresaId === atual.id ? historico : null
  const hrefSair = urlPessoal(daLocalizar)
  const { feitas, total } = rodada ? progresso(rodada) : { feitas: 0, total: 0 }
  const cabecalho = <CabecalhoLigacao rotuloFiltros={rotuloFiltros} feitas={feitas} total={total} hrefSair={hrefSair}
    sairBloqueado={travado} idMotivoBloqueio={idMotivoBloqueio} />

  // Cabeçalho e região do aviso ficam montados entre uma empresa e outra: o cabeçalho não
  // pisca, e o aviso troca de texto num role="status" que já existia, que é o que o leitor anuncia.
  return <main className={styles.pagina}>
    {cabecalho}
    <p role="status" className={aviso ? styles.aviso : styles.avisoVazio}>
      {aviso && <>{aviso.texto}<BotaoLink href={aviso.href} variant="outline" size="sm">Abrir</BotaoLink></>}
    </p>
    {atual && <EmpresaFoco key={atual.id} empresa={atual} focarTitulo={focarTitulo}
      historico={lido ? lido.contatos : null} marcacoes={lido?.marcacoes ?? []} telefonesAgora={lido?.telefones ?? null}
      aoUsar={(telefone, canal) => usarNumero(atual.id, telefone, canal)} marcacao={marcacao(atual.id)}
      formulario={<FormularioContato key={atual.id} empresaId={atual.id} versao={atual.versao} fase="inicial" visual="ligacao" rotuloSalvar="Registrar e próxima"
        onSaved={aoRegistrar} onFailed={aoFalhar} onPendingChange={valor => mudarEnvio(atual.id, valor)}
        telefones={lido?.telefones?.lista ?? atual.telefones ?? []} retornoCombinado={lido?.telefones?.retornoCombinado ?? null}
        numeroEscolhido={numeroEscolhido?.empresaId === atual.id ? numeroEscolhido : null} />}
      aoPular={aoPular} pularBloqueado={travado} idMotivoBloqueio={idMotivoBloqueio} />}
    {rodada && <GuardaSaida empresa={atual} emVoo={emVooNaAtual} bloqueada={envioEmVooDaAtual} />}
    {situacao.tipo === 'carregando' && <p className={styles.estado}>Carregando empresas…</p>}
    {situacao.tipo === 'erro' && <div className={styles.estado}>
      <Alert variant="danger">{situacao.erro}</Alert>
      <Button type="button" variant="outline" onClick={() => {
        if (rodada) { seguir(rodada); return }
        setSituacao({ tipo: 'carregando' }); void comecar()
      }}>Tentar novamente</Button>
    </div>}
    {situacao.tipo === 'pronto' && !atual && rodada && <FimDaRodada registradas={rodada.registradas.length} puladas={rodada.puladas.length}
      semTelefone={rodada.semTelefone.length} aoRecomecar={aoRecomecar} hrefVoltar={hrefSair} focarTitulo={focarTitulo} />}
  </main>
}

// Sair, Voltar do navegador e os links do CRM passam pela guarda de saída do painel de
// atendimento. Monta quando a rodada já existe, para nascer protegida ao recarregar com
// rascunho, e não remonta entre empresas: a entrada de histórico de uma ainda pode estar
// saindo quando a outra aparece. Como no painel, só o envio em voo trava a saída; com a
// resposta perdida, Voltar e os links do CRM perguntam e deixam sair mantendo o envio.
function GuardaSaida({ empresa, emVoo, bloqueada }: { empresa: EmpresaLigacao | null; emVoo: boolean; bloqueada: () => boolean }) {
  const router = useRouter()
  const tema = useTemaCrm()
  const neutro = useRef<HTMLButtonElement>(null)
  const [erro, setErro] = useState('')
  const id = empresa?.id ?? null
  const alterado = useSyncExternalStore(assinarContato, () => id !== null && anotado(id), () => false)
  const pendente = useSyncExternalStore(assinarContato, () => id !== null && pendenteNaSessao(id), () => false)
  const guarda = useGuardaPainelEdicao(alterado || pendente, emVoo, bloqueada, saida => {
    if (typeof saida === 'function') saida()
    else router.back()
  })

  function cancelar() {
    setErro('')
    guarda.cancelar()
  }

  function descartar() {
    if (bloqueada()) return
    if (id !== null && !descartarRascunhoContato(id)) {
      setErro('Não foi possível descartar as anotações. Você pode fechar mantendo o rascunho.')
      return
    }
    guarda.confirmar()
  }

  return <Dialog open={Boolean(guarda.pedido)} onOpenChange={aberto => { if (!aberto) cancelar() }}>
    <DialogContent theme={tema} showCloseButton={false}
      onOpenAutoFocus={evento => { evento.preventDefault(); neutro.current?.focus() }}
      onCloseAutoFocus={evento => {
        evento.preventDefault()
        if (guarda.foco.current?.isConnected) guarda.foco.current.focus({ preventScroll: true })
      }}>
      <ConfirmacaoPainelCrm titulo={pendente ? 'Fechar com envio pendente?' : 'Descartar alterações?'} alvo={<strong>{empresa?.nome}</strong>}
        descricao={pendente ? 'Você poderá confirmar o mesmo envio ao continuar este atendimento.' : 'Você pode manter ou descartar as anotações deste atendimento.'}
        acoes={<>
          <Button ref={neutro} type="button" variant="outline" onClick={cancelar}>{pendente ? 'Voltar ao atendimento' : 'Continuar editando'}</Button>
          <Button type="button" variant="outline" onClick={guarda.confirmar}>{pendente ? 'Fechar mantendo envio' : 'Fechar mantendo rascunho'}</Button>
          {!pendente && <Button type="button" onClick={descartar}>Descartar alterações</Button>}
        </>}>{erro && <Alert variant="danger" role="alert">{erro}</Alert>}</ConfirmacaoPainelCrm>
    </DialogContent>
  </Dialog>
}
