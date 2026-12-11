'use server'
import { exigir } from '@/src/server/autenticacao/guarda'
import { lerEmpresasPessoais } from '@/src/server/prospeccao-pessoal'
import { lerAtendimento } from '@/src/server/atendimento/consulta'
import { lerHistorico, type Contato, type MarcacaoTelefone } from '@/src/features/contato/historico'
import type { ResumoEmpresa } from '@/src/lib/empresa-visual'
import type { TelefoneRiscado, TentativasNumero } from '@/src/lib/telefone'
import { lerFiltrosPessoais, type FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import type { EmpresaLigacao } from '@/src/lib/modo-ligacao'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// A rodada só mostra quem ainda não teve contato: a disponibilidade vem daqui, não do cliente.
// Linha sem id ou versão não pode ser registrada, então nem entra na sequência.
export async function lerPaginaLigacaoAcao(filtros: FiltrosPessoais, pagina: number):
  Promise<{ ok: true; empresas: EmpresaLigacao[]; total: number } | { ok: false; erro: string }> {
  const eu = await exigir('vendedor')
  const lidos = Number.isInteger(pagina) ? lerFiltrosPessoais({ ...filtros, disponibilidade: 'disponivel', pagina: String(pagina) }) : { ok: false as const }
  if (!lidos.ok) return { ok: false, erro: 'Um dos filtros é inválido. Limpe os filtros e tente novamente.' }
  try {
    const r = await lerEmpresasPessoais(eu.usuarioId, lidos.filtros)
    if (!r.ok) return { ok: false, erro: r.motivo === 'filtros_invalidos' ? 'Um dos filtros é inválido. Limpe os filtros e tente novamente.' : 'Você não tem permissão para consultar estas empresas.' }
    const empresas = r.dados.empresas.filter((e): e is typeof e & EmpresaLigacao => typeof e.id === 'string' && Number.isInteger(e.versao) && e.versao! >= 1)
    return { ok: true, empresas, total: r.dados.total }
  } catch {
    return { ok: false, erro: 'Não foi possível carregar as empresas. Tente novamente.' }
  }
}

// Telefones de agora, lidos junto do histórico: a rodada guarda a lista de quando a empresa
// entrou, e um número riscado depois (aqui ou em outra tela) não pode continuar no Ligar.
export type TelefonesLigacao = {
  lista: string[]; riscados: TelefoneRiscado[]; tentativasPorNumero: Record<string, TentativasNumero>
  whatsappConfirmado: string | null; retornoCombinado: ResumoEmpresa['retornoCombinado'] | null
}
export type HistoricoLigacao = { ok: true; contatos: Contato[]; marcacoes: MarcacaoTelefone[]; telefones: TelefonesLigacao | null } | { ok: false }

async function lerTelefones(usuarioId: string, empresaId: string): Promise<TelefonesLigacao | null> {
  try {
    const r = await lerAtendimento(usuarioId, empresaId)
    if (!r.ok) return null
    const e = r.empresa
    return { lista: e.telefones ?? [], riscados: e.telefonesRiscados ?? [], tentativasPorNumero: e.telefonesTentativas ?? {},
      whatsappConfirmado: e.whatsappConfirmado ?? null, retornoCombinado: e.retornoCombinado ?? null }
  } catch { return null }
}

export async function lerHistoricoLigacaoAcao(empresaId: string): Promise<HistoricoLigacao> {
  const eu = await exigir('vendedor')
  if (typeof empresaId !== 'string' || !UUID.test(empresaId)) return { ok: false }
  try {
    const [r, telefones] = await Promise.all([lerHistorico(eu.usuarioId, empresaId), lerTelefones(eu.usuarioId, empresaId)])
    return r.ok ? { ok: true, contatos: r.contatos, marcacoes: r.marcacoes, telefones } : { ok: false }
  } catch { return { ok: false } }
}
