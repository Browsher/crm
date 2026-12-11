import type { Endereco } from '../server/cep/resolver'
import type { ResumoEmpresa, SituacaoEmpresa } from './empresa-visual'

export type EmpresaComigo = {
  id: string
  cnpj: string | null
  razaoSocial: string | null
  nomeFantasia: string | null
  cnaePrincipal: string | null
  ultimoContato: { nota: string | null; criadoEm: Date } | null
  contatoNome: string | null
  // O principal fica por compatibilidade; a lista e o selo vêm do resumo.
  telefone: string | null
  telefones: string[]
  whatsappConfirmado: string | null
  email: string | null
  cep: string | null
  endereco: Endereco | null
  // Compatibilidade com leitores antigos. No atendimento permanente é nulo.
  reservadoAte: Date | null
  posse: boolean
  // Somente agenda_contato_id representa a tarefa vigente, separada do histórico.
  proximoPasso: string | null
  proximoPassoData: string | null
  situacaoRetorno: 'atrasado' | 'hoje' | 'futuro' | 'sem_data'
  // 0065. Opcionais para quem monta a linha à mão; a consulta sempre preenche.
  proximoPassoHora?: string | null
  // 'tentar_de_novo' só no Meu dia: a data é calculada pela última tentativa sem resposta.
  origemRetorno?: 'combinado' | 'tentar_de_novo' | null
  ultimaTentativa?: { tipo: 'nao_atendeu' | 'mensagem_enviada'; em: string } | null
  vencido: boolean
  situacao: SituacaoEmpresa
  versao: number
  empresa?: ResumoEmpresa
}
