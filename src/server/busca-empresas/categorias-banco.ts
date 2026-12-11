import { montarCategoriasBanco, type CategoriaBanco } from '@/src/lib/assistente-ia-categorias-banco'
import catalogoIbge from './cnae-ibge.json'

const descricoes: Readonly<Partial<Record<string, string>>> = catalogoIbge
let categorias: CategoriaBanco[] | undefined

// As descrições do IBGE ficam no servidor: a página entrega a visão pronta ao formulário.
export function categoriasBanco(): CategoriaBanco[] {
  categorias ??= montarCategoriasBanco(codigo => descricoes[codigo])
  return categorias
}
