import { linkTelefone, type MotivoRisco } from '../../lib/telefone'
import { comoUsuario } from '../db/como-usuario'

export type ResultadoMarcacao = { ok: true; alterada: boolean } | { ok: false; motivo: 'sem_permissao' | 'dados_invalidos' }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

async function aplicar(usuarioId: string, empresaId: string, telefone: string, sql: string, extra: unknown[]): Promise<ResultadoMarcacao> {
  const digitos = linkTelefone(telefone)?.digitos
  if (!UUID.test(empresaId) || !digitos) return { ok: false, motivo: 'dados_invalidos' }
  try {
    return await comoUsuario(usuarioId, async e => {
      const r = (await e<{ r: ResultadoMarcacao }>(sql, [empresaId, digitos, ...extra])).linhas[0]?.r
      if (r?.ok === true && typeof r.alterada === 'boolean') return r
      if (r?.ok === false && (r.motivo === 'sem_permissao' || r.motivo === 'dados_invalidos')) return r
      throw new Error('Resultado de marcação fora do contrato')
    })
  } catch (erro) {
    if ((erro as { code?: string })?.code === '42501') return { ok: false, motivo: 'sem_permissao' }
    throw erro
  }
}

export function marcarTelefone(usuarioId: string, empresaId: string, telefone: string, motivo: MotivoRisco) {
  return aplicar(usuarioId, empresaId, telefone, 'SELECT telefone_marcar($1,$2,$3) AS r', [motivo])
}

export function desmarcarTelefone(usuarioId: string, empresaId: string, telefone: string) {
  return aplicar(usuarioId, empresaId, telefone, 'SELECT telefone_desmarcar($1,$2) AS r', [])
}
