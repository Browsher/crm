'use client'

import { Suspense, useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Building2, CalendarDays, Columns3, FolderOpen, KeyRound, LayoutDashboard, LogOut, Menu, MessageCircle, PanelLeftClose, PanelLeftOpen, Search, Users, Wallet, type LucideIcon } from 'lucide-react'
import { Button } from '@/src/components/ui/button'
import { IndicadorDoLink } from '@/src/components/ui/botao-link'
import { NativeSelect } from '@/src/components/ui/native-select'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/src/components/ui/sheet'
import { TemaCrmContext, useControleTemaCrm, type TemaCrm } from './tema'
import { CaminhoCrm } from './caminho'
import { FormularioSair } from './formulario-sair'
import styles from './shell.module.css'

const TITULO = { funil: 'Funil', fila: 'Prospecção', carteira: 'Carteira', 'meu-dia': 'Meu dia', empresas: 'Empresas', usuarios: 'Usuários', gestao: 'Gestão', whatsapp: 'WhatsApp', design: 'Design system' } as const
const TEMA = { funil: 'Tema do Funil', fila: 'Tema da Fila', carteira: 'Tema da Carteira', 'meu-dia': 'Tema do Meu dia', empresas: 'Tema de Empresas', usuarios: 'Tema de Usuários', gestao: 'Tema da Gestão', whatsapp: 'Tema do WhatsApp', design: 'Tema do design system' } as const
const vendedor: [string, string, LucideIcon][] = [['/meu-dia', 'Meu dia', CalendarDays], ['/fila', 'Prospecção', Search], ['/funil', 'Funil', Columns3], ['/carteira', 'Carteira', Wallet]]
const gestor: [string, string, LucideIcon][] = [['/gestao', 'Início', LayoutDashboard], ['/empresas', 'Empresas', Building2], ['/empresas/google', 'Coletas do Google', CalendarDays], ['/empresas/grupos', 'Listas', FolderOpen], ['/usuarios', 'Usuários', Users], ['/whatsapp', 'WhatsApp', MessageCircle]]

export function ShellCrm({ children, nome, papel, area }: { children: ReactNode; nome: string; papel: 'gestor' | 'vendedor'; area: keyof typeof TITULO }) {
  const { tema, definirTema } = useControleTemaCrm()
  const [aberto, setAberto] = useState(false)
  const [recolhido, setRecolhido] = useState(false)
  const pathname = usePathname()
  // Spec retorno de toque, item 4: o menu do celular não fecha no toque. Fecha
  // quando o endereço muda, quando a navegação termina ou, se o destino é a
  // própria tela, na hora. aria-current não serve: ele marca a área inteira.
  const [caminhoVisto, setCaminhoVisto] = useState(pathname)
  if (pathname !== caminhoVisto) {
    setCaminhoVisto(pathname)
    setAberto(false)
  }
  // Conta os itens pendentes (lateral e celular têm cópias de cada link). Fecha
  // quando a contagem chega a zero, conferida depois de todos os avisos da
  // mesma atualização: trocar de destino no meio avisa "parou" e "começou"
  // juntos e não pode fechar o menu.
  const navegando = useRef(0)
  const aoMudarNavegacao = useCallback((pendente: boolean) => {
    navegando.current = Math.max(0, navegando.current + (pendente ? 1 : -1))
    if (!pendente) queueMicrotask(() => { if (navegando.current === 0) setAberto(false) })
  }, [])
  // Clique barrado (aviso de alterações não salvas) não navega: o menu fecha
  // para o aviso não ficar por baixo dele.
  const tocar = (href: string) => (evento: MouseEvent<HTMLAnchorElement>) => {
    if (href === pathname || evento.defaultPrevented) setAberto(false)
  }
  // O Safari do iPhone só aplica :active em toque se a página ouve touchstart.
  useEffect(() => {
    const vazio = () => {}
    document.addEventListener('touchstart', vazio, { passive: true })
    return () => document.removeEventListener('touchstart', vazio)
  }, [])
  const grupos = area === 'empresas' && pathname?.startsWith('/empresas/grupos')
  const google = area === 'empresas' && pathname?.startsWith('/empresas/google')
  const marca = <Link href="/" className={styles.marca} aria-label="CRM" onClick={tocar('/')}><span aria-hidden="true"><Columns3 size={21} /></span><div className={styles.nomeMarca}><strong>CRM</strong><small>Gestão comercial</small></div><IndicadorDoLink aoMudar={aoMudarNavegacao} /></Link>
  const navegacao = <>
    <p className={styles.legendaMenu}>{papel === 'gestor' ? 'Gestão' : 'Área comercial'}</p>
    <nav aria-label="Navegação do CRM">
      {(papel === 'gestor' ? gestor : vendedor).map(([href, rotulo, Icone]) => {
        const atual = google ? href === '/empresas/google' : grupos ? href === '/empresas/grupos' : href === `/${area}`
        return <Link key={href} href={href} aria-current={atual ? 'page' : undefined} title={rotulo} onClick={tocar(href)}><Icone size={18} aria-hidden="true" /><span className={styles.rotuloMenu}>{rotulo}</span><IndicadorDoLink aoMudar={aoMudarNavegacao} /></Link>
      })}
      <Link href="/trocar-senha" title="Trocar senha" onClick={tocar('/trocar-senha')}><KeyRound size={18} aria-hidden="true" /><span className={styles.rotuloMenu}>Trocar senha</span><IndicadorDoLink aoMudar={aoMudarNavegacao} /></Link>
    </nav>
    <FormularioSair className={styles.saida} icone={<LogOut size={18} aria-hidden="true" />} rotulo={styles.rotuloMenu} />
  </>
  return <TemaCrmContext.Provider value={tema}>
    <div className={`crm-ui ${styles.shell} ${recolhido ? styles.recolhido : ''}`} data-theme={tema}>
      <a className={styles.skip} href="#conteudo-fila">Ir para o conteúdo</a>
      <aside className={styles.sidebar} id="menu-fila">
        <div className={styles.topoLateral}>{marca}<Button className={styles.recolher} type="button" variant="ghost" size="icon" aria-label={recolhido ? 'Expandir barra lateral' : 'Recolher barra lateral'} aria-expanded={!recolhido} aria-controls="menu-fila" onClick={() => setRecolhido(!recolhido)}>{recolhido ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</Button></div>
        {navegacao}
      </aside>
      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <Sheet open={aberto} onOpenChange={setAberto}>
            <SheetTrigger asChild><Button className={styles.menu} variant="ghost" size="icon" aria-label="Menu do CRM"><Menu /></Button></SheetTrigger>
            <SheetContent side="left" className={`crm-ui ${styles.menuMovel}`} data-theme={tema}>
              <SheetTitle className="sr-only">Navegação do CRM</SheetTitle><SheetDescription className="sr-only">Acesse as áreas disponíveis para seu perfil.</SheetDescription>
              <div className={styles.topoLateral}>{marca}</div>{navegacao}
            </SheetContent>
          </Sheet>
          <Suspense fallback={<span className={styles.titulo}>{TITULO[area]}</span>}><CaminhoCrm area={area} titulo={TITULO[area]} /></Suspense>
          <div className={styles.controles}>
            <label className={styles.tema}><span>Tema</span><NativeSelect aria-label={TEMA[area]} value={tema} onChange={e => definirTema(e.target.value as TemaCrm)}><option value="system">Sistema</option><option value="light">Claro</option><option value="dark">Escuro</option></NativeSelect></label>
            <div className={styles.perfil}><span className={styles.avatar} aria-hidden="true">{nome.trim().slice(0, 1).toUpperCase()}</span><div className={styles.identidade}><span className={styles.nome} title={nome}>{nome}</span><small>{papel === 'gestor' ? 'Gestor' : 'Vendedor'}</small></div></div>
          </div>
        </header>
        <div id="conteudo-fila" tabIndex={-1} className={styles.conteudo}>{children}</div>
      </div>
    </div>
  </TemaCrmContext.Provider>
}
