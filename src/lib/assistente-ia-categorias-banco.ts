import { obterProdutoProspeccao } from './assistente-ia-catalogo'
import { perfisBancoDoProduto } from './assistente-ia-cnaes-banco'

export type TipoEmpresa = 'lojas' | 'distribuidores' | 'servicos'

export const TIPOS_EMPRESA: readonly { id: TipoEmpresa; rotulo: string }[] = [
  { id: 'lojas', rotulo: 'Lojas' },
  { id: 'distribuidores', rotulo: 'Distribuidores' },
  { id: 'servicos', rotulo: 'Serviços' },
]

export const TETO_CNAES_CATEGORIA = 8

// Produtos que usam os mesmos CNAEs prioritários e dividem pelo menos 2/3 de
// todos os CNAEs. O teste de assistente-ia-categorias-banco confere a regra.
export const CATEGORIAS_BANCO: readonly { id: string; nome: string; skus: readonly string[] }[] = [
  { id: 'cameras', nome: 'Câmeras de segurança',
    skus: ['ES-P9', 'ES-S6', 'IC-8177', 'IC-A31B', 'IC-A35', 'IC-A38', 'IC-A58', 'IC-A6-5V', 'IC-A8', 'IC-A8-5V', 'IC-Q10'] },
  { id: 'cartoes', nome: 'Cartões de memória', skus: ['128GB-V', '32GB-V', '64GB-V'] },
  { id: 'perifericos', nome: 'Periféricos de informática', skus: ['MN-TEC', 'QS-011'] },
  { id: 'pet', nome: 'Produtos pet', skus: ['QS-023', 'QS-023-1', 'QS-026'] },
  { id: 'cozinha', nome: 'Utensílios de cozinha', skus: ['QS-001', 'QS-009'] },
  { id: 'eletroportateis', nome: 'Eletroportáteis de casa', skus: ['QS-031', 'QS-032'] },
  { id: 'minicameras', nome: 'Minicâmeras espiãs', skus: ['QS-C-001', 'QS-C-002', 'QS-C-003'] },
  { id: 'projetores', nome: 'Projetores', skus: ['QS-T-001', 'QS-T-002'] },
  { id: 'bomba-ar', nome: 'Bomba de ar portátil', skus: ['QS-025'] },
  { id: 'organizador-carro', nome: 'Organizador para carro', skus: ['QS-028'] },
  { id: 'tv-box', nome: 'TV Box', skus: ['NTV'] },
  { id: 'cabo-extensor', nome: 'Cabo extensor para câmera', skus: ['QS-003'] },
  { id: 'soprador', nome: 'Mini soprador', skus: ['QS-004'] },
  { id: 'mangueira', nome: 'Adaptador de mangueira', skus: ['QS-007'] },
  { id: 'vinho', nome: 'Abridor de vinho', skus: ['QS-008'] },
  { id: 'suporte-celular', nome: 'Suporte para celular', skus: ['QS-010'] },
  { id: 'esterilizador', nome: 'Esterilizador de escova', skus: ['QS-019'] },
  { id: 'selador', nome: 'Selador térmico', skus: ['QS-027'] },
  { id: 'massageador', nome: 'Massageador', skus: ['QS-030'] },
  { id: 'quebra-cabeca', nome: 'Bola quebra-cabeça', skus: ['QS-B-003'] },
]

export type CnaeCategoria = {
  codigo: string
  descricao: string
  rotulo: string
  tipo: TipoEmpresa
  produtos: number
  prioritario: boolean
  motivo: string
}

export type CategoriaBanco = {
  id: string
  nome: string
  produtos: { sku: string; nome: string; ficha: string }[]
  especialidades: string[]
  cnaes: CnaeCategoria[]
}

export function tipoEmpresaCnae(codigo: string, descricao: string): TipoEmpresa {
  const divisao = codigo.slice(0, 2)
  if (divisao === '46' || /atacad/i.test(descricao)) return 'distribuidores'
  if (divisao === '45' || divisao === '47') return 'lojas'
  return 'servicos'
}

function montarCategoria(
  item: (typeof CATEGORIAS_BANCO)[number],
  descricao: (codigo: string) => string | undefined,
): CategoriaBanco {
  const produtos = item.skus.flatMap(sku => obterProdutoProspeccao(sku) ?? [])
  const cnaes = new Map<string, CnaeCategoria>()
  for (const produto of produtos) {
    const vistos = new Set<string>()
    for (const perfil of perfisBancoDoProduto(produto)) for (const cnae of perfil.cnaes) {
      if (vistos.has(cnae.codigo)) continue
      vistos.add(cnae.codigo)
      const existente = cnaes.get(cnae.codigo)
      if (existente) {
        existente.produtos += 1
        existente.prioritario ||= !perfil.expansao
        continue
      }
      const texto = descricao(cnae.codigo)
      if (!texto) continue
      cnaes.set(cnae.codigo, {
        codigo: cnae.codigo, descricao: texto, rotulo: perfil.rotulo, tipo: tipoEmpresaCnae(cnae.codigo, texto),
        produtos: 1, prioritario: !perfil.expansao, motivo: cnae.motivo,
      })
    }
  }
  return {
    id: item.id,
    nome: item.nome,
    produtos: produtos.map(produto => ({ sku: produto.sku, nome: produto.nome, ficha: produto.ficha })),
    especialidades: [...new Set(produtos.flatMap(produto => produto.especialidades))],
    cnaes: [...cnaes.values()],
  }
}

export function montarCategoriasBanco(descricao: (codigo: string) => string | undefined): CategoriaBanco[] {
  return CATEGORIAS_BANCO.map(item => montarCategoria(item, descricao))
}

export function tiposDaCategoria(categoria: CategoriaBanco): TipoEmpresa[] {
  const presentes = new Set(categoria.cnaes.map(cnae => cnae.tipo))
  return TIPOS_EMPRESA.map(tipo => tipo.id).filter(tipo => presentes.has(tipo))
}

export function cnaesDoTipo(categoria: CategoriaBanco, tipo: TipoEmpresa): CnaeCategoria[] {
  return categoria.cnaes
    .filter(cnae => cnae.tipo === tipo)
    .sort((a, b) => b.produtos - a.produtos
      || Number(b.prioritario) - Number(a.prioritario)
      || a.codigo.localeCompare(b.codigo))
    .slice(0, TETO_CNAES_CATEGORIA)
}
