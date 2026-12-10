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
export const MOTIVO_RISCO: Record<MotivoRisco, string> = { nao_existe: 'Não existe', outra_empresa: 'É de outra empresa' }
