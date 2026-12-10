import type { EmpresaComigo } from '@/src/lib/agenda-atendimento'

const ROTULO_TENTATIVA = { nao_atendeu: 'Não atendeu', mensagem_enviada: 'Mandei mensagem' }
const diaMes = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })

// "Tentar de novo" não tem passo combinado: o lugar do passo diz qual foi a última tentativa.
export function textoPasso(empresa: Pick<EmpresaComigo, 'proximoPasso' | 'ultimaTentativa' | 'origemRetorno'>): string {
  if (empresa.origemRetorno === 'tentar_de_novo' && empresa.ultimaTentativa)
    return `${ROTULO_TENTATIVA[empresa.ultimaTentativa.tipo]} em ${diaMes.format(new Date(empresa.ultimaTentativa.em))}`
  return empresa.proximoPasso ?? 'Sem próximo passo combinado'
}
