'use server'
import { exigir } from '@/src/server/autenticacao/guarda'
import { lerEmpresasPessoais } from '@/src/server/prospeccao-pessoal'
import { lerHistorico, type Contato } from '@/src/features/contato/historico'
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

export async function lerHistoricoLigacaoAcao(empresaId: string): Promise<{ ok: true; contatos: Contato[] } | { ok: false }> {
  const eu = await exigir('vendedor')
  if (typeof empresaId !== 'string' || !UUID.test(empresaId)) return { ok: false }
  try {
    const r = await lerHistorico(eu.usuarioId, empresaId)
    return r.ok ? { ok: true, contatos: r.contatos } : { ok: false }
  } catch { return { ok: false } }
}
