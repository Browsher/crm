import { beforeEach, expect, test, vi } from 'vitest'
const m = vi.hoisted(() => ({ exigir: vi.fn(), ler: vi.fn(), historico: vi.fn() }))
vi.mock('@/src/server/autenticacao/guarda', () => ({ exigir: m.exigir }))
vi.mock('@/src/server/prospeccao-pessoal', () => ({ lerEmpresasPessoais: m.ler }))
vi.mock('@/src/features/contato/historico', () => ({ lerHistorico: m.historico }))
import { lerHistoricoLigacaoAcao, lerPaginaLigacaoAcao } from './acoes'

const ID = '11111111-1111-1111-1111-111111111111'
beforeEach(() => { vi.clearAllMocks(); m.exigir.mockResolvedValue({ usuarioId: 'eu' }) })

test('lerPaginaLigacaoAcao força disponível e descarta linhas sem id ou versão', async () => {
  m.ler.mockResolvedValue({ ok: true, dados: { total: 4, nichos: [], bairros: [], empresas: [
    { id: 'a', versao: 2, nome: 'A' }, { id: null, versao: 1, nome: 'B' }, { id: 'c', versao: null, nome: 'C' }, { id: 'd', versao: 1, nome: 'D' },
  ] } })
  const r = await lerPaginaLigacaoAcao({ nicho: 'Restaurantes', disponibilidade: 'comigo' }, 2)
  expect(m.exigir).toHaveBeenCalledWith('vendedor')
  expect(m.ler).toHaveBeenCalledWith('eu', { nicho: 'Restaurantes', disponibilidade: 'disponivel', pagina: '2' })
  expect(r).toEqual({ ok: true, total: 4, empresas: [{ id: 'a', versao: 2, nome: 'A' }, { id: 'd', versao: 1, nome: 'D' }] })
})

test('lerPaginaLigacaoAcao recusa filtro ou página inválidos sem consultar', async () => {
  expect(await lerPaginaLigacaoAcao({ cnpj: 'abc' }, 1)).toMatchObject({ ok: false })
  expect(await lerPaginaLigacaoAcao({}, 0)).toMatchObject({ ok: false })
  expect(await lerPaginaLigacaoAcao({}, 1.5)).toMatchObject({ ok: false })
  expect(m.ler).not.toHaveBeenCalled()
})

test('lerPaginaLigacaoAcao devolve erro quando a leitura falha', async () => {
  m.ler.mockResolvedValueOnce({ ok: false, motivo: 'sem_permissao' })
  expect(await lerPaginaLigacaoAcao({}, 1)).toMatchObject({ ok: false, erro: expect.any(String) })
  m.ler.mockRejectedValueOnce(new Error('rede'))
  expect(await lerPaginaLigacaoAcao({}, 1)).toMatchObject({ ok: false, erro: expect.any(String) })
})

test('sem sessão, nenhuma action lê nada', async () => {
  m.exigir.mockRejectedValue(new Error('NEXT_REDIRECT'))
  await expect(lerPaginaLigacaoAcao({}, 1)).rejects.toThrow('NEXT_REDIRECT')
  await expect(lerHistoricoLigacaoAcao(ID)).rejects.toThrow('NEXT_REDIRECT')
  expect(m.ler).not.toHaveBeenCalled(); expect(m.historico).not.toHaveBeenCalled()
})

test('lerHistoricoLigacaoAcao lê com a identidade da sessão', async () => {
  m.historico.mockResolvedValue({ ok: true, contatos: [{ id: 'c1' }] })
  expect(await lerHistoricoLigacaoAcao(ID)).toEqual({ ok: true, contatos: [{ id: 'c1' }] })
  expect(m.exigir).toHaveBeenCalledWith('vendedor')
  expect(m.historico).toHaveBeenCalledWith('eu', ID)
})

test('lerHistoricoLigacaoAcao responde ok:false para id inválido, recusa ou falha', async () => {
  expect(await lerHistoricoLigacaoAcao('../x')).toEqual({ ok: false })
  expect(m.historico).not.toHaveBeenCalled()
  m.historico.mockResolvedValueOnce({ ok: false, motivo: 'sem_permissao' })
  expect(await lerHistoricoLigacaoAcao(ID)).toEqual({ ok: false })
  m.historico.mockRejectedValueOnce(new Error('rede'))
  expect(await lerHistoricoLigacaoAcao(ID)).toEqual({ ok: false })
})
