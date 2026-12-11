import { dataCivilSaoPaulo } from './agenda-periodos'
import { CAMPOS_PESSOAIS, lerFiltrosPessoais, type EmpresaPessoal, type FiltrosPessoais } from './prospeccao-pessoal'

export type EmpresaLigacao = EmpresaPessoal & { id: string; versao: number }
export type Rodada = {
  consulta: string
  total: number
  registradas: string[]
  puladas: string[]
  semTelefone: string[]
  atual: EmpresaLigacao | null
  anteriores: number // registradas e sem telefone de antes de recomeçar com as puladas
}

export function urlLigacao(filtros: FiltrosPessoais, pularSemTelefone: boolean): string {
  const p = new URLSearchParams()
  for (const campo of CAMPOS_PESSOAIS) {
    if (campo === 'pagina' || campo === 'disponibilidade') continue
    if (filtros[campo]) p.set(campo, filtros[campo]!)
  }
  p.set('semTelefone', pularSemTelefone ? 'pular' : 'incluir')
  return '/fila/ligacao?' + p
}

export function filtrosDaLigacao(params: Record<string, string | string[] | undefined>):
  { ok: true; filtros: FiltrosPessoais; pularSemTelefone: boolean } | { ok: false } {
  const { semTelefone, ...resto } = params
  const lidos = lerFiltrosPessoais(resto)
  if (!lidos.ok) return { ok: false }
  return { ok: true, filtros: { ...lidos.filtros, disponibilidade: 'disponivel' }, pularSemTelefone: semTelefone !== 'incluir' }
}

export function novaRodada(consulta: string, total: number): Rodada {
  return { consulta, total, registradas: [], puladas: [], semTelefone: [], atual: null, anteriores: 0 }
}

export function escolherProxima(empresas: EmpresaLigacao[], r: Rodada, pularSemTelefone: boolean):
  { empresa: EmpresaLigacao | null; semTelefone: string[] } {
  const feitas = new Set([...r.registradas, ...r.puladas, ...r.semTelefone])
  const semTelefone: string[] = []
  for (const empresa of empresas) {
    if (feitas.has(empresa.id)) continue
    if (pularSemTelefone && !empresa.telefones?.length) {
      semTelefone.push(empresa.id)
      continue
    }
    return { empresa, semTelefone }
  }
  return { empresa: null, semTelefone }
}

export function comAtual(r: Rodada, e: EmpresaLigacao | null): Rodada {
  return { ...r, atual: e }
}

export function registrar(r: Rodada, id: string): Rodada {
  return { ...r, registradas: [...r.registradas, id], atual: null }
}

export function pular(r: Rodada, id: string): Rodada {
  return { ...r, puladas: [...r.puladas, id], atual: null }
}

export function marcarSemTelefone(r: Rodada, ids: string[]): Rodada {
  return { ...r, semTelefone: [...r.semTelefone, ...ids.filter(id => !r.semTelefone.includes(id))] }
}

export function recomecarComPuladas(r: Rodada): Rodada {
  return { ...r, puladas: [], total: r.puladas.length, atual: null, anteriores: r.registradas.length + r.semTelefone.length }
}

export function progresso(r: Rodada): { feitas: number; total: number } {
  return { feitas: Math.min(r.total, r.registradas.length + r.puladas.length + r.semTelefone.length - r.anteriores), total: r.total }
}

export type AtalhoRetorno = 'hoje' | 'amanha' | 'semana'
const DIAS_DO_ATALHO: Record<AtalhoRetorno, number> = { hoje: 0, amanha: 1, semana: 7 }

export function dataDoAtalho(atalho: AtalhoRetorno, agora: Date): string {
  const [ano, mes, dia] = dataCivilSaoPaulo(agora).split('-').map(Number)
  return new Date(Date.UTC(ano, mes - 1, dia + DIAS_DO_ATALHO[atalho])).toISOString().slice(0, 10)
}

export const CHAVE_RODADA = 'crm:modo-ligacao:v1'

function ehLista(v: unknown): v is string[] {
  return Array.isArray(v) && v.every(i => typeof i === 'string')
}

export function lerRodada(consulta: string): Rodada | null {
  try {
    const bruto = sessionStorage.getItem(CHAVE_RODADA)
    if (!bruto) return null
    const r = JSON.parse(bruto) as Partial<Rodada> | null
    if (!r || typeof r !== 'object' || r.consulta !== consulta) return null
    if (typeof r.total !== 'number' || !Number.isFinite(r.total)) return null
    if (!ehLista(r.registradas) || !ehLista(r.puladas) || !ehLista(r.semTelefone)) return null
    if (typeof r.anteriores !== 'number' || !Number.isFinite(r.anteriores) || r.anteriores < 0) return null
    const atual = r.atual && typeof r.atual === 'object' && typeof r.atual.id === 'string' ? r.atual : null
    return { consulta, total: r.total, registradas: r.registradas, puladas: r.puladas, semTelefone: r.semTelefone, atual, anteriores: r.anteriores }
  } catch { return null }
}

export function gravarRodada(r: Rodada): void {
  try { sessionStorage.setItem(CHAVE_RODADA, JSON.stringify(r)) } catch { /* Sem sessão, a rodada segue em memória e não sobrevive ao recarregar. */ }
}

// Começar pelo painel da Localizar é uma rodada nova, mesmo com os mesmos filtros na mesma aba:
// só as puladas voltam porque registrar tira a empresa do filtro, não porque a rodada continua.
// Fica a rodada cuja empresa da vez tem um envio a confirmar (manter), para ele não se perder.
export function descartarRodada(manter: (empresaId: string) => boolean): void {
  try {
    const bruto = sessionStorage.getItem(CHAVE_RODADA)
    if (!bruto) return
    let atual: unknown = null
    try { atual = (JSON.parse(bruto) as Partial<Rodada> | null)?.atual } catch { /* Rodada ilegível não tem o que manter. */ }
    const id = atual && typeof atual === 'object' && typeof (atual as { id?: unknown }).id === 'string' ? (atual as { id: string }).id : null
    if (id !== null && manter(id)) return
    sessionStorage.removeItem(CHAVE_RODADA)
  } catch { /* Sem sessão não há rodada guardada. */ }
}
