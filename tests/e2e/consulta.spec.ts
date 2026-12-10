import { expect, test, type Page } from '@playwright/test'
async function entrar(page:Page,usuario:string) {
 await page.goto('/login');await page.getByLabel('E-mail').fill(usuario+'@teste.local');await page.getByLabel('Senha',{exact:true}).fill('Senha-e2e-2026');await page.getByRole('button',{name:'Entrar',exact:true}).click();await expect(page).toHaveURL('/meu-dia')
}

test('consulta pessoal filtra e pagina, mostra o telefone ao dono sem expor o e-mail; bookmark antigo não abre catálogo',async({page},testInfo)=>{
 await entrar(page,'vendedore2e');await page.goto('/fila/localizar?legado=1&nome=Consulta%20E2E&cnae=4742300&uf=SP')
 await expect(page.getByRole('heading',{name:'Todas as minhas empresas',exact:true})).toBeVisible()
 // Cada card tem a própria lista de telefones: contam-se só os itens da lista de resultados.
 const lista=page.getByRole('region',{name:'Todas as minhas empresas',exact:true}).getByRole('list').first().locator(':scope > li')
 await expect(lista).toHaveCount(20)
 // Ligação rápida: o dono vê o telefone e o contato no card; o e-mail continua fora da lista.
 await expect(lista.first().getByRole('link',{name:'Ligar para (11) 98765-0001',exact:true})).toHaveAttribute('href','tel:+5511987650001')
 await expect(lista.first()).toContainText('Contato: Pessoa privada E2E')
 expect(await page.content()).not.toContain('contato-secreto@teste.local')
 await page.setViewportSize({width:390,height:844})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
 await page.screenshot({path:testInfo.outputPath('consulta-pessoal-mobile.png')})
 await page.getByRole('link',{name:'Próxima página',exact:true}).click()
 await expect(lista).toHaveCount(3)
 await page.goto('/fila/localizar?nome=Consulta%20E2E&uf=RJ')
 await expect(lista).toHaveCount(0)
 await page.goto('/fila/localizar?legado=1&uf=INVALIDO')
 await expect(page.getByRole('main').getByRole('alert')).toContainText('Um dos filtros é inválido')
})
test('visitante não acessa localização',async({page})=>{await page.goto('/fila/localizar?legado=1&nome=Consulta');await expect(page).toHaveURL('/login')})
