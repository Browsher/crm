import type { CanalContato } from '../../lib/atendimento'
import { TIPOS_CONTATO, type TipoContato } from './tipos'

// '' é "ainda não escolhido": na Prospecção o vendedor escolhe o resultado.
export type RascunhoContato = {
  tipo: TipoContato | ''
  nota: string
  proximoPasso: string
  proximoPassoData: string
  // Fatia 2. Rascunhos e envios gravados antes chegam sem estes campos: completarRascunho preenche com ''.
  proximoPassoHora: string
  telefone: string
  canal: '' | CanalContato
}

const CAMPOS_NOVOS = { proximoPassoHora: '', telefone: '', canal: '' } as const

export function rascunhoInicial(posse: boolean): RascunhoContato {
  return { tipo: posse ? 'acompanhamento' : '', nota: '', proximoPasso: '', proximoPassoData: '', ...CAMPOS_NOVOS }
}

export function completarRascunho<T extends Omit<RascunhoContato, keyof typeof CAMPOS_NOVOS>>(valor: T): T & RascunhoContato {
  return { ...CAMPOS_NOVOS, ...valor } as T & RascunhoContato
}

export function rascunhoAlterado(rascunho: RascunhoContato, inicial = rascunhoInicial(false)): boolean {
  return (Object.keys(inicial) as (keyof RascunhoContato)[]).some(campo => (rascunho[campo] ?? '') !== inicial[campo])
}

export type EnvioContato = { chave: string; versao: number; valor: RascunhoContato & { tipo: TipoContato }; resolvido?: boolean }

export function lerSessaoContato(empresaId: string) {
  try { return sessionStorage.getItem('crm:contato:v1:' + empresaId) ?? '{}' } catch { return '!erro' }
}

export function decodificarSessaoContato(bruto: string | null): { valor?: RascunhoContato; envio?: EnvioContato | null; erro?: boolean } {
  if (bruto === null) return {}
  try {
    const dados = JSON.parse(bruto)
    if (!dados || typeof dados !== 'object') return { erro: true }
    if (dados.valor && (dados.valor.tipo !== '' && !TIPOS_CONTATO.includes(dados.valor.tipo) || ['nota','proximoPasso','proximoPassoData'].some(k => typeof dados.valor[k] !== 'string') || !camposNovosValidos(dados.valor))) return { erro: true }
    if (dados.envio && (!dados.envio.chave || !Number.isInteger(dados.envio.versao) || !dados.envio.valor || !camposNovosValidos(dados.envio.valor))) return { erro: true }
    if (dados.valor) dados.valor = completarRascunho(dados.valor)
    if (dados.envio) dados.envio = { ...dados.envio, valor: completarRascunho(dados.envio.valor) }
    return dados
  } catch { return { erro: true } }
}

// Ausente é rascunho antigo (vale ''); presente com tipo errado é sessão corrompida.
function camposNovosValidos(valor: Record<string, unknown>): boolean {
  return ['proximoPassoHora', 'telefone'].every(k => !(k in valor) || typeof valor[k] === 'string')
    && (!('canal' in valor) || ['', 'ligacao', 'whatsapp'].includes(valor.canal as string))
}

export function descartarRascunhoContato(empresaId: string): boolean {
  try {
    const chave = 'crm:contato:v1:' + empresaId
    const salvo = sessionStorage.getItem(chave)
    if (salvo) {
      const dados = JSON.parse(salvo)
      if (!dados || typeof dados !== 'object' || dados.envio && !dados.envio.resolvido) return false
    }
    sessionStorage.removeItem(chave)
    window.dispatchEvent(new Event('crm-contato'))
    return true
  } catch { return false }
}
function normalizarEnvio(valor: Omit<RascunhoContato, keyof typeof CAMPOS_NOVOS> & Partial<RascunhoContato> & { tipo: TipoContato }): EnvioContato['valor'] {
  const proximoPassoData = valor.proximoPassoData.trim()
  return {
    tipo: valor.tipo, nota: valor.nota.trim(), proximoPasso: valor.proximoPasso.trim(), proximoPassoData,
    proximoPassoHora: proximoPassoData ? (valor.proximoPassoHora ?? '').trim() : '',
    telefone: (valor.telefone ?? '').trim(),
    canal: valor.tipo === 'mensagem_enviada' ? 'whatsapp' : valor.canal ?? '',
  }
}

export function prepararEnvio(anterior: EnvioContato | null, versao: number, valor: RascunhoContato): EnvioContato {
  // O botão já espera a escolha; nenhum caminho envia resultado vazio.
  if (valor.tipo === '') throw new Error('Escolha o que aconteceu')
  const normalizado = normalizarEnvio({ ...valor, tipo: valor.tipo })
  if (anterior) {
    // O anterior passa pela mesma normalização: um envio gravado antes da fatia 2 volta igual.
    if (JSON.stringify(normalizarEnvio(anterior.valor)) !== JSON.stringify(normalizado)) throw new Error('Resolva o envio anterior antes de registrar outros dados.')
    return anterior
  }
  return { chave: crypto.randomUUID(), versao, valor: normalizado }
}

// A resposta de A não pode remover o comando B gravado durante a espera.
export function limparContatoConfirmado(empresaId: string, chaveConfirmada: string): boolean {
  const chave = 'crm:contato:v1:' + empresaId
  const salvo = sessionStorage.getItem(chave)
  if (!salvo || JSON.parse(salvo)?.envio?.chave !== chaveConfirmada) return false
  sessionStorage.removeItem(chave)
  window.dispatchEvent(new Event('crm-contato'))
  return true
}
export function contatoPendente(empresaId: string): boolean {
  try {
    const salvo = sessionStorage.getItem('crm:contato:v1:' + empresaId)
    return Boolean(salvo && JSON.parse(salvo)?.envio && !JSON.parse(salvo).envio.resolvido)
  } catch { return true }
}
