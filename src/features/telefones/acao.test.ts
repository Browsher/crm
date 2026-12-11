import { beforeEach, expect, test, vi } from 'vitest'
const marcar = vi.hoisted(() => vi.fn())
const desmarcar = vi.hoisted(() => vi.fn())
const revalidar = vi.hoisted(() => vi.fn())
const exigir = vi.hoisted(() => vi.fn())
vi.mock('next/cache', () => ({ revalidatePath: revalidar }))
vi.mock('../../server/autenticacao/guarda', () => ({ exigir }))
vi.mock('../../server/telefones/marcacao', () => ({ marcarTelefone: marcar, desmarcarTelefone: desmarcar }))
import { desmarcarTelefoneAcao, marcarTelefoneAcao } from './acao'

const EMPRESA = '00000000-0000-4000-8000-000000000001'
beforeEach(() => { vi.clearAllMocks(); exigir.mockResolvedValue({ usuarioId: 'eu' }) })

test('marcar exige usuário logado, repassa o resultado e revalida as telas da empresa', async () => {
  marcar.mockResolvedValue({ ok: true, alterada: true })
  expect(await marcarTelefoneAcao(EMPRESA, '11977776666', 'nao_existe')).toEqual({ ok: true, alterada: true })
  expect(exigir).toHaveBeenCalledWith('usuario')
  expect(marcar).toHaveBeenCalledWith('eu', EMPRESA, '11977776666', 'nao_existe')
  expect(revalidar).toHaveBeenCalledWith('/fila/atendimento/' + EMPRESA)
  expect(revalidar).toHaveBeenCalledWith('/meu-dia')
})

test('telefone com máscara chega ao repositório só com dígitos', async () => {
  desmarcar.mockResolvedValue({ ok: true, alterada: false })
  await desmarcarTelefoneAcao(EMPRESA, '(11) 97777-6666')
  expect(desmarcar).toHaveBeenCalledWith('eu', EMPRESA, '11977776666')
})

test('recusa não revalida nada', async () => {
  marcar.mockResolvedValue({ ok: false, motivo: 'sem_permissao' })
  expect(await marcarTelefoneAcao(EMPRESA, '11977776666', 'outra_empresa')).toEqual({ ok: false, motivo: 'sem_permissao' })
  expect(revalidar).not.toHaveBeenCalled()
})
