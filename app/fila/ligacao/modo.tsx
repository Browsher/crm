'use client'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Alert } from '@/src/components/ui/alert'
import { BotaoLink } from '@/src/components/ui/botao-link'
import { Button } from '@/src/components/ui/button'
import { FormularioContato, type ConfirmacaoContato } from '@/src/features/contato/formulario'
import type { Contato } from '@/src/features/contato/historico'
import { comAtual, escolherProxima, gravarRodada, lerRodada, marcarSemTelefone, novaRodada, progresso, pular, registrar, urlLigacao, type Rodada } from '@/src/lib/modo-ligacao'
import { urlPessoal, type FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import { avisoDoDestino, type AvisoDestino } from '../localizar/proxima'
import { lerHistoricoLigacaoAcao, lerPaginaLigacaoAcao } from './acoes'
import { CabecalhoLigacao, EmpresaFoco } from './empresa-foco'
import styles from './ligacao.module.css'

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
  const [historico, setHistorico] = useState<{ empresaId: string; contatos: Contato[] } | null>(null)
  const [focarTitulo, setFocarTitulo] = useState(false)
  // Cada procura ganha um número; resposta de uma procura antiga (StrictMode, clique novo) é descartada.
  const geracao = useRef(0)
  const atual = situacao.tipo === 'pronto' ? rodada?.atual ?? null : null

  function guardar(r: Rodada) {
    gravarRodada(r)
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

  const atualId = atual?.id ?? null
  useEffect(() => {
    if (!atualId) return
    let ativo = true
    lerHistoricoLigacaoAcao(atualId).then(
      r => { if (ativo) setHistorico({ empresaId: atualId, contatos: r.ok ? r.contatos : [] }) },
      () => { if (ativo) setHistorico({ empresaId: atualId, contatos: [] }) },
    )
    return () => { ativo = false }
  }, [atualId])

  function aoRegistrar(empresaId: string, confirmacao: ConfirmacaoContato) {
    if (!rodada?.atual || rodada.atual.id !== empresaId) return
    const destino = confirmacao.leituraDestino?.ok ? confirmacao.leituraDestino.destino : null
    setAviso(destino?.tipo === 'funil' || destino?.tipo === 'sem_interesse' ? avisoDoDestino(rodada.atual.nome, destino, daLocalizar) : null)
    seguir(registrar(rodada, empresaId))
  }

  function aoPular() {
    if (!rodada?.atual) return
    setAviso(null)
    seguir(pular(rodada, rodada.atual.id))
  }

  const { feitas, total } = rodada ? progresso(rodada) : { feitas: 0, total: 0 }
  const cabecalho = <CabecalhoLigacao rotuloFiltros={rotuloFiltros} feitas={feitas} total={total} hrefSair={urlPessoal(daLocalizar)} />

  // Cabeçalho e região do aviso ficam montados entre uma empresa e outra: o cabeçalho não
  // pisca, e o aviso troca de texto num role="status" que já existia, que é o que o leitor anuncia.
  return <main className={styles.pagina}>
    {cabecalho}
    <p role="status" className={aviso ? styles.aviso : styles.avisoVazio}>
      {aviso && <>{aviso.texto}<BotaoLink href={aviso.href} variant="outline" size="sm">Abrir</BotaoLink></>}
    </p>
    {atual && <EmpresaFoco key={atual.id} empresa={atual} focarTitulo={focarTitulo}
      historico={historico?.empresaId === atual.id ? historico.contatos : null}
      formulario={<FormularioContato key={atual.id} empresaId={atual.id} versao={atual.versao} fase="inicial" visual="ligacao" rotuloSalvar="Registrar e próxima" onSaved={aoRegistrar} />}
      aoPular={aoPular} />}
    {situacao.tipo === 'carregando' && <p className={styles.estado}>Carregando empresas…</p>}
    {situacao.tipo === 'erro' && <div className={styles.estado}>
      <Alert variant="danger">{situacao.erro}</Alert>
      <Button type="button" variant="outline" onClick={() => {
        if (rodada) { seguir(rodada); return }
        setSituacao({ tipo: 'carregando' }); void comecar()
      }}>Tentar novamente</Button>
    </div>}
    {situacao.tipo === 'pronto' && !atual && <div className={styles.estado}>
      <h2>Você ligou para todas as empresas desta rodada</h2>
      <BotaoLink href={urlPessoal(daLocalizar)} variant="outline">Voltar para Localizar</BotaoLink>
    </div>}
  </main>
}
