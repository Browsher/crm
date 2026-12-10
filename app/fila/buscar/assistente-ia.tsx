'use client'

import { AssistenteIaEmBreve } from '@/src/components/crm/assistente-ia-busca'
import type { RegiaoAssistente } from '@/src/lib/assistente-ia'
import type { CategoriaBanco } from '@/src/lib/assistente-ia-categorias-banco'
import type { FiltrosBanco } from '@/src/lib/banco-empresas'
import { AssistenteCategoriasBanco } from './assistente-categorias'
import { sugerirFiltrosBancoAcao } from './sugestoes-ia'

type Props = {
  disponivel: boolean
  categorias: CategoriaBanco[]
  bloqueado: boolean
  filtrosAtuais: FiltrosBanco
  regioesAtuais: RegiaoAssistente[]
  quantidadeAtual: string
  restante: number
  aoAplicar: (campos: Partial<FiltrosBanco>, regioes?: RegiaoAssistente[], quantidade?: string) => void
}

export function AssistenteIaBanco({ disponivel, ...props }: Props) {
  return disponivel ? <AssistenteCategoriasBanco {...props} gerarAcao={sugerirFiltrosBancoAcao} /> : <AssistenteIaEmBreve />
}
