import { telefoneEmpresa } from './empresa-visual'

export type LinkTelefone = { digitos: string; texto: string; tel: string; whatsapp: string }

// Mesma normalização da SQL que guarda o telefone: só dígitos, sem o 55 do país.
export function linkTelefone(bruto: string): LinkTelefone | null {
  let digitos = bruto.replace(/\D/g, '')
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) digitos = digitos.slice(2)
  if (digitos.length !== 10 && digitos.length !== 11) return null
  return { digitos, texto: telefoneEmpresa(digitos), tel: `tel:+55${digitos}`, whatsapp: `https://wa.me/55${digitos}` }
}

export type MotivoRisco = 'nao_existe' | 'outra_empresa'
// Vêm de empresa_resumos_base (0065). Datas de tentativa são do calendário de São Paulo (YYYY-MM-DD).
export type TelefoneRiscado = { numero: string; motivo: MotivoRisco; por: string | null; em: string }
// ultimaEm e falouEm: datas civis de São Paulo, YYYY-MM-DD.
export type TentativasNumero = { semResposta: number; ultimaEm: string | null; falouEm: string | null }
export const MOTIVO_RISCO: Record<MotivoRisco, string> = { nao_existe: 'Não existe', outra_empresa: 'É de outra empresa' }
