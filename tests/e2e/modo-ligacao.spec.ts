import { expect, test, type Page } from '@playwright/test'
import { comAdmin } from '../../src/server/db/admin'
import { exigirAdminLocal } from './ambiente'
import { MODO_LIGACAO, MODO_LIGACAO_EMAIL, NICHO_MODO_LIGACAO } from './dados-modo-ligacao'

async function sql(texto: string, valores: unknown[] = []) {
  const url = process.env.DATABASE_URL_ADMIN!
  exigirAdminLocal(url)
  return comAdmin(url, c => c.query(texto, valores))
}
async function entrar(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill(MODO_LIGACAO_EMAIL)
  await page.getByLabel('Senha', { exact: true }).fill('Senha-e2e-2026')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL('/meu-dia')
}
const { a, b, c, d } = MODO_LIGACAO
const localizar = '/fila/localizar?' + new URLSearchParams({ nicho: NICHO_MODO_LIGACAO, pagina: '1', pesquisado: '1' })
const modo = (semTelefone: 'pular' | 'incluir') => '/fila/ligacao?' + new URLSearchParams({ nicho: NICHO_MODO_LIGACAO, semTelefone })
const urlModo = (semTelefone: 'pular' | 'incluir') => new RegExp(modo(semTelefone).replace(/[?]/g, '\\?') + '$')
const empresa = (page: Page, nome: string) => page.getByRole('heading', { name: nome, exact: true })
const progresso = (page: Page, texto: string) => page.locator('header').getByText(texto, { exact: true })
const resultado = (page: Page, rotulo: string) => page.getByRole('radio', { name: new RegExp('^' + rotulo) })
const registrarEProxima = (page: Page) => page.getByRole('button', { name: 'Registrar e próxima', exact: true })
const fim = (page: Page) => page.getByRole('heading', { name: 'Você ligou para todas as empresas desta rodada', exact: true })
const contagem = (page: Page, rotulo: string) =>
  page.locator('dl > div').filter({ has: page.locator('dt').getByText(rotulo, { exact: true }) }).locator('dd')
const contatos = async (id: string) => (await sql('SELECT tipo FROM contato WHERE empresa_id=$1 ORDER BY criado_em', [id])).rows

async function abrirPainel(page: Page) {
  await page.goto(localizar)
  await page.getByRole('button', { name: 'Modo ligação', exact: true }).click()
  const painel = page.getByRole('dialog', { name: 'Começar modo ligação', exact: true })
  await expect(painel.getByLabel('Nicho')).toHaveValue(NICHO_MODO_LIGACAO)
  await expect(painel.getByLabel('Pular empresas sem telefone')).toBeChecked()
  return painel
}

// Uma jornada só, nesta ordem: cada passo parte do que o anterior gravou em A, B, C e D.
// Cada teste abre uma aba nova, então a rodada (sessionStorage) recomeça a cada um.
test.describe.serial('Modo ligação', () => {
  test('entra pela Localizar com os filtros e vê só A contatar', async ({ page }) => {
    await entrar(page)
    const painel = await abrirPainel(page)
    await expect(painel.getByText('3 empresas para ligar, as mais recentes primeiro.', { exact: true })).toBeVisible()
    await painel.getByRole('link', { name: 'Começar 3 ligações', exact: true }).click()

    await expect(page).toHaveURL(urlModo('pular'))
    await expect(empresa(page, a.nome)).toBeVisible()
    await expect(progresso(page, '0 de 3')).toBeVisible()
    await expect(page.getByText('A contatar', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Ligar', exact: true })).toHaveAttribute('href', 'tel:+5511987651301')
    await expect(page.getByRole('button', { name: 'Outro número (1)', exact: true })).toBeVisible()
    await expect(registrarEProxima(page)).toBeDisabled()
    await expect(page.getByText(d.nome)).toHaveCount(0)
    // Abrir e olhar não grava nada.
    expect(await contatos(a.id)).toEqual([])
  })

  test('Não atendeu mostra a próxima e pula a sem telefone', async ({ page }) => {
    await entrar(page)
    await page.goto(modo('pular'))
    await expect(empresa(page, a.nome)).toBeVisible()
    await expect(progresso(page, '0 de 3')).toBeVisible()
    await resultado(page, 'Não atendeu').check()
    await registrarEProxima(page).click()

    // B não tem telefone: conta como pulada sem telefone e a tela vai direto para C.
    await expect(empresa(page, c.nome)).toBeVisible()
    await expect(empresa(page, c.nome)).toBeFocused()
    await expect(progresso(page, '2 de 3')).toBeVisible()
    await expect(empresa(page, a.nome)).toHaveCount(0)
    await expect(empresa(page, b.nome)).toHaveCount(0)
    await expect(page.getByText(d.nome)).toHaveCount(0)
    await expect(registrarEProxima(page)).toBeDisabled()
    expect(await contatos(a.id)).toEqual([{ tipo: 'nao_atendeu' }])
    expect(await contatos(b.id)).toEqual([])
  })

  test('Tem interesse mostra o aviso de Funil', async ({ page }) => {
    await entrar(page)
    await page.goto(modo('pular'))
    // A já foi registrada e saiu de A contatar: a rodada nova tem B e C, e B conta como sem telefone.
    await expect(empresa(page, c.nome)).toBeVisible()
    await expect(progresso(page, '1 de 2')).toBeVisible()
    await resultado(page, 'Tem interesse').check()
    await registrarEProxima(page).click()

    await expect(fim(page)).toBeVisible()
    const [negociacao] = (await sql('SELECT id FROM negociacao WHERE empresa_id=$1 AND encerrada_em IS NULL', [c.id])).rows
    const aviso = page.getByRole('status').filter({ hasText: `${c.nome} foi para o Funil.` })
    await expect(aviso.getByRole('link', { name: 'Abrir', exact: true })).toHaveAttribute('href', '/funil?negociacao=' + negociacao.id)
    await expect(progresso(page, '2 de 2')).toBeVisible()
    await expect(contagem(page, 'Registradas')).toHaveText('1')
    await expect(contagem(page, 'Puladas')).toHaveText('0')
    await expect(contagem(page, 'Puladas sem telefone')).toHaveText('1')
    // Sem puladas, não há o que recomeçar.
    await expect(page.getByRole('button', { name: 'Recomeçar com as puladas', exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Voltar para Localizar', exact: true }))
      .toHaveAttribute('href', '/fila/localizar?' + new URLSearchParams({ nicho: NICHO_MODO_LIGACAO, pagina: '1' }))
    expect(await contatos(c.id)).toEqual([{ tipo: 'interessado' }])
  })

  test('Pular e fim da rodada com Recomeçar com as puladas', async ({ page }) => {
    await entrar(page)
    const painel = await abrirPainel(page)
    // Só B segue A contatar, e só entra com as sem telefone incluídas.
    await expect(painel.getByText('1 empresas para ligar, as mais recentes primeiro.', { exact: true })).toBeVisible()
    await painel.getByLabel('Pular empresas sem telefone').uncheck()
    await painel.getByRole('link', { name: 'Começar 1 ligações', exact: true }).click()

    await expect(page).toHaveURL(urlModo('incluir'))
    await expect(empresa(page, b.nome)).toBeVisible()
    await expect(page.getByText('Sem telefone cadastrado', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Ligar', exact: true })).toHaveCount(0)
    await expect(progresso(page, '0 de 1')).toBeVisible()
    await page.getByRole('button', { name: 'Pular esta empresa', exact: true }).click()

    await expect(fim(page)).toBeVisible()
    await expect(fim(page)).toBeFocused()
    await expect(progresso(page, '1 de 1')).toBeVisible()
    await expect(contagem(page, 'Registradas')).toHaveText('0')
    await expect(contagem(page, 'Puladas')).toHaveText('1')
    await expect(contagem(page, 'Puladas sem telefone')).toHaveText('0')
    await page.getByRole('button', { name: 'Recomeçar com as puladas', exact: true }).click()

    await expect(empresa(page, b.nome)).toBeVisible()
    await expect(progresso(page, '0 de 1')).toBeVisible()
    // Pular não grava nada: B continua A contatar.
    expect(await contatos(b.id)).toEqual([])
    expect((await sql('SELECT iniciada_em FROM empresa_vinculo WHERE empresa_id=$1', [b.id])).rows).toEqual([{ iniciada_em: null }])
  })

  test('A registrada não volta ao começar de novo com os mesmos filtros', async ({ page }) => {
    await entrar(page)
    const painel = await abrirPainel(page)
    await expect(painel.getByText('1 empresas para ligar, as mais recentes primeiro.', { exact: true })).toBeVisible()
    await painel.getByRole('link', { name: 'Começar 1 ligações', exact: true }).click()

    await expect(page).toHaveURL(urlModo('pular'))
    // A e C foram registradas; B, sem telefone, é pulada sozinha. A rodada termina sem mostrar ninguém.
    await expect(fim(page)).toBeVisible()
    await expect(progresso(page, '1 de 1')).toBeVisible()
    await expect(contagem(page, 'Registradas')).toHaveText('0')
    await expect(contagem(page, 'Puladas sem telefone')).toHaveText('1')
    for (const nome of [a.nome, b.nome, c.nome, d.nome]) await expect(empresa(page, nome)).toHaveCount(0)
    expect(await contatos(a.id)).toEqual([{ tipo: 'nao_atendeu' }])
  })
})
