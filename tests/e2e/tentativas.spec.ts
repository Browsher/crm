import { expect, test, type Page } from '@playwright/test'
import { comAdmin } from '../../src/server/db/admin'
import { exigirAdminLocal } from './ambiente'
import { CNAE_TENTATIVAS, TENTATIVAS } from './dados-tentativas'

async function sql(texto: string, valores: unknown[] = []) {
  const url = process.env.DATABASE_URL_ADMIN!
  exigirAdminLocal(url)
  return comAdmin(url, c => c.query(texto, valores))
}
async function entrar(page: Page) {
  // Ligar e WhatsApp não saem da página: o onClick do React roda, o navegador não navega.
  await page.addInitScript(() => document.addEventListener('click', evento => {
    const link = (evento.target as Element | null)?.closest?.('a[href^="tel:"], a[href^="https://wa.me/"]')
    if (link) evento.preventDefault()
  }, true))
  await page.goto('/login')
  await page.getByLabel('E-mail').fill('tentativase2e@teste.local')
  await page.getByLabel('Senha', { exact: true }).fill('Senha-e2e-2026')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL('/meu-dia')
}
const consulta = '/fila/localizar?' + new URLSearchParams({ cnae: CNAE_TENTATIVAS, pagina: '1', pesquisado: '1' })
const card = (page: Page, nome: string) => page.locator('[data-slot=card]').filter({ has: page.getByRole('heading', { name: nome, exact: true, includeHidden: true }) })
const painel = (page: Page, nome: string) => page.getByRole('dialog', { name: nome, exact: true })
const itemMeuDia = (page: Page, nome: string) => page.getByTestId('lista-meu-dia').getByRole('listitem').filter({ has: page.locator('strong', { hasText: nome }) })
const formatar = (n: string) => `(${n.slice(0, 2)}) ${n.slice(2, n.length - 4)}-${n.slice(-4)}`
async function abrirPainel(page: Page, nome: string) {
  await page.goto(consulta)
  const botao = card(page, nome).getByRole('button', { name: /^(Iniciar|Continuar) atendimento$/ })
  await botao.click()
  const p = painel(page, nome)
  await expect(p.getByRole('heading', { name: nome, exact: true })).toBeVisible()
  return p
}
async function historico(page: Page, id: string) {
  await page.goto('/fila/atendimento/' + id)
  const regiao = page.getByRole('region', { name: 'Histórico comercial', exact: true })
  await expect(regiao).toBeVisible()
  return regiao
}
const hojeSP = async () => (await sql("SELECT to_char(now() AT TIME ZONE 'America/Sao_Paulo','DD/MM') d")).rows[0].d as string

test('WhatsApp no segundo número vira "mandei mensagem" com o número, conta a tentativa e volta no Meu dia', async ({ page }) => {
  const e = TENTATIVAS.mensagem
  await entrar(page)
  const p = await abrirPainel(page, e.nome)
  await p.getByRole('link', { name: `WhatsApp para ${formatar(e.segundo)}`, exact: true }).click()
  await expect(p.getByLabel('Número usado')).toHaveValue(e.segundo)
  await p.getByLabel('Mandei mensagem no WhatsApp', { exact: true }).check()
  await expect(p.getByText('· WhatsApp', { exact: true })).toBeVisible()
  await expect(p.getByText(/^Sem data, volta no seu Meu dia em \d\d\/\d\d para tentar de novo\.$/)).toBeVisible()
  await p.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect.poll(async () => (await sql('SELECT tipo,telefone,canal FROM contato WHERE empresa_id=$1', [e.id])).rows)
    .toEqual([{ tipo: 'mensagem_enviada', telefone: e.segundo, canal: 'whatsapp' }])
  // O painel fica aberto com a confirmação e relê a empresa: contador e situação do número já mudam.
  await expect(p.getByText('Atendimento registrado.', { exact: true })).toBeVisible()
  await expect(p).toContainText('1 tentativa')
  await expect(p.getByText(`1× sem resposta · última ${await hojeSP()}`, { exact: true })).toBeVisible()

  await page.goto(consulta)
  await expect(card(page, e.nome)).toContainText('1 tentativa')
  const h = await historico(page, e.id)
  await expect(h.getByText(`Mandei mensagem no WhatsApp · ${formatar(e.segundo)}`, { exact: true })).toBeVisible()

  await page.goto('/meu-dia')
  const item = itemMeuDia(page, e.nome)
  await expect(item.getByText('Tentar de novo', { exact: true })).toBeVisible()
  await expect(item.getByText(`Mandei mensagem em ${await hojeSP()}`, { exact: true })).toBeVisible()
})

test('marcar "não existe" risca o número, vai ao histórico e Desfazer devolve', async ({ page }) => {
  const e = TENTATIVAS.riscar
  const numero = formatar(e.principal)
  await entrar(page)
  const p = await abrirPainel(page, e.nome)
  await p.getByRole('button', { name: `Marcar número ${numero}`, exact: true }).click()
  await p.getByRole('button', { name: 'Não existe', exact: true }).click()
  await expect(p.getByRole('link', { name: `Ligar para ${numero}`, exact: true })).toHaveCount(0)
  const riscado = p.locator('li').filter({ has: page.locator('s', { hasText: numero }) })
  await expect(riscado).toContainText('Não existe')
  // O riscado fica por último na lista.
  await expect(p.locator('li').last()).toContainText(numero)
  await expect.poll(async () => (await sql('SELECT acao,motivo FROM telefone_marcacao WHERE empresa_id=$1', [e.id])).rows).toEqual([{ acao: 'marcou', motivo: 'nao_existe' }])

  await riscado.getByRole('button', { name: `Desfazer marcação de ${numero}`, exact: true }).click()
  await expect(p.getByRole('link', { name: `Ligar para ${numero}`, exact: true })).toBeVisible()

  const h = await historico(page, e.id)
  await expect(h.getByText(`${numero} marcado como 'não existe'`, { exact: true })).toBeVisible()
  await expect(h.getByText(`${numero} voltou a valer`, { exact: true })).toBeVisible()
})

test('"não atendeu" antigo, sem agenda, aparece atrasado como tentar de novo', async ({ page }) => {
  await entrar(page)
  const item = itemMeuDia(page, TENTATIVAS.antiga.nome)
  await expect(item.getByText('Tentar de novo', { exact: true })).toBeVisible()
  await expect(item.getByText('Atrasado', { exact: true })).toBeVisible()
  await expect(item.getByText('Não atendeu em 20/11', { exact: true })).toBeVisible()
})

test('retorno combinado com hora aparece no Meu dia com a hora', async ({ page }) => {
  const e = TENTATIVAS.hora
  await entrar(page)
  const p = await abrirPainel(page, e.nome)
  await p.getByLabel('Falei, pediu para ligar em outro momento', { exact: true }).check()
  await p.getByLabel('Próximo passo', { exact: true }).fill('Ligar de novo')
  const hora = p.getByLabel('Hora do próximo passo', { exact: true })
  await expect(hora).toBeDisabled()
  await p.getByLabel('Data do próximo passo', { exact: true }).fill('2030-01-02')
  await hora.fill('15:00')
  await p.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect.poll(async () => (await sql("SELECT to_char(proximo_passo_hora,'HH24:MI') hora FROM contato WHERE empresa_id=$1", [e.id])).rows).toEqual([{ hora: '15:00' }])
  // "Pediu para ligar depois" leva a empresa ao Funil: esperar essa navegação terminar.
  await expect(page).toHaveURL(/\/funil\?negociacao=/)

  await page.goto('/meu-dia')
  const item = itemMeuDia(page, e.nome)
  await expect(item.getByText('Ligar de novo', { exact: true })).toBeVisible()
  await expect(item.getByText('02/01 às 15:00', { exact: true })).toBeVisible()
})
