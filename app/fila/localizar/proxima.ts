import { createContext } from 'react'
import { acaoEmpresa, type ResumoEmpresa } from '@/src/lib/empresa-visual'
import { urlPessoal, type FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'

// "Registrar e próxima" na Localizar empresas. Nada aqui grava atendimento:
// a ordem e o pedido só dizem qual card da lista aciona o comando de sempre.
export type ItemOrdem = { empresaId: string; tipo: 'iniciar' | 'continuar' }
// aviso/avisoPara: o aviso de destino da empresa anterior, para o painel que esta abertura mostra.
export type OrdemPagina = { consulta: string; itens: ItemOrdem[]; aviso?: AvisoDestino; avisoPara?: string }
export type AvisoDestino = { texto: string; href: string }
// empresaId null: não há próxima, a lista mostra "Fim desta página".
// criadoEm (ms desde a época): pedido com mais de VALIDADE_PEDIDO_MS é ignorado, para um pedido
// esquecido na sessão nunca iniciar a próxima sem um clique novo do vendedor.
export type PedidoProxima = { consulta: string; empresaId: string | null; aviso: AvisoDestino | null; criadoEm: number }
export type NovoPedido = Omit<PedidoProxima, 'criadoEm'>
export const VALIDADE_PEDIDO_MS = 30_000

const CHAVE_ORDEM = 'crm:ordem-localizar:v1'
const CHAVE_PEDIDO = 'crm:proxima-localizar:v1'
const POR_PAGINA = 20

export function consultaDaPagina(filtros: FiltrosPessoais): string {
  return urlPessoal(filtros, Number(filtros.pagina || 1), true)
}

export function ordemDaPagina(empresas: ResumoEmpresa[], consulta: string): OrdemPagina {
  const itens: ItemOrdem[] = []
  for (const empresa of empresas) {
    const acao = acaoEmpresa(empresa)
    if (empresa.id && (acao?.tipo === 'iniciar' || acao?.tipo === 'continuar')) itens.push({ empresaId: empresa.id, tipo: acao.tipo })
  }
  return { consulta, itens }
}

export function proximaDaOrdem(ordem: OrdemPagina | null, atual: string): ItemOrdem | null {
  if (!ordem) return null
  const indice = ordem.itens.findIndex(item => item.empresaId === atual)
  if (indice < 0) return null
  return ordem.itens[indice + 1] ?? null
}

// Ir direto à página seguinte pularia as empresas que subiram para esta página.
export function destinoContinuar(acionaveis: number, pagina: number, total: number): 'ficar' | 'seguinte' {
  return acionaveis === 0 && pagina * POR_PAGINA < total ? 'seguinte' : 'ficar'
}

function ler(chave: string): unknown {
  try {
    const bruto = sessionStorage.getItem(chave)
    return bruto ? JSON.parse(bruto) : null
  } catch { return null }
}
function gravar(chave: string, valor: unknown) {
  try { sessionStorage.setItem(chave, JSON.stringify(valor)) } catch { /* Sem sessão, não há próxima: a lista mostra o fim da página. */ }
}
function remover(chave: string) {
  try { sessionStorage.removeItem(chave) } catch { /* Idem. */ }
}
function ehAviso(valor: unknown): valor is AvisoDestino {
  return !!valor && typeof valor === 'object' && typeof (valor as AvisoDestino).texto === 'string' && typeof (valor as AvisoDestino).href === 'string'
}

export function guardarOrdem(o: OrdemPagina): void { gravar(CHAVE_ORDEM, o) }

export function lerOrdem(): OrdemPagina | null {
  const o = ler(CHAVE_ORDEM) as Partial<OrdemPagina> | null
  if (!o || typeof o !== 'object' || typeof o.consulta !== 'string' || !Array.isArray(o.itens)) return null
  const itens = o.itens.filter((i): i is ItemOrdem => !!i && typeof i.empresaId === 'string' && (i.tipo === 'iniciar' || i.tipo === 'continuar'))
  const ordem: OrdemPagina = { consulta: o.consulta, itens }
  if (ehAviso(o.aviso) && typeof o.avisoPara === 'string') { ordem.aviso = o.aviso; ordem.avisoPara = o.avisoPara }
  return ordem
}

export function retirarAvisoDaOrdem(): void {
  const o = lerOrdem()
  if (o?.aviso) guardarOrdem({ consulta: o.consulta, itens: o.itens })
}

// A lista acompanha o pedido como acompanha o rascunho do contato: sessão + evento da aba.
const EVENTO_PEDIDO = 'crm-proxima-localizar'
export function assinarPedido(avisar: () => void): () => void {
  window.addEventListener(EVENTO_PEDIDO, avisar)
  return () => window.removeEventListener(EVENTO_PEDIDO, avisar)
}
export function lerPedidoBruto(): string | null {
  try { return sessionStorage.getItem(CHAVE_PEDIDO) } catch { return null }
}
function avisarPedido() {
  try { window.dispatchEvent(new Event(EVENTO_PEDIDO)) } catch { /* Sem janela, ninguém acompanha. */ }
}

// A data é a da gravação, já com o painel saindo para a lista.
export function pedirProxima(p: NovoPedido): void {
  gravar(CHAVE_PEDIDO, { ...p, criadoEm: Date.now() })
  avisarPedido()
}

// Só devolve o pedido feito por esta consulta nos últimos 30 s. Data no futuro também não vale.
export function interpretarPedido(bruto: string | null, consulta: string): PedidoProxima | null {
  let p: Partial<PedidoProxima> | null
  try { p = bruto ? JSON.parse(bruto) : null } catch { return null }
  if (!p || typeof p !== 'object' || p.consulta !== consulta) return null
  if (p.empresaId !== null && typeof p.empresaId !== 'string') return null
  if (typeof p.criadoEm !== 'number' || !Number.isFinite(p.criadoEm)) return null
  const idade = Date.now() - p.criadoEm
  if (idade < 0 || idade > VALIDADE_PEDIDO_MS) return null
  return { consulta, empresaId: p.empresaId, aviso: ehAviso(p.aviso) ? p.aviso : null, criadoEm: p.criadoEm }
}

// Lê e remove sempre: um pedido serve uma vez, só para a consulta que o fez, e o vencido sai sem valer.
export function consumirPedido(consulta: string): PedidoProxima | null {
  const bruto = lerPedidoBruto()
  if (bruto === null) return null
  remover(CHAVE_PEDIDO)
  avisarPedido()
  return interpretarPedido(bruto, consulta)
}

// Sem ordem desta consulta (painel aberto de outro jeito, sessão perdida), a próxima é o fim da página.
export function pedidoDepoisDe(empresaId: string, filtros: FiltrosPessoais, aviso: AvisoDestino | null): NovoPedido {
  const consulta = consultaDaPagina(filtros)
  const ordem = lerOrdem()
  const proxima = proximaDaOrdem(ordem?.consulta === consulta ? ordem : null, empresaId)
  return { consulta, empresaId: proxima?.empresaId ?? null, aviso }
}

export function avisoDoDestino(nome: string, destino: { tipo: 'funil'; negociacaoId: string } | { tipo: 'sem_interesse' }, filtros: FiltrosPessoais): AvisoDestino {
  if (destino.tipo === 'funil') return { texto: `${nome} foi para o Funil.`, href: '/funil?negociacao=' + encodeURIComponent(destino.negociacaoId) }
  return { texto: `${nome} foi para Sem interesse.`, href: urlPessoal({ ...filtros, disponibilidade: 'sem_interesse' }, 1) }
}

// O card responde se a próxima começou. 'avisado': ele mesmo mostra o motivo (ação mudou,
// envio pendente). 'ocupado': nada começou e o card não diz nada; a lista avisa.
export type InicioProxima = 'iniciado' | 'avisado' | 'ocupado'
// A lista (pessoal.tsx) é a única que consome o pedido. Cada card se registra para
// receber o pedido dele e rodar o comando do próprio clique.
export type ContextoOrdem = {
  guardarOrdem: (aviso: AvisoDestino | null, empresaId: string) => void
  registrarProxima: (empresaId: string, iniciar: (aviso: AvisoDestino | null) => InicioProxima) => () => void
}
export const ContextoOrdemLocalizar = createContext<ContextoOrdem | null>(null)
