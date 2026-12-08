// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { useDescarteEdicao } from './descarte-edicao'

const MARCA = '__crmEdicaoAdministrativa'
let root: ReturnType<typeof createRoot>
let host: HTMLDivElement
afterEach(async () => {
  vi.restoreAllMocks()
  if (root) await act(async () => root.unmount())
  host?.remove()
})

function Editor({ alterado }: { alterado: boolean }) {
  return useDescarteEdicao(alterado, false).confirmacao
}

async function renderizar(alterado: boolean) {
  await act(async () => root.render(<Editor alterado={alterado} />))
}

// No jsdom, history.back() dispara o popstate depois de dois setTimeout(0)
// (living/window/SessionHistory.js, traverseByDelta).
async function esperarPopstate() {
  await act(async () => {
    for (let i = 0; i < 2; i++) await new Promise<void>(resolve => setTimeout(resolve, 0))
  })
}

// O quadro de animação fica sob controle do teste, para escolher em que ponto
// da travessia ele roda. Com a máquina carregada essa ordem acontece sozinha.
function segurarQuadros() {
  const pendentes: FrameRequestCallback[] = []
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { pendentes.push(callback); return pendentes.length })
  return async () => act(async () => { for (const callback of pendentes.splice(0)) callback(performance.now()) })
}

test('quadro da primeira retirada não desliga a guarda enquanto a segunda espera o popstate', async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  const rodarQuadro = segurarQuadros()
  await renderizar(true)
  expect(typeof history.state?.[MARCA]).toBe('string')

  // Primeira retirada: o popstate chega e a continuação fica para o próximo quadro.
  await renderizar(false)
  await esperarPopstate()
  // Antes desse quadro, a pessoa volta a editar e desiste de novo. A segunda
  // retirada chama history.back() e fica esperando o próprio popstate.
  await renderizar(true)
  await renderizar(false)
  // O quadro da primeira continuação roda antes desse popstate.
  await rodarQuadro()
  await esperarPopstate()
  await rodarQuadro()

  await renderizar(true)
  expect(typeof history.state?.[MARCA]).toBe('string')
})
