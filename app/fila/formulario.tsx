'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { CanalContato } from '@/src/lib/atendimento'
import { desmarcarTelefoneAcao, marcarTelefoneAcao } from '@/src/features/telefones/acao'
import { urlPessoal } from '@/src/lib/prospeccao-pessoal'
import type { ConfirmacaoContato } from '@/src/features/contato/formulario'
import type { RascunhoContato } from '@/src/features/contato/rascunho'
import type { ResumoEmpresa } from '@/src/lib/empresa-visual'
import type { FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import type { Contato, MarcacaoTelefone } from '@/src/features/contato/historico'
import { FormularioContato } from '@/src/features/contato/formulario'
import { LinhaDoTempo } from '@/src/features/contato/linha-do-tempo'
import { TelefonesEmpresa } from '@/src/components/crm/telefones-empresa'
import { Cartao } from './cartao'
import { useRascunhos } from './rascunhos'
import { avisoDoDestino, type AvisoDestino } from './localizar/proxima'

export type PropsFormulario = {
  empresa: ResumoEmpresa
  fase: 'inicial' | 'negociacao' | 'cliente'
  contatos: Contato[]
  marcacoes?: MarcacaoTelefone[]
  filtros: FiltrosPessoais
  lateral?: {
    destinoAcoes: HTMLElement | null
    aoEditar: (valor: RascunhoContato) => void
    aoSalvar: (navegar?: () => void) => void
    aoMudarEnvio: (pendente: boolean) => void
    aoCancelar: () => void
    // Painel aberto pelas listas: os dados ficam no cliente e o refresh do roteador não os relê.
    aoAtualizar?: () => void
    // Só o painel da Localizar empresas: "Registrar e próxima" fica na lista em vez de ir ao destino.
    aoSalvarEProxima?: (aviso: AvisoDestino | null) => void
  }
}

function dataCompleta(valor: Date): string {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Sao_Paulo' }).format(valor)
}
function cortarNota(nota: string): string {
  return nota.length <= 140 ? nota : `${nota.slice(0, 139).trimEnd()}…`
}

// Só a data não diz nada ao vendedor: sem nota nem próximo passo, o bloco não aparece.
export function UltimaNota({ contato }: { contato: Contato }) {
  const nota = contato.nota?.trim() ? contato.nota : null
  const proximoPasso = contato.proximoPasso?.trim() ? contato.proximoPasso : null
  if (!nota && !proximoPasso) return null
  return <section aria-label="Última nota" className="grid gap-1 text-sm">
    <p className="m-0 text-xs text-muted-foreground"><time dateTime={contato.criadoEm.toISOString()}>{dataCompleta(contato.criadoEm)}</time></p>
    {nota && <p className="m-0">{cortarNota(nota)}</p>}
    {proximoPasso && <p className="m-0 text-muted-foreground">Próximo passo: {proximoPasso}</p>}
  </section>
}

export function Formulario({ empresa, fase, contatos, marcacoes = [], filtros, lateral }: PropsFormulario) {
  const rascunhos = useRascunhos()
  const router = useRouter()
  const [numeroEscolhido, setNumeroEscolhido] = useState<{ telefone: string; canal: CanalContato; marca: number } | null>(null)
  const empresaId = empresa.id
  const marcavel = empresaId && empresa.situacao !== 'indisponivel' && empresa.situacao !== 'arquivada'
  const reler = () => lateral?.aoAtualizar ? lateral.aoAtualizar() : router.refresh()
  const marcacao = marcavel ? {
    marcar: async (telefone: string, motivo: Parameters<typeof marcarTelefoneAcao>[2]) => { const r = await marcarTelefoneAcao(empresaId, telefone, motivo); if (r.ok) reler(); return r.ok },
    desmarcar: async (telefone: string) => { const r = await desmarcarTelefoneAcao(empresaId, telefone); if (r.ok) reler(); return r.ok },
  } : undefined
  function concluir(empresaId: string, confirmacao: ConfirmacaoContato) {
    if (!confirmacao.ok) return
    rascunhos.limpar(empresaId, confirmacao.rascunho)
    const destino = confirmacao.leituraDestino?.ok ? confirmacao.leituraDestino.destino : null
    if (confirmacao.seguir && lateral?.aoSalvarEProxima) {
      lateral.aoSalvarEProxima(destino?.tipo === 'funil' || destino?.tipo === 'sem_interesse' ? avisoDoDestino(empresa.nome, destino, filtros) : null)
      return
    }
    const navegar = destino?.tipo === 'funil' ? () => router.replace('/funil?negociacao=' + encodeURIComponent(destino.negociacaoId))
      : destino?.tipo === 'sem_interesse' ? () => router.replace(urlPessoal({ ...filtros, disponibilidade: 'sem_interesse' }, 1)) : undefined
    if (lateral) lateral.aoSalvar(navegar)
    else navegar?.()
  }
  return <div className="grid gap-6">{!lateral && <Cartao empresa={empresa} filtros={filtros} />}
    {lateral && empresa.situacao !== 'indisponivel' && empresa.situacao !== 'arquivada' && <TelefonesEmpresa telefones={empresa.telefones ?? []} contatoNome={empresa.contatoNome} whatsappConfirmado={empresa.whatsappConfirmado} variante="completa"
      riscados={empresa.telefonesRiscados} tentativasPorNumero={empresa.telefonesTentativas} marcacao={marcacao}
      aoUsar={(telefone, canal) => setNumeroEscolhido({ telefone, canal, marca: Date.now() })} />}
    {contatos[0] && <UltimaNota contato={contatos[0]} />}
    {empresa.id && empresa.versao && empresa.situacao !== 'arquivada' && <section aria-label="Registrar atendimento">{!['a_contatar','sem_interesse','indisponivel'].includes(empresa.situacao) && <h2>Registrar atendimento</h2>}<FormularioContato key={empresa.id} empresaId={empresa.id} versao={empresa.versao} fase={fase} visual="fila" somenteConfirmacao={['a_contatar','sem_interesse','indisponivel'].includes(empresa.situacao)}
      rascunho={rascunhos.entradas[empresa.id]?.valor}
      onDraftChange={valor => {
        rascunhos.atualizar(empresa.id!, empresa.nome, valor)
        lateral?.aoEditar(valor)
      }}
      onSaved={concluir} onPendingChange={lateral?.aoMudarEnvio} onCancel={lateral?.aoCancelar}
      rotuloSeguir={lateral?.aoSalvarEProxima ? 'Registrar e próxima' : undefined}
      destinoAcoes={lateral?.destinoAcoes}
      telefones={lateral ? empresa.telefones ?? [] : []} numeroEscolhido={numeroEscolhido} retornoCombinado={empresa.retornoCombinado ?? null} /></section>}
    <LinhaDoTempo contatos={contatos} marcacoes={marcacoes} />
  </div>
}
