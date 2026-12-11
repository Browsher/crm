'use server'
import { revalidatePath } from 'next/cache'
import { linkTelefone, type MotivoRisco } from '../../lib/telefone'
import { exigir } from '../../server/autenticacao/guarda'
import { desmarcarTelefone, marcarTelefone, type ResultadoMarcacao } from '../../server/telefones/marcacao'

// O número fica riscado para todos: gestor e o vendedor dono marcam. O banco decide.
function revalidar(empresaId: string) {
  for (const caminho of ['/funil', '/fila', '/fila/localizar', '/fila/atendimento/' + empresaId, '/carteira', '/carteira/' + empresaId, '/meu-dia']) revalidatePath(caminho)
}
const digitos = (telefone: string) => linkTelefone(telefone)?.digitos ?? telefone

export async function marcarTelefoneAcao(empresaId: string, telefone: string, motivo: MotivoRisco): Promise<ResultadoMarcacao> {
  const eu = await exigir('usuario')
  const r = await marcarTelefone(eu.usuarioId, empresaId, digitos(telefone), motivo)
  if (r.ok) revalidar(empresaId)
  return r
}

export async function desmarcarTelefoneAcao(empresaId: string, telefone: string): Promise<ResultadoMarcacao> {
  const eu = await exigir('usuario')
  const r = await desmarcarTelefone(eu.usuarioId, empresaId, digitos(telefone))
  if (r.ok) revalidar(empresaId)
  return r
}
