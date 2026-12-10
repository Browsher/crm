import { abrirLeitura } from './paineis-ajuda'
import { expect, test, type Page } from '@playwright/test'
import { Client } from 'pg'
import { FUNIL_EMPRESA } from './dados-funil'
import { comBancoGrupos } from './dados-grupos'
const cartaoAurora=(page:Page)=>page.locator('[draggable]').filter({has:page.getByRole('heading',{name:'Funil Aurora',exact:true})})
test('Funil protege notas, conserva rascunho e registra primeira venda sem perder retorno',async({page},testInfo)=>{
  test.setTimeout(60_000)
  await page.goto('/login');await page.getByLabel('E-mail').fill('funile2e@teste.local');await page.getByLabel('Senha',{exact:true}).fill('Senha-e2e-2026');await page.getByRole('button',{name:'Entrar',exact:true}).click();await expect(page).toHaveURL('/meu-dia')
  await page.goto('/funil')
  await expect(page.getByRole('heading',{name:'Funil comercial'})).toBeVisible()
  await expect(page.getByRole('main')).not.toContainText('Funil Privado')
  await expect(page.getByRole('main').locator('input')).toHaveCount(0)
  const payloads: string[] = []
  const interceptar = async (rota: import('@playwright/test').Route) => {
    if(rota.request().method()!=='POST')return rota.continue()
    const resposta=await rota.fetch();payloads.push(await resposta.text());await rota.fulfill({response:resposta})
  }
  await page.route('**/funil*',interceptar)
  for(const tema of ['light','dark']){
    await page.getByRole('combobox',{name:'Tema do Funil'}).selectOption(tema)
    for(const width of [390,820,1280,1920]){
      await page.setViewportSize({width,height:844})
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      await page.screenshot({path:testInfo.outputPath(`funil-${tema}-${width}.png`),fullPage:true,animations:'disabled'})
      const cardVisual = cartaoAurora(page)
      await expect(cardVisual).toHaveCSS('border-radius','10px')
      expect((await cardVisual.boundingBox())!.height).toBeLessThan(270)
      await expect(cardVisual.getByRole('heading',{name:'Funil Aurora',exact:true})).toHaveCSS('font-size','15px')
      await expect(cardVisual.getByRole('heading',{name:'Funil Aurora',exact:true})).toHaveCSS('line-height','22px')
      await cardVisual.getByRole('button',{name:'Negociação',exact:true}).click()
      const modal=page.locator('[data-painel-lateral]');await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);await modal.getByRole('button',{name:'Histórico',exact:true}).click();await modal.getByRole('button',{name:'Expandir todos',exact:true}).click();await expect(modal.getByText('Nota própria Aurora',{exact:true})).toBeVisible();await expect(modal).not.toContainText('SEGREDO DO COLEGA');await expect(modal).not.toContainText('11977778888');await expect(modal).not.toContainText('97777-8888');await expect(modal.locator('a[href^="tel:"], a[href^="https://wa.me/"]')).toHaveCount(0)
      await expect(modal.getByRole('region',{name:'Histórico comercial',exact:true})).toBeVisible()
      const tituloModal=(await modal.getByRole('heading',{level:2}).boundingBox())!
      const fecharModal=(await modal.getByRole('button',{name:'Voltar',exact:true}).boundingBox())!
      if(width>=1121){const caixa=(await modal.boundingBox())!;expect(caixa.y).toBe(0);expect(caixa.height).toBe(844);expect(caixa.x+caixa.width).toBe(width)}
      expect(tituloModal.x+tituloModal.width<=fecharModal.x||tituloModal.y+tituloModal.height<=fecharModal.y).toBe(true)
      await page.screenshot({path:testInfo.outputPath(`funil-modal-${tema}-${width}.png`),animations:'disabled'})
      await page.keyboard.press('Escape');await expect(modal.getByRole('button',{name:'Atendimento e próximo passo',exact:true})).toBeVisible();await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);await expect(cartaoAurora(page).getByRole('button',{name:'Negociação',exact:true})).toBeFocused()
    }
  }
  await page.unroute('**/funil*',interceptar)
  expect(payloads).toHaveLength(8)
  for(const payload of payloads){expect(payload).not.toContain('SEGREDO DO COLEGA');expect(payload).not.toContain('11977778888')}
  const card=cartaoAurora(page)
  const primeiro=page.getByRole('region',{name:'Primeiro contato',exact:true})
  const negociacao=page.getByRole('region',{name:'Em negociação',exact:true})
  const proposta=page.getByRole('region',{name:'Proposta enviada',exact:true})
  await expect(card).toHaveAttribute('draggable','true')
  await card.dragTo(proposta)
  await expect(primeiro).toContainText('Funil Aurora')
  await card.dragTo(negociacao)
  await expect(negociacao).toContainText('Funil Aurora')
  await expect(page.getByRole('status')).toContainText('Etapa atualizada para Em negociação')
  await card.dragTo(primeiro)
  await expect(negociacao).toContainText('Funil Aurora')
  await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0)
  await page.setViewportSize({width:390,height:844})
  await expect(card).toHaveAttribute('draggable','false')
  await card.getByRole('button',{name:'Negociação',exact:true}).click()
  await expect(page.locator('[data-painel-lateral]').getByRole('combobox')).toHaveCount(0)
  await page.getByRole('button',{name:'Atendimento e próximo passo',exact:true}).click()
  const avancar=page.getByRole('button',{name:'Avançar para Proposta enviada',exact:true})
  await avancar.focus();await avancar.press('Enter')
  await expect(page.locator('[data-painel-lateral]')).toHaveCount(0)
  await expect(page.getByRole('region',{name:'Proposta enviada'})).toContainText('Funil Aurora')
  await card.getByRole('button',{name:'Negociação',exact:true}).click();await expect(page.getByRole('button',{name:/Avançar para/})).toHaveCount(0);await page.getByRole('button',{name:'Atendimento e próximo passo',exact:true}).click();await page.getByRole('button',{name:'Registrar atendimento',exact:true}).click();await expect(page.locator('[data-painel-lateral]').getByRole('link',{name:'Ligar para (11) 97777-8888',exact:true})).toHaveAttribute('href','tel:+5511977778888');await page.getByRole('button',{name:'Voltar',exact:true}).click()
  await abrirLeitura(page)
  const hojeEmSaoPaulo = await page.evaluate(() => new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date()))
  await page.getByRole('button',{name:'Registrar venda',exact:true}).click()
  await expect(page.getByLabel('Data da venda')).toHaveValue(hojeEmSaoPaulo)
  await page.getByRole('button',{name:'Cancelar',exact:true}).click()
  await expect(page.getByLabel('Data da venda')).toHaveCount(0)
  await expect(page.getByRole('dialog',{name:'Descartar alterações?',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Registrar venda',exact:true}).click()
  await expect(page.getByLabel('Data da venda')).toHaveValue(hojeEmSaoPaulo)
  await page.getByLabel('Valor em reais').fill('123,45')
  await page.keyboard.press('Escape');await expect(page.getByText('Descartar alterações?')).toBeVisible();await page.getByRole('button',{name:'Continuar editando',exact:true}).click();await expect(page.getByLabel('Valor em reais')).toHaveValue('123,45')
  await page.evaluate(()=>history.back());await expect(page.getByText('Descartar alterações?')).toBeVisible();await page.getByRole('button',{name:'Continuar editando',exact:true}).click()
  await page.setViewportSize({width:1440,height:844})
  await page.getByRole('navigation',{name:'Navegação do CRM'}).getByRole('link',{name:'Carteira',exact:true}).click()
  const descarte=page.getByRole('dialog',{name:'Descartar alterações?',exact:true})
  await expect(descarte).toBeVisible()
  await descarte.getByRole('button',{name:'Continuar editando',exact:true}).click()
  await expect(page).toHaveURL('/funil')
  await expect(page.getByLabel('Valor em reais')).toHaveValue('123,45')
  await page.getByLabel('Data da venda').fill('2026-01-01');await page.getByRole('button',{name:'Conferir venda'}).click();await page.getByRole('button',{name:'Confirmar venda',exact:true}).click()
  await expect(page).toHaveURL(`/carteira/${FUNIL_EMPRESA}?venda=registrada`)
  const ficha=page.locator('[data-painel-lateral]')
  await expect(ficha.getByRole('status')).toContainText('Venda registrada. Confira o histórico')
  await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0);await expect(cartaoAurora(page)).toHaveCount(0)
  await page.goto('/carteira');await expect(page.getByRole('main')).toContainText('Funil Aurora')
  await page.goto(`/carteira/${FUNIL_EMPRESA}`)
  await ficha.getByRole('button',{name:'Histórico',exact:true}).click();await ficha.getByRole('button',{name:'Expandir todos',exact:true}).click();await expect(ficha).toContainText('Venda registrada')
  await expect(ficha).toContainText('123,45')
  await ficha.getByRole('button',{name:'Registrar venda',exact:true}).click()
  await expect(page.getByLabel('Data da venda')).toHaveValue('')
  await page.getByLabel('Valor em reais').fill('250,50')
  await page.getByLabel('Data da venda').fill('2026-01-02')
  await page.getByLabel('Observação (opcional)').fill('Segunda compra')
  await page.keyboard.press('Escape');await expect(page.getByText('Descartar alterações?')).toBeVisible()
  await page.getByRole('button',{name:'Continuar editando',exact:true}).click()
  await expect(page.getByLabel('Valor em reais')).toHaveValue('250,50')
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:844})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await page.screenshot({path:testInfo.outputPath(`carteira-venda-${width}.png`),animations:'disabled'})
  }
  await page.getByRole('button',{name:'Conferir venda'}).click()
  await page.getByRole('button',{name:'Confirmar venda',exact:true}).click()
  await expect(page.locator('[data-slot="dialog-content"]')).toHaveCount(0)
  const expandir=ficha.getByRole('button',{name:'Expandir todos',exact:true});await expandir.click();await expect(ficha).toContainText('250,50')
  await expect(ficha).toContainText('Segunda compra')
  await expect(ficha.locator('summary').filter({hasText:'Venda registrada'})).toHaveCount(2)
  await page.screenshot({path:testInfo.outputPath('carteira-historico-vendas.png'),fullPage:true,animations:'disabled'})
  await page.goto('/meu-dia');await expect(page.getByRole('main')).toContainText('Funil Aurora')
  const c=new Client({connectionString:process.env.DATABASE_URL_ADMIN});await c.connect();try{expect((await c.query('SELECT count(*)::int AS n FROM venda WHERE empresa_id=$1',[FUNIL_EMPRESA])).rows[0].n).toBe(2)}finally{await c.end()}
})


test('negociação de origem indisponível conserva Histórico e bloqueia novas operações por clique e teclado', async ({ page }, testInfo) => {
  const id = '00000000-0000-4000-8000-000000000808'
  const grupos = await comBancoGrupos(async c => (await c.query<{ id: string }>('UPDATE grupo_importacao SET ativo=false WHERE id IN (SELECT grupo_id FROM grupo_importacao_empresa WHERE empresa_id=$1) AND ativo RETURNING id', [id])).rows.map(r => r.id))
  try {
    await page.goto('/login')
    await page.getByLabel('E-mail').fill('funile2e@teste.local')
    await page.getByLabel('Senha', { exact: true }).fill('Senha-e2e-2026')
    await page.getByRole('button', { name: 'Entrar', exact: true }).click()
    await expect(page).toHaveURL('/meu-dia')
    await page.goto('/funil')
    const card = page.locator('[draggable]').filter({ has: page.getByRole('heading', { name: 'Negociação 8', exact: true }) })
    await card.getByRole('button', { name: 'Negociação', exact: true }).click()
    const painel = page.locator('[data-painel-lateral]')
    for (const tema of ['light', 'dark']) {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.getByRole('combobox', { name: 'Tema do Funil' }).selectOption(tema)
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 })
        await painel.getByRole('button', { name: 'Atendimento e próximo passo', exact: true }).click()
        for (const nome of ['Registrar venda', 'Sem interesse', 'Avançar para Proposta enviada']) await expect(painel.getByRole('button', { name: nome, exact: true })).toBeDisabled()
        await expect(painel.getByRole('button', { name: 'Registrar atendimento', exact: true })).toBeDisabled()
        await painel.getByRole('button', { name: 'Voltar', exact: true }).click()
        await painel.getByRole('button', { name: 'Histórico', exact: true }).press('Enter')
        await expect(painel.getByRole('region', { name: 'Histórico comercial', exact: true })).toBeVisible()
        await painel.getByRole('button', { name: 'Expandir todos', exact: true }).click()
        await expect(painel.locator('details[open]')).toHaveCount(1)
        // O número aparece formatado na tela: a ausência é conferida no link e no texto formatado.
        await expect(painel).not.toContainText('11977778888')
        await expect(painel).not.toContainText('97777-8888')
        await expect(painel.locator('a[href^="tel:"], a[href^="https://wa.me/"]')).toHaveCount(0)
        await expect(painel.locator('form')).toHaveCount(0)
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
        await page.screenshot({ path: testInfo.outputPath(`indisponivel-${tema}-${width}.png`), animations: 'disabled' })
        await painel.getByRole('button', { name: 'Voltar', exact: true }).click()
      }
    }
    await painel.getByRole('button', { name: 'Fechar', exact: true }).click()
    await expect(card.getByRole('button', { name: 'Negociação', exact: true })).toBeFocused()
    const vendas = await comBancoGrupos(async c => (await c.query<{ n: number }>('SELECT count(*)::int n FROM venda WHERE empresa_id=$1', [id])).rows[0].n)
    expect(vendas).toBe(0)
  } finally {
    await comBancoGrupos(c => c.query('UPDATE grupo_importacao SET ativo=true WHERE id=ANY($1::uuid[])', [grupos]))
  }
})
