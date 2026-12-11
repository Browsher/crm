import { expect, test, type Page } from '@playwright/test'
import { comAdmin } from '../../src/server/db/admin'
import { exigirAdminLocal } from './ambiente'
import { textoDoMotivo } from '../../src/features/contato/mensagens'
import { CNAE_LIGACAO, CNAE_LIGACAO_MUDOU, LIGACAO, LIGACAO_CLIENTE, LIGACAO_MUDOU } from './dados-ligacao-rapida'

async function sql(texto: string, valores: unknown[] = []) {
  const url = process.env.DATABASE_URL_ADMIN!
  exigirAdminLocal(url)
  return comAdmin(url, c => c.query(texto, valores))
}
async function entrar(page: Page) {
  await page.goto('/login')
  await page.getByLabel('E-mail').fill('ligacaoe2e@teste.local')
  await page.getByLabel('Senha', { exact: true }).fill('Senha-e2e-2026')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page).toHaveURL('/meu-dia')
}
const consulta = (cnae: string) => '/fila/localizar?' + new URLSearchParams({ cnae, pagina: '1', pesquisado: '1' })
const lista = (cnae: string) => new RegExp('/fila/localizar\\?' + new URLSearchParams({ cnae, pagina: '1', pesquisado: '1' }) + '$')
const urlPainel = (id: string) => new RegExp('/fila/localizar/atendimento/' + id + '\\?')
const item = (page: Page, nome: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: nome, exact: true }) })
// includeHidden: com o painel aberto, o Radix esconde a lista do leitor de tela (aria-hidden), mas ela segue na página.
const card = (page: Page, nome: string) => page.locator('[data-slot=card]').filter({ has: page.getByRole('heading', { name: nome, exact: true, includeHidden: true }) })
const painel = (page: Page, nome: string) => page.getByRole('dialog', { name: nome, exact: true })
const paineis = (page: Page) => page.locator('[data-painel-lateral]:visible')
const nomes = (page: Page) => page.getByRole('region', { name: 'Todas as minhas empresas', exact: true }).locator('[data-slot=card] h3')

// Uma jornada só, nesta ordem: cada passo parte de onde o anterior deixou a página A, B, C, D.
test.describe.serial('Registrar e próxima na Localizar empresas', () => {
  test('Registrar e próxima salva, pula o que não é atendimento e abre a seguinte', async ({ page }) => {
    await entrar(page)
    await page.goto(consulta(CNAE_LIGACAO))
    await expect(nomes(page)).toHaveText([LIGACAO.a.nome, LIGACAO.b.nome, LIGACAO.c.nome, LIGACAO.d.nome])
    const a = card(page, LIGACAO.a.nome)
    await expect(a.getByRole('link', { name: 'Ligar para (11) 98765-1201', exact: true })).toHaveAttribute('href', 'tel:+5511987651201')
    await expect(a.getByRole('link', { name: 'WhatsApp para (11) 98765-1201', exact: true })).toHaveAttribute('href', 'https://wa.me/5511987651201')
    await expect(a.getByRole('button', { name: /^mais \d/ })).toHaveCount(0)
    await expect(a.getByRole('link', { name: 'Ligar para (11) 3333-0001', exact: true })).toHaveAttribute('href', 'tel:+551133330001')
    await a.getByRole('button', { name: 'Iniciar atendimento', exact: true }).click()

    const painelA = painel(page, LIGACAO.a.nome)
    await expect(page).toHaveURL(urlPainel(LIGACAO.a.id))
    await expect(painelA.getByRole('link', { name: 'Ligar para (11) 3333-0001', exact: true })).toBeVisible()
    const registrarEProxima = painelA.getByRole('button', { name: 'Registrar e próxima', exact: true })
    await expect(registrarEProxima).toBeDisabled()
    await expect(painelA.getByRole('button', { name: 'Registrar', exact: true })).toBeDisabled()
    await expect(painelA.getByText('Escolha o que aconteceu', { exact: true })).toBeVisible()
    await painelA.getByLabel('Liguei, não falei com ninguém', { exact: true }).check()
    const nota = 'Tentativa na ligação rápida A'
    await painelA.getByLabel('Nota', { exact: true }).fill(nota)
    await expect(registrarEProxima).toBeEnabled()
    await registrarEProxima.click()

    // router.replace volta à lista e fecha o slot interceptado; a lista inicia C (B está no Funil).
    const painelC = painel(page, LIGACAO.c.nome)
    await expect(painelC.getByRole('heading', { name: LIGACAO.c.nome, exact: true })).toBeVisible()
    await expect(page).toHaveURL(urlPainel(LIGACAO.c.id))
    await expect(painelA).toHaveCount(0)
    await expect(paineis(page)).toHaveCount(1)
    await expect(painelC.getByLabel('Nota', { exact: true })).toHaveValue('')
    await expect(painelC.getByRole('button', { name: 'Registrar e próxima', exact: true })).toBeDisabled()
    await expect(card(page, LIGACAO.c.nome)).toContainText('Em atendimento')
    await expect(card(page, LIGACAO.b.nome).getByRole('button', { name: 'Abrir no funil', exact: true, includeHidden: true })).toHaveCount(1)

    expect((await sql('SELECT tipo,nota FROM contato WHERE empresa_id=$1', [LIGACAO.a.id])).rows).toEqual([{ tipo: 'nao_atendeu', nota }])
    // O pedido de próxima é consumido uma vez: C começou uma vez só, B e D não começaram.
    expect((await sql('SELECT operacao FROM empresa_atendimento_operacao WHERE empresa_id=$1', [LIGACAO.c.id])).rows).toEqual([{ operacao: 'iniciar' }])
    expect((await sql('SELECT empresa_id FROM empresa_atendimento_operacao WHERE empresa_id=ANY($1::uuid[])', [[LIGACAO.b.id, LIGACAO.d.id]])).rowCount).toBe(0)
    expect((await sql('SELECT iniciada_em IS NOT NULL iniciada FROM empresa_vinculo WHERE empresa_id=$1', [LIGACAO.c.id])).rows).toEqual([{ iniciada: true }])

    await page.goto('/fila/atendimento/' + LIGACAO.a.id)
    const historico = page.getByRole('region', { name: 'Histórico comercial', exact: true })
    await historico.getByRole('button', { name: 'Expandir todos', exact: true }).click()
    await expect(historico.getByText(nota, { exact: true })).toBeVisible()
  })

  test('resultado que leva ao Funil mostra o aviso com link e segue', async ({ page }) => {
    await entrar(page)
    await page.goto(consulta(CNAE_LIGACAO))
    await card(page, LIGACAO.c.nome).getByRole('button', { name: 'Continuar atendimento', exact: true }).click()
    const painelC = painel(page, LIGACAO.c.nome)
    await expect(page).toHaveURL(urlPainel(LIGACAO.c.id))
    await painelC.getByLabel('Falei, pediu para ligar em outro momento', { exact: true }).check()
    await painelC.getByLabel('Nota', { exact: true }).fill('C pediu retorno')
    await painelC.getByLabel('Próximo passo', { exact: true }).fill('Ligar para C de novo')
    await painelC.getByLabel('Data do próximo passo', { exact: true }).fill('2030-01-02')
    await painelC.getByRole('button', { name: 'Registrar e próxima', exact: true }).click()

    const painelD = painel(page, LIGACAO.d.nome)
    await expect(painelD.getByRole('heading', { name: LIGACAO.d.nome, exact: true })).toBeVisible()
    await expect(page).toHaveURL(urlPainel(LIGACAO.d.id))
    await expect(painelC).toHaveCount(0)
    await expect(paineis(page)).toHaveCount(1)
    const negociacao = (await sql('SELECT id FROM negociacao WHERE empresa_id=$1 AND encerrada_em IS NULL', [LIGACAO.c.id])).rows
    expect(negociacao).toHaveLength(1)
    const aviso = painelD.getByRole('status').filter({ hasText: `${LIGACAO.c.nome} foi para o Funil.` })
    await expect(aviso.getByRole('link', { name: 'Abrir', exact: true })).toHaveAttribute('href', '/funil?negociacao=' + negociacao[0].id)
    // A lista sob o painel voltou com dados novos: C saiu da Prospecção para o Funil.
    await expect(card(page, LIGACAO.c.nome).getByRole('button', { name: 'Abrir no funil', exact: true, includeHidden: true })).toHaveCount(1)
    expect((await sql('SELECT tipo FROM contato WHERE empresa_id=$1', [LIGACAO.c.id])).rows).toEqual([{ tipo: 'retornar_depois' }])
  })

  test('no fim da página, Continuar relê a mesma página', async ({ page }) => {
    await entrar(page)
    await page.goto(consulta(CNAE_LIGACAO))
    await card(page, LIGACAO.d.nome).getByRole('button', { name: 'Continuar atendimento', exact: true }).click()
    const painelD = painel(page, LIGACAO.d.nome)
    await expect(page).toHaveURL(urlPainel(LIGACAO.d.id))
    // O aviso do Funil apareceu uma vez, na abertura anterior; não volta.
    // Só confere a ausência depois que o formulário de D já está na tela.
    const ligueiD = painelD.getByLabel('Liguei, não falei com ninguém', { exact: true })
    await expect(painelD.getByRole('heading', { name: LIGACAO.d.nome, exact: true })).toBeVisible()
    await expect(ligueiD).toBeVisible()
    await expect(painelD.getByText(`${LIGACAO.c.nome} foi para o Funil.`)).toHaveCount(0)
    await ligueiD.check()
    await painelD.getByRole('button', { name: 'Registrar e próxima', exact: true }).click()

    await expect(page).toHaveURL(lista(CNAE_LIGACAO))
    await expect(painelD).toHaveCount(0)
    await expect(paineis(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Fim desta página', exact: true })).toBeVisible()
    const continuar = page.getByRole('button', { name: 'Continuar', exact: true })
    // O foco chega depois que o Radix devolve o foco do painel fechado.
    await expect(continuar).toBeFocused()
    // E fica nele: nenhuma devolução de foco atrasada o leva de volta a um card.
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Continuar')
    expect((await sql('SELECT tipo FROM contato WHERE empresa_id=$1', [LIGACAO.d.id])).rows).toEqual([{ tipo: 'nao_atendeu' }])

    // Mudança feita depois do fim da página: só aparece se Continuar reler a página.
    await sql("UPDATE empresa SET nome_fantasia='Ligação Rápida D relida' WHERE id=$1", [LIGACAO.d.id])
    await continuar.click()
    await expect(page.getByRole('heading', { name: 'Fim desta página', exact: true })).toHaveCount(0)
    await expect(nomes(page)).toHaveText([LIGACAO.a.nome, LIGACAO.b.nome, LIGACAO.c.nome, 'Ligação Rápida D relida'])
    await expect(page).toHaveURL(lista(CNAE_LIGACAO))
    await expect(page.getByRole('navigation', { name: 'Páginas das minhas empresas' })).toHaveCount(0)
  })
})

test('a próxima que deixou de ser atendimento não começa e o card dela avisa', async ({ page }) => {
  await entrar(page)
  await page.goto(consulta(CNAE_LIGACAO_MUDOU))
  await card(page, LIGACAO_MUDOU.e.nome).getByRole('button', { name: 'Continuar atendimento', exact: true }).click()
  const painelE = painel(page, LIGACAO_MUDOU.e.nome)
  await expect(page).toHaveURL(urlPainel(LIGACAO_MUDOU.e.id))
  await painelE.getByLabel('Liguei, não falei com ninguém', { exact: true }).check()
  // Entre abrir o painel e clicar, F foi para o Funil em outra sessão.
  const [eu] = (await sql("SELECT id FROM usuario WHERE email='ligacaoe2e@teste.local'")).rows
  await sql("INSERT INTO negociacao(empresa_id,vendedor_id,etapa) VALUES($1,$2,'primeiro_contato')", [LIGACAO_MUDOU.f.id, eu.id])
  await painelE.getByRole('button', { name: 'Registrar e próxima', exact: true }).click()

  await expect(page).toHaveURL(lista(CNAE_LIGACAO_MUDOU))
  await expect(paineis(page)).toHaveCount(0)
  // O card mostra o erro que o clique no Iniciar vencido traria; a lista não repete o aviso de quem saiu da página.
  await expect(item(page, LIGACAO_MUDOU.f.nome).getByRole('alert')).toHaveText(textoDoMotivo('desatualizada'))
  await expect(page.getByText('Esta empresa não está mais disponível para atendimento.', { exact: true })).toHaveCount(0)
  await expect(card(page, LIGACAO_MUDOU.f.nome).getByRole('button', { name: 'Abrir no funil', exact: true, includeHidden: true })).toHaveCount(1)
  expect((await sql('SELECT tipo FROM contato WHERE empresa_id=$1', [LIGACAO_MUDOU.e.id])).rows).toEqual([{ tipo: 'nao_atendeu' }])
  expect((await sql('SELECT empresa_id FROM empresa_atendimento_operacao WHERE empresa_id=$1', [LIGACAO_MUDOU.f.id])).rowCount).toBe(0)
})

test('o número aparece no Meu dia e na Carteira com Ligar e WhatsApp', async ({ page }) => {
  const cliente = LIGACAO_CLIENTE
  const [{ data }] = (await sql("SELECT to_char(criado_em AT TIME ZONE 'America/Sao_Paulo','DD/MM') data FROM contato WHERE empresa_id=$1", [cliente.id])).rows
  await page.setViewportSize({ width: 1440, height: 900 })
  await entrar(page)
  const meuDia = page.getByTestId('lista-meu-dia').getByRole('listitem').filter({ has: page.locator('strong', { hasText: cliente.nome }) })
  // O Meu dia mostra um número com Ligar, WhatsApp e Copiar escritos; os outros ficam em "mais N".
  await expect(meuDia.locator('a[href^="tel:+55"]')).toHaveAttribute('href', 'tel:+5511987651207')
  await expect(meuDia.locator('a[href^="https://wa.me/55"]')).toHaveAttribute('href', 'https://wa.me/5511987651207')
  await expect(meuDia.locator('a[href^="tel:+55"]')).toHaveText('Ligar')
  await expect(meuDia.getByRole('button', { name: 'Copiar (11) 98765-1207', exact: true })).toBeVisible()
  await expect(meuDia.getByText('Contato: ' + cliente.contato, { exact: true })).toBeVisible()
  await expect(meuDia.getByText(`${data}: ${cliente.nota}`, { exact: true })).toBeVisible()
  await expect(meuDia.getByRole('button', { name: 'mais 1 número', exact: true })).toBeVisible()
  await expect(meuDia.getByText('Ligar para fechar o pedido', { exact: true })).toBeVisible()
  // O card tem trilhas novas para os telefones e a nota: a imagem fica para conferir de olho.
  await meuDia.screenshot({ path: 'test-results/ligacao-rapida-meu-dia-card-1440.png' })
  await page.screenshot({ path: 'test-results/ligacao-rapida-meu-dia-1440.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await meuDia.screenshot({ path: 'test-results/ligacao-rapida-meu-dia-card-390.png' })
  await page.setViewportSize({ width: 1440, height: 900 })

  await page.goto('/carteira')
  const carteira = page.getByRole('region', { name: 'Clientes', exact: true }).getByRole('article').filter({ hasText: cliente.nome })
  await expect(carteira.locator('a[href^="tel:+55"]')).toHaveCount(2)
  await expect(carteira.locator('a[href="tel:+5511987651207"]')).toBeVisible()
  await expect(carteira.locator('a[href="https://wa.me/5511987651207"]')).toHaveAttribute('target', '_blank')
  await expect(carteira.getByText('Contato: ' + cliente.contato, { exact: true })).toBeVisible()
  await expect(carteira.getByText('Contato principal')).toHaveCount(0)
})
