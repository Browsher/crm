import type { ReactNode } from 'react'
import type { Contato, MarcacaoTelefone } from './historico'
import { telefoneEmpresa } from '@/src/lib/empresa-visual'
import { MOTIVO_RISCO } from '@/src/lib/telefone'
import { ROTULO, ehTipo } from './tipos'
import { EstadoVazio } from '@/src/components/crm/estado-vazio'
import { HistoricoComercial } from '@/src/components/crm/historico-comercial'
import type { EventoHistoricoComercial, FiltroHistoricoComercial } from '@/src/lib/historico-comercial'

function rotulo(tipo: string): string {
  // O banco só exige não-vazio, então o texto de tipos antigos é preservado.
  return ehTipo(tipo) ? ROTULO[tipo] : tipo
}

function eventoDeMarcacao(m: MarcacaoTelefone): EventoHistoricoComercial {
  const numero = telefoneEmpresa(m.telefone)
  return {
    id: 'marcacao:' + m.id,
    natureza: 'marcacao_telefone',
    titulo: m.acao === 'marcou' && m.motivo ? `${numero} marcado como '${MOTIVO_RISCO[m.motivo].toLocaleLowerCase('pt-BR')}'` : `${numero} voltou a valer`,
    criadoEm: m.criadoEm.toISOString(),
    autor: m.autor,
    nota: null,
  }
}

export function eventosDeContatos(contatos: readonly Contato[], marcacoes: readonly MarcacaoTelefone[] = []): EventoHistoricoComercial[] {
  const eventos = contatos.map((contato): EventoHistoricoComercial => {
    const natureza = contato.venda ? 'venda' : contato.natureza ?? (contato.tipo === 'nao_liguei' ? 'atividade_sem_ligacao' : 'contato')
    const resultado = rotulo(contato.tipo)
    const comNumero = contato.telefone ? `${resultado} · ${telefoneEmpresa(contato.telefone)}` : resultado
    return {
      id: contato.id,
      natureza,
      titulo: natureza === 'venda' ? 'Venda registrada' : natureza === 'atividade_sem_ligacao' ? 'Atividade sem ligação' : comNumero,
      criadoEm: contato.criadoEm.toISOString(),
      autor: contato.autor,
      nota: contato.nota,
      ...(natureza !== 'venda' ? { resultado } : {}),
      ...(contato.proximoPasso ? { proximoPasso: { descricao: contato.proximoPasso, data: contato.proximoPassoData, hora: contato.proximoPassoHora ?? null } } : {}),
      ...(contato.venda ? { venda: contato.venda } : {}),
    }
  })
  if (marcacoes.length === 0) return eventos
  // Os dois já vêm do mais recente para o mais antigo; junta mantendo a ordem.
  return [...eventos, ...marcacoes.map(eventoDeMarcacao)].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
}

export function LinhaDoTempo({ contatos, marcacoes = [], controleFiltro, conteudoVazio }: {
  contatos: readonly Contato[]
  marcacoes?: readonly MarcacaoTelefone[]
  controleFiltro?: { valor: FiltroHistoricoComercial; aoMudar: (valor: FiltroHistoricoComercial) => void }
  conteudoVazio?: ReactNode
}) {
  if (contatos.length === 0 && marcacoes.length === 0) {
    return conteudoVazio ?? <EstadoVazio nivelTitulo={3} titulo="Nenhum contato registrado nesta empresa ainda." descricao="Os atendimentos registrados nesta empresa aparecerão aqui." />
  }
  return <HistoricoComercial eventos={eventosDeContatos(contatos, marcacoes)} controleFiltro={controleFiltro} conteudoVazio={conteudoVazio} />
}
