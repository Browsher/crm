import { expect, test } from 'vitest'
import catalogoIbge from './cnae-ibge.json'
import { prepararContextoAssistente } from '@/src/server/contexto-assistente-ia'
import { categoriasBanco } from './categorias-banco'

const ibge: Record<string, string> = catalogoIbge

test('a visão traz a descrição oficial de cada CNAE', () => {
  const cameras = categoriasBanco().find(categoria => categoria.id === 'cameras')!
  expect(cameras.cnaes.find(cnae => cnae.codigo === '4321500')!.descricao).toBe(ibge['4321500'])
})

test('o Google recusa entrada por categoria', () => {
  expect(prepararContextoAssistente({ produto: { categoria: 'cameras' }, tipo: 'lojas' }, 'google')).toMatchObject({ ok: false })
})
