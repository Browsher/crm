import { expect, test } from 'vitest'
import catalogoIbge from '../server/busca-empresas/cnae-ibge.json'
import { CATALOGO_PROSPECCAO, obterProdutoProspeccao } from './assistente-ia-catalogo'
import { perfisBancoDoProduto } from './assistente-ia-cnaes-banco'
import {
  CATEGORIAS_BANCO, TETO_CNAES_CATEGORIA, TIPOS_EMPRESA, cnaesDoTipo, montarCategoriasBanco, tipoEmpresaCnae, tiposDaCategoria,
} from './assistente-ia-categorias-banco'

const ibge: Record<string, string> = catalogoIbge
function descricao(codigo: string): string | undefined {
  return ibge[codigo]
}
const categorias = montarCategoriasBanco(descricao)
function categoria(id: string) {
  const achada = categorias.find(item => item.id === id)
  if (!achada) throw new Error(`categoria ${id} ausente`)
  return achada
}
function codigosDoSku(sku: string, somentePrioritarios: boolean) {
  return perfisBancoDoProduto(obterProdutoProspeccao(sku)!)
    .filter(perfil => !somentePrioritarios || !perfil.expansao)
    .flatMap(perfil => perfil.cnaes.map(cnae => cnae.codigo))
    .sort()
}

test('as 20 categorias cobrem os 40 SKUs, cada SKU uma vez, nenhuma vazia', () => {
  expect(CATEGORIAS_BANCO).toHaveLength(20)
  const skus = CATEGORIAS_BANCO.flatMap(item => item.skus)
  expect(new Set(skus).size).toBe(skus.length)
  expect(new Set(skus)).toEqual(new Set(CATALOGO_PROSPECCAO.map(produto => produto.sku)))
  for (const item of CATEGORIAS_BANCO) expect(item.skus.length, item.id).toBeGreaterThan(0)
})

test('SKUs da mesma categoria têm os mesmos CNAEs prioritários', () => {
  for (const item of CATEGORIAS_BANCO) {
    const [primeiro, ...resto] = item.skus
    for (const sku of resto) expect(codigosDoSku(sku, true), `${sku} x ${primeiro}`).toEqual(codigosDoSku(primeiro, true))
  }
})

test('todo par de SKUs da mesma categoria divide pelo menos 2/3 dos CNAEs', () => {
  for (const item of CATEGORIAS_BANCO) {
    for (const a of item.skus) for (const b of item.skus) {
      if (a >= b) continue
      const ca = new Set(codigosDoSku(a, false))
      const cb = new Set(codigosDoSku(b, false))
      const comuns = [...ca].filter(codigo => cb.has(codigo)).length
      const semelhanca = comuns / new Set([...ca, ...cb]).size
      expect(semelhanca, `${a} x ${b}: ${semelhanca}`).toBeGreaterThanOrEqual(2 / 3)
    }
  }
})

test('o tipo sai da divisão do CNAE, com atacado na descrição valendo distribuidor', () => {
  expect(TIPOS_EMPRESA.map(tipo => tipo.rotulo)).toEqual(['Lojas', 'Distribuidores', 'Serviços'])
  expect(tipoEmpresaCnae('4530701', descricao('4530701')!)).toBe('distribuidores')
  expect(tipoEmpresaCnae('4530703', descricao('4530703')!)).toBe('lojas')
  expect(tipoEmpresaCnae('4713002', descricao('4713002')!)).toBe('lojas')
  expect(tipoEmpresaCnae('4649401', descricao('4649401')!)).toBe('distribuidores')
  expect(tipoEmpresaCnae('8020001', descricao('8020001')!)).toBe('servicos')
})

test('câmeras: tipos, contagem de produtos e prioritários antes no empate', () => {
  const cameras = categoria('cameras')
  expect(tiposDaCategoria(cameras)).toEqual(['lojas', 'distribuidores', 'servicos'])
  expect(cnaesDoTipo(cameras, 'servicos').map(cnae => [cnae.codigo, cnae.produtos]))
    .toEqual([['4321500', 11], ['8020001', 11], ['6190601', 10]])
  expect(cnaesDoTipo(cameras, 'distribuidores')[0]).toMatchObject({ codigo: '4649401', produtos: 11, prioritario: true })
  expect(cnaesDoTipo(cameras, 'servicos')[0].descricao).toBe(descricao('4321500'))
})

test('bomba de ar e organizador ficam em categorias separadas, com lojas e distribuidores', () => {
  expect(tiposDaCategoria(categoria('bomba-ar'))).toEqual(['lojas', 'distribuidores'])
  expect(tiposDaCategoria(categoria('organizador-carro'))).toEqual(['lojas', 'distribuidores'])
})

test('projetores mostram Lojas de games na lista de Lojas', () => {
  expect(cnaesDoTipo(categoria('projetores'), 'lojas'))
    .toContainEqual(expect.objectContaining({ codigo: '4763601', produtos: 2, prioritario: false }))
})

test('pet ordena pelo número de produtos e nenhum tipo passa do teto', () => {
  const lojasPet = cnaesDoTipo(categoria('pet'), 'lojas')
  const posicao = lojasPet.findIndex(cnae => cnae.codigo === '4753900')
  expect(posicao).toBeGreaterThan(0)
  expect(lojasPet.slice(0, posicao).every(cnae => cnae.produtos === 3)).toBe(true)
  for (const item of categorias) for (const tipo of tiposDaCategoria(item)) {
    expect(cnaesDoTipo(item, tipo).length, `${item.id}/${tipo}`).toBeLessThanOrEqual(TETO_CNAES_CATEGORIA)
    expect(cnaesDoTipo(item, tipo).length, `${item.id}/${tipo}`).toBeGreaterThan(0)
  }
})

test('a categoria junta nome, ficha e especialidades de todos os produtos', () => {
  const perifericos = categoria('perifericos')
  expect(perifericos.nome).toBe('Periféricos de informática')
  expect(perifericos.produtos.map(produto => produto.sku)).toEqual(['MN-TEC', 'QS-011'])
  for (const produto of perifericos.produtos) expect(produto.ficha).toBe(obterProdutoProspeccao(produto.sku)!.ficha)
  const esperadas = new Set(['MN-TEC', 'QS-011'].flatMap(sku => obterProdutoProspeccao(sku)!.especialidades))
  expect(new Set(perifericos.especialidades)).toEqual(esperadas)
  expect(perifericos.especialidades.length).toBe(esperadas.size)
})
