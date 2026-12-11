# CRM na Vercel com Postgres na Railway

O site usa HTTPS na Vercel e o banco CRM CH já existente na Railway. O computador e o Docker local não fazem parte da operação dos vendedores. O endereço inicial pode ser crm-prospeccao.vercel.app, se disponível; um domínio próprio pode ser conectado depois.

## Estado em 14/10/2026

- Ambiente de testes publicado em https://crm-prospeccao-bice.vercel.app/login, deployment dpl_7Q9ZqYNVeAEQeWpq1St5uSZKMDzy, estado READY. Código corresponde à main 8019b990b59831389d63618eb38e3fbe5a213b9e, integrado no PR #51 após CI aprovado.
- Grupos e CNPJ opcional integrados no PR #50, commit 0c7585161ee858810b75a707a727b016a016869d.
- Railway CRM CH: 38 migrações aplicadas, sem divergências, invariantes aprovadas. Zero empresas e vendedores; um gestor ativo preservado.
- O usuário autorizou explicitamente a nova senha de app_conexao e sua configuração na Vercel. A conexão usa TLS verificado, sem SUPERUSER, BYPASSRLS ou acesso direto à tabela empresa. A senha e os dados do gestor foram preservados.
- Projeto separado crm-prospeccao na equipe icamera6688-4728s-projects, Node 24.x e Next.js. Seis variáveis Production configuradas. Nenhuma credencial administrativa enviada ao site, nenhum Git conectado.
- O usuário autorizou a publicação para testes no Hobby e recusou ativar Pro neste momento. Nenhuma alteração de plano ou cobrança executada. A importação real da Mooca e o cadastro dos vendedores reais ficam para depois da validação pelo gestor.
- HTTPS, login HTTP 200, login inválido com resposta esperada do banco e redirecionamento de /fila sem sessão aprovados. A tela de login não excede a largura em 390, 820 ou 1280 pixels; nenhum erro JavaScript ou HTTP 5xx observado nessa verificação.
- Gestor remoto ainda precisa trocar a senha provisória no primeiro acesso. Login autenticado, cookie real e jornadas privadas online dependem desse acesso; não contornar pode_escrever nem fabricar sessão.
- Limpeza local concluída em transação: 66 empresas, três vendedores e seus registros de teste removidos sem backup. Gestor e sua credencial, 1.209.313 CEPs, a carga de CEP e as 38 migrações preservados. Arquivos originais da coleta permanecem no disco.
- Atalho existente CRM Prospecção atualizado para o endereço hospedado. Não inicia Docker, banco ou servidor local. CRM Social permaneceu intacto.

## Publicação e sincronização Google em 25/10/2026

O CRM foi atualizado em
[crm-prospeccao-bice.vercel.app](https://crm-prospeccao-bice.vercel.app),
deployment `dpl_5nqm29e4oSrmLJM33eXe5Jk761r1`, estado READY. A fonte é
`e42adfa`, aprovada no [CI #153](https://github.com/Browsher/crm/actions/runs/40215177831).
O deployment foi preparado com `--prod --skip-domain`, conferido e promovido
ao endereço estável. A PR #55 permanece em rascunho, sem merge; esta é a
publicação do ambiente de testes online já autorizado.

Foram cadastradas por stdin, como `sensitive` e somente em Production:

- `GOOGLE_PLANILHA_ID`
- `GOOGLE_PLANILHA_ABA_ID`
- `GOOGLE_PLANILHA_N8N_URL`
- `GOOGLE_PLANILHA_N8N_TOKEN`
- `GOOGLE_AGENTE_USUARIO_ID`

A identidade operacional aponta para o único gestor ativo com senha
definitiva já existente. Os metadados confirmaram tipo e escopo das cinco
variáveis; as oito anteriores foram preservadas, totalizando 13. Preview
continua sem variáveis. A autorização Google permanece no n8n.

Antes da migração, foi gerado backup privado custom com pg_dump 18, TLS
`verify-full`, 14.030.114 bytes e SHA256 registrado localmente. O arquivo
foi lido e descomprimido integralmente por pg_restore, sem conexão a banco.
Isso confere o arquivo; não representa ensaio de restauração em banco.

O runner separado aplicou somente as migrações pendentes 0038–0044.
Resultado: **45 aplicadas, zero pendentes/divergentes e invariantes aprovadas**.
A comparação imediatamente após a migração preservou contagens das 17
tabelas anteriores, inclusive 30 empresas e quatro usuários. Os hashes
também coincidiram nas tabelas de até 10 mil registros; na base maior de
CEPs foi conferida a contagem. Existem três perfis para os três vendedores,
nenhum vendedor sem perfil e nenhuma execução iniciada.

O workflow `gITBY7vBYNfgUWMp`, **CRM · Prospecção e planejamento**, está
ativo para receber webhooks autenticados, com 32 nós e nenhum agendamento.
A conferência sem token retornou 403; a autenticada confirmou os 14
cabeçalhos. O workflow legado foi preservado. A coleta e os provedores
de verificação continuam sem ativação nesta operação.

A validação online incluiu:

- login por sessão real de vendedor; tentativa inválida com mensagem
  esperada e nenhuma falha de infraestrutura;
- páginas privadas redirecionando visitantes sem sessão; `/usuarios`
  redirecionando o vendedor para `/meu-dia`;
- salvamento de um dia futuro identificado como teste, com cidade inteira
  e critério de e-mail; a interface confirmou sincronização;
- correlação da revisão/versão com a intenção persistida e os 14 valores
  lidos diretamente do Google Sheets na linha 2; envio liberado e erro nulo;
- retorno do teste a **Não definido**, com critérios neutros, confirmado
  na revisão/versão 3 e na mesma linha, sem duplicação;
- zero execuções, lotes, publicações de coleta e resultados ao terminar.

A sincronização CRM → planilha foi validada com escrita real. A etapa
posterior conectou o coletor local e homologou as verificações básicas no
workflow único. A qualificação de perfil continua pendente. O piloto de
entrega real e a ativação posteriores estão registrados na atualização final
deste documento.

Em 25/10, a mesma publicação foi reconstruída para aplicar
`GOOGLE_AGENTE_TOKEN` sensível, exclusivo de Production. O deployment atual
`dpl_HowW7mJmFFRPbdY6w5VY6xsrcEhu` ficou READY no endereço estável,
por redeploy de `dpl_5nqm29e4oSrmLJM33eXe5Jk761r1`, sem mudar a fonte
da aplicação já aprovada no CI #153. A autenticação do executor foi conferida
sem executar operação: POST sem token retornou 401; com token e comando
inválido retornou 400 antes de acessar o repositório. Login respondeu 200 e
rota privada sem sessão retornou 307 para login. Nenhum pedido foi adquirido,
nenhuma coleta/importação/mensagem ou nova migração foi executada nessa etapa.

## Configuração do projeto

Foi criado um projeto separado chamado crm-prospeccao. As publicações são feitas pelo CLI; a atualização de 25/10 usa a fonte revisada da PR #55, com CI aprovado e ainda sem merge. Uma conexão futura com Browsher/crm deve usar main e a raiz do repositório; ela ainda não foi ativada. Não reutilizar os projetos ntvbox, ta-hora ou outros sites existentes.

O vercel.json declara Next.js, npm ci e npm run build. package.json fixa Node 24.x, a mesma versão principal do CI. O .vercelignore exclui arquivos de ambiente, certificados locais, bases coletadas, logs e artefatos de teste da carga de código.

Configurar as variáveis abaixo no ambiente Production. Previews comuns permanecem sem acesso ao banco operacional. Não configurar CRM_E2E, ALVO, DATABASE_URL_ADMIN ou DATABASE_URL_CONFERENCIA no site. VERCEL é definido pela plataforma; não cadastrar manualmente.

| Variável | Valor/uso |
| --- | --- |
| DATABASE_URL | Conexão do papel app_conexao pelo proxy público da Railway, banco railway. Nunca a URL de postgres. |
| PG_SSL | verify |
| PG_SSL_CA | Conteúdo PEM completo do CA, inline e com quebras de linha reais. Não caminho para arquivo do computador. |
| PG_SSL_NOME_SERVIDOR | postgres.railway.internal |
| PG_POOL_MAX | 2 |
| IMPORTACAO_CONFERENCIA_SEGREDO | 32 bytes aleatórios em 64 caracteres hex; mesmo valor em todas as instâncias de produção. |

Nenhuma variável sensível recebe NEXT_PUBLIC_. Inserir secrets pelo painel ou por stdin no CLI, nunca em argumentos, commits ou logs. Valores production permanecem separados dos segredos locais de desenvolvimento.

A URL interna postgres.railway.internal só resolve dentro da Railway. A Vercel deve conectar a altaria.proxy.rlwy.net:19413; o certificado continua validado contra o CA e o nome interno esperado. Não usar sslmode que sobrescreva o configSsl nem desligar rejectUnauthorized.

O pool é reutilizado por processo e por URL. Na Vercel, attachDatabasePool registra a liberação de conexões ociosas antes da suspensão. PG_POOL_MAX limita cada pool entre 1 e 10; padrão de desenvolvimento 10 e valor de produção 2. Instâncias diferentes somam conexões: isso não garante um limite global. app_conexao continua com CONNECTION LIMIT 20. Acompanhar erros de limite e concorrência antes de ampliar a equipe; não remover o limite nem elevar privilégios como solução.

A integração Evolution é opcional nesta publicação. Se for ativada, manter EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_INSTANCE_NAME somente no servidor e conectar a instância autorizada. Não copiar vínculos de vendedores de teste.

## Publicação e validação

1. Para a fase atual, manter o ambiente de testes Hobby autorizado pelo usuário. Uma contratação futura precisa de autorização própria; não alterar serviços pagos.
2. Criar/linkar o projeto separado; configurar as variáveis Production e conferir Node 24.x.
3. O ambiente de testes publicado usa o alvo técnico Production para receber as variáveis e um endereço estável. Isso não inicia a operação comercial. Build funciona sem banco; runtime usa somente app_conexao com TLS verificado.
4. Conferir HTTPS, login e troca de senha do gestor, cookie crm_sessao Secure e HttpOnly, navegação em 390/820/1280 e um login inválido sem falha de infraestrutura. Confirmar o acesso ao banco pelo site; HTTP 200 da tela de login sozinho não prova conexão.
5. Importar a Mooca pelo fluxo de conferência e confirmação do gestor, depois de trocar a senha. O arquivo empresas-crm.csv preparado tem 43 linhas aptas; duas empresas sem telefone ficaram em pendencias.csv. As advertências de telefone compartilhado e CEP continuam documentadas no rastreio.
6. Criar vendedores reais em /usuarios com nomes/e-mails fornecidos pelo gestor. A senha provisória aparece uma vez e deve ser trocada no primeiro acesso.
7. Validar como vendedor: selecionar o grupo, reservar empresa, registrar contato/retorno e voltar sem perder notas. Provar que não acessa /usuarios, /empresas/importar e /grupos por URL direta.
8. Limpeza local e atualização do atalho já concluídas após a validação técnica online. Preservados gestor, configurações, CEP, migrações e os arquivos da coleta.

Não compartilhar acesso do gestor. Os vendedores entram no CRM; não precisam de conta ou assento de desenvolvimento na Vercel.

## Atualizações

Mudanças futuras passam por PR e CI verde antes de main. Não dar a previews acesso de escrita à base operacional. Migrações são aplicadas separadamente pelo operador com a conexão administrativa; não colocar db:aplicar no build, no start ou em requisições da aplicação.

Next e eslint-config-next foram atualizados para o patch 16.3.8, que cobre os avisos atuais de segurança sem avançar para a versão 16.4. As dependências transitivas vulneráveis de produção foram corrigidas dentro das faixas compatíveis do lockfile; não usar --force ou --legacy-peer-deps.

Fontes: [Node e runtime](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [pool na Vercel](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package), [uso comercial](https://vercel.com/docs/limits/fair-use-guidelines), [Next 16.3.8](https://github.com/vercel/next.js/releases/tag/v16.3.8). A configuração de TLS está detalhada em docs/db/fundacao.md.

Validação desta preparação: 1266 testes unitários e 587 de integração passaram, com dois skips existentes; 44 jornadas passaram; typecheck, lint, db:checar e build sem env aprovados. npm audit --omit=dev não aponta vulnerabilidades. A auditoria completa mantém cinco avisos altos na cadeia de ESLint de desenvolvimento, sem correção compatível indicada pelo npm; não aplicar o downgrade sugerido para eslint-config-next 14.

A revisão automática inicialmente bloqueou a rotação de app_conexao por falta de autorização explícita para o alvo e o impacto em outros consumidores. Depois de o usuário autorizar a troca e a configuração, a senha foi definida e validada; DATABASE_URL foi enviada por stdin como variável sensível. Não reutilizar a credencial local, que havia devolvido 28P01 no remoto, nem repetir a rotação sem necessidade.

## Ativação da coleta após piloto

Em 25/10/2026, a validação real do planejamento entregou 13 empresas ao
Junior, com três ocorrências repetidas bloqueadas e repetição idempotente do
mesmo recibo. A segunda coleta não trouxe novidades; o pedido foi concluído
e sincronizado. A automação existente foi atualizada e ativada para
segunda a sexta às 17h de São Paulo. Nenhuma nova publicação da aplicação,
migração, alteração de permissões ou mensagem foi necessária.
O procedimento e os limites estão em [Agente Google](agente-google-crm.md).


## Pool Google publicado em 26/10/2026

Fonte `400e405`, [CI aprovado](https://github.com/Browsher/crm/actions/runs/40399058396),
deployment `dpl_3kh8aCH8dhgTzrHdwm6weQvS6b8S` READY e promovido para
[crm-prospeccao-bice.vercel.app](https://crm-prospeccao-bice.vercel.app).
A implantação foi preparada sem trocar o endereço bice, conferida e promovida
após o CI. A PR #55 continua aberta em rascunho, sem merge.

Somente 0045 foi aplicada: 46 migrações, zero pendentes/divergentes e
invariantes aprovadas. Empresa/usuário permaneceram em 43/4. Backup
criptografado conferido e dump lido integralmente sem executar restauração.
Os três motores locais estão preparados, preservando o original e os volumes.

A mesma automação voltou a ACTIVE, seg–sex 17h de São Paulo. A coleta exige
5.632 MiB livres no Windows; um teste real com menos RAM bloqueou sem
reivindicar pedidos ou criar jobs. Não houve três entregas em listas reais
neste incremento. Detalhes, limites da validação e revisão independente:
[operação do agente](agente-google-crm.md#atualização-operacional-em-26102026).


## Casa dos Dados em 27/10/2026

Publicado no endereço estável [CRM Prospecção](https://crm-prospeccao-bice.vercel.app),
deployment dpl_2LtW8SmkTWP5EAffazDsNWkq6tLr, READY, fonte
50643b6ca072aaac2ea57e044848fef3d501742a da PR55, sem merge.
O [CI do código publicado](https://github.com/Browsher/crm/actions/runs/40519067373)
passou com 1.682 testes unitários (dois ignorados), 695 de integração e 69
jornadas no navegador, além de tipos, lint, convenções, build e conferência Railway.

A publicação foi criada com Production e skip-domain, conferida por projeto,
commit e estado READY e depois promovida. O endereço estável foi resolvido
novamente e confirmou o mesmo deployment. A chave CASA_DOS_DADOS_API_KEY foi
enviada por stdin, tipo sensitive e somente Production. Metadados confirmaram
15 variáveis; as 14 anteriores foram preservadas. Nenhuma chave ou resposta
real integra o código enviado. Não há retorno ao CNPJ.biz em novas consultas.

Antes da aplicação, o backup operacional foi criptografado e conferido por
manifesto, SHA256 e leitura integral do dump com pg_restore sem banco de destino.
Isso confere o arquivo; não representa ensaio de restauração em banco.
Foi aplicada somente 0046, totalizando 47 migrações sem pendências/divergências
e com invariantes aprovadas. O histórico CNPJ.biz conserva sua origem e contratos.

A validação real reservou cota e UUID antes de uma única chamada de pesquisa,
com resultado completo. Uma empresa de armarinhos, Brás, São Paulo/SP foi
importada para Junior. Saldo aferido: 2.000 antes, 1.999 depois e 1.999 na
conferência final. A resposta foi persistida criptografada e normalizada sem
outra compra. A reimportação criou zero empresas e conservou o grupo; outro
envio da reserva retornou repetida. Os dois outros vendedores não veem essa
busca nem a empresa em suas listas pessoais. O gestor vê a origem, quem buscou
e os dois sócios protegidos; Junior vê somente nome e função.

Hashes dos 43 cadastros anteriores, quatro usuários, 11 linhas da fila, duas
negociações, uma venda, dois grupos e 43 vínculos anteriores foram preservados.
A empresa nova não foi transferida automaticamente para carteira ou reserva.
A cota temporária de Junior voltou a zero; os três vendedores terminam com
limite zero, sujeitos à liberação normal pelo gestor.

Sete jornadas locais afetadas passaram, incluindo importação Casa, histórico
CNPJ, refresh sem nova chamada, fichas, pausa, temas e larguras 390/1920.
As capturas fictícias foram conferidas. A revisão independente final ficou
sem achados Critical, Important ou Minor: capital inteiro, mock403 e contato
fictício repetido foram corrigidos com regressões, sem afrouxar a deduplicação.

Na publicação online, login retornou 200, Banco de empresas e gestão sem sessão
redirecionaram307 para login, e API Google sem token retornou401 sem adquirir
pedido. O transporte do navegador autenticado estava indisponível. A importação
real foi validada pelas funções nativas sob identidade RLS; as telas autenticadas
foram validadas no E2E local, sem fabricar sessão online. Não houve outra consulta
paga, mensagem, alteração de workflow, planilha ou agendamento Google nesta migração.


## Filtros adicionais Casa dos Dados em 27/10/2026

A fonte 153e2968ab8395da39303583c9191b1bc3e06151 foi publicada no deployment
dpl_DPBxEPjESLJTsgrdD8E2h7vbYtz5, READY, e promovida para o mesmo endereço
estável do CRM. Projeto, SHA e resolução do alias foram conferidos.
[CI da fonte publicada](https://github.com/Browsher/crm/actions/runs/40531948103)
aprovou 1.711 unitários (dois ignorados), 713 integrações e 72 jornadas,
além de tipos, lint, convenções, build e conferência Railway.

O formulário tem listas independentes de CNAEs principais/secundários, abertura
por período ou últimos dias, exclusão de optantes MEI/Simples e seus períodos
opcionais de exclusão. Nome ou palavra-chave permanece no modo anterior.
Valores incompatíveis são recusados no TS e no banco, antes da cota/rede;
payloads antigos não ganham defaults novos e conservam histórico/replay.

Backup criptografado novo foi conferido por SHA256 e leitura integral do dump,
sem restauração em banco. Aplicou-se somente 0047, totalizando 48 migrações,
sem pendências/divergências e com invariantes aprovadas. Comparações de contagem
e hash preservaram 44 empresas, quatro usuários, 11 linhas de fila, duas negociações,
uma venda, três grupos, 44 vínculos, uma busca e os complementos protegidos.
As três cotas permaneceram 100, sem pausa. Nenhuma reserva real ou empresa foi
criada para testar filtros; não houve chamada paga ao fornecedor.

Dez jornadas locais afetadas passaram. O caso positivo de corpo enviado e
histórico foi repetido após fixar explicitamente o parâmetro que mantém os
CNAEs principais separados dos secundários. Revisão independente final sem
achados remanescentes; o problema do campo inválido recolhido foi reproduzido
e corrigido com regressões para 0 e 1.5, erro visível e zero HTTP.

Online, login retornou 200, páginas privadas 307 para login e API Google sem
token 401. Os controles autenticados foram validados no E2E local, sem criar
sessão online. Chaves e 15 variáveis foram preservadas, assim como Google,
workflow, planilha e os limites 100. A PR55 segue em rascunho, sem merge.


## Histórico de buscas em pop-up, 27/10/2026

A fonte c9993c30dfd8d5488165a6491d4faf41693384fd foi publicada no deployment
dpl_Brn1P2QEkcPT3ddvThrV4PPHg1Gm, READY, e promovida para o endereço estável.
Projeto, SHA e resolução do alias foram conferidos novamente após a promoção.
O [CI da fonte publicada](https://github.com/Browsher/crm/actions/runs/40541679880)
aprovou 1.722 unitários (dois ignorados), 713 integrações e 75 jornadas,
além de tipos, lint, convenções, build e conferência Railway. Localmente,
1.723 unitários passaram (um ignorado) e seis jornadas afetadas passaram.

Ver busca abre os resultados persistidos em Dialog shadcn sem navegar ou
repetir a consulta. Ver mais revela cards de cadastro, endereço/CEP, contatos,
atividades/tributação e nomes/funções dos sócios. Dados restritos permanecem
exclusivos do gestor no servidor. Importação, pausa, duplicidade e telefone
válido continuam protegidos. Formulário e foco são preservados ao fechar.

O layout foi conferido em 1920x1080 e 390px, claro/escuro. Revisão independente
sem achados restantes; o espaço do botão Fechar teve regressão geométrica
RED/GREEN. Nenhuma consulta real, migração, variável ou limite foi alterado.
Login online retornou 200 e as duas páginas privadas retornaram 307 para login.
A visualização autenticada foi validada no E2E local; não se criou sessão online.
A PR55 permanece em rascunho, sem merge. O registro posterior é somente documental.


## Resultado automático da busca, 27/10/2026

A fonte 06af7223d4d36f1842e8119d65e9ad93edf2a267 foi publicada no deployment
dpl_78jzMvriTcSJh5ucE24jFkZmDM14 READY e promovida para o endereço estável.
Projeto, SHA e alias foram conferidos após a promoção. O
[CI da fonte publicada](https://github.com/Browsher/crm/actions/runs/40546516169)
aprovou 1.725 unitários (dois ignorados), 713 integrações e 75 jornadas,
além de tipos, lint, convenções, build e conferência Railway.

Nova busca e links com ?busca= abrem o Dialog automaticamente usando o snapshot
já lido, sem action extra na primeira abertura. Fechar não reabre na revalidação;
Ver resultados relê sob sessão/RLS. Refresh não repete a aquisição. Histórico
permanece dentro do Banco de empresas; Localizar todas as empresas aponta para
as importações pessoais da origem banco. Filtros usados conserva seu nome e
critérios preenchidos, sem filtros favoritos.

Localmente passaram 200 testes focados e nove jornadas de busca/filtros/importação.
Revisão independente sem achados. Nenhuma migração, chave, limite ou chamada paga.
Login online retornou 200 e páginas privadas 307 para login. Fluxo autenticado
validado no E2E local, sem criar sessão online. PR55 continua sem merge.


## Carrossel do Banco de empresas, 27/10/2026

A fonte 8be28a0453c66fd3589a026b156f3010931f9039 foi publicada no deployment
dpl_9C7cTPEPWhS9ZstQ2kvYnvkBqquo READY e promovida para o endereço estável.
Projeto, SHA e alias foram conferidos após a promoção. O
[CI da fonte publicada](https://github.com/Browsher/crm/actions/runs/40561324107)
aprovou 1.737 testes unitários (dois ignorados), 716 integrações e 77 jornadas,
além de tipos, lint, convenções, build e conferência Railway.

Todas as minhas empresas substitui o anúncio do rodapé do formulário com até
11 empresas pessoais importadas da origem banco, nome em destaque e grupo de
origem. Três cards quadrados por vez no desktop, dois na faixa intermediária
e um no celular; o último Ver todas buscas abre /fila/localizar?origem=banco.
Nome e grupo usam uma linha com reticências e preservam o texto completo no
Dialog. Somente Cliente aparece como selo; a situação comercial continua no
banco e nas telas existentes. Nenhuma consulta é disparada ao navegar.

A revisão independente encontrou sobreposição entre identidade, metadados e
botão em cards estreitos. O caso foi reproduzido e corrigido com teste
geométrico RED/GREEN; os três cards acima de 670px foram preservados. Não
houve achados menores ou comportamentos deixados sem julgamento. A correção
foi verificada por testes; não se executou uma segunda revisão. O CI também
revelou um assert de foco anterior ao evento assíncrono do FocusScope: o teste
agora aguarda a condição, com retorno de foco confirmado no navegador após
resize que remove o gatilho. Localmente passaram 1.738 unitários (um ignorado),
20 integrações focadas e 15 jornadas afetadas, mais a jornada de foco ampliada.

Backup criptografado novo foi conferido por hash e leitura integral do dump,
sem restauração em banco. Aplicou-se somente 0048, com 49 migrações, zero
pendências/divergências e invariantes aprovadas. Contagens/hashes das 11 tabelas
conferidas e as três cotas de 100 sem pausa foram preservados. A consulta sob
identidade do Junior retornou uma empresa com grupo e sem contatos no resumo;
nenhuma busca paga, reserva ou importação real foi executada nesta entrega.

Login online retornou 200 e as páginas privadas de vendedor/gestor retornaram
307 para login. O fluxo autenticado foi conferido no E2E local, sem criar
sessão online. Imagens da prévia usam dados fictícios. Google, workflow,
planilha e variáveis não foram alterados. A PR55 segue em rascunho, sem merge;
o registro posterior à fonte publicada é somente documental.


## Últimas buscas e inclusão automática, 27/10/2026

A fonte 473f0df9377d33c305ba1ea63850b1c5790ab883 foi publicada em
dpl_8a3jRGKywRjoSar6da7EoArMmPn2 READY, promovida e conferida no endereço
estável. [CI da fonte publicada](https://github.com/Browsher/crm/actions/runs/40575608030)
aprovado em todas as etapas, incluindo 77 jornadas completas. Localmente:
1.751 unitários e um ignorado, 50 integrações focadas e 15 jornadas afetadas;
tipos, lint, build e convenções aprovados.

Últimas buscas agora ocupa a seção original e mostra até 11 empresas
individuais retornadas pelas consultas próprias concluídas, mesmo antes da
inclusão. Mesmos CNPJs usam o snapshot mais recente. Histórico completo em
botão/diálogo. Mantidos os cards quadrados 3/2/1 e o último Ver todas buscas
para /fila/localizar?origem=banco. Desktop amplo acrescenta nicho, endereço,
porte, abertura e indicadores de contato; nome/grupo permitem 80/120 caracteres,
sem quebra de linha. Ver empresa abre apenas o resultado escolhido. O resumo
não recebe contatos efetivos nem documentos dos sócios.

A inclusão acontece depois da persistência da resposta paga. Retomar usa
somente os resultados salvos, sem nova compra. Revisão independente encontrou
um Important: grupo criado não comprova inclusão integral de um histórico
parcial. O caso foi reproduzido e corrigido com testes RED/GREEN de unidade,
integração e navegador. A0049 registra a conclusão automática em separado e
permite concluir na mesma lista. Zero Critical, zero Minor e nada deixado sem
julgamento. Uma rodada de correção, sem segunda revisão.

Após backup criptografado novo, com hash e leitura integral do dump conferidos,
aplicou-se somente0049:50 migrações, zero pendências/divergências e invariantes
aprovadas. Hashes/contagens das11tabelas conferidas e as três cotas100 sem pausa
foram preservados. Só a nova coluna inclusao_automatica_concluida foi excluída
do hash da busca para comparar o mesmo conteúdo antes/depois da mudança.
Não se executou restauração do backup em banco.

A busca já paga f198661a-ce21-4a20-9bd6-e71e12eff09c, Empresas · Brasil,
tinha5resultados do Junior e nenhum grupo. A função nativa sob sua identidade
incluiu5empresas,5complementos cadastrais e5vínculos em uma única lista.
Repetição inseriu zero e manteve a lista. Registros anteriores, usuários,
responsáveis, fila/reservas, negociações, vendas, demais buscas e cotas foram
preservados. RLS conferida:Junior vê a busca e as5empresas;Jackson eJoão não.
Nenhuma consulta externa, crédito adicional ou Carteira/reserva real criada.

Fonte/projeto/alias conferidos; login200 e páginas privadas307 para login.
Jornada autenticada validada no E2E local e dados reais pela identidade nativa
do banco; não se criou sessão online. A prévia visual usa dados fictícios.
Google, workflow, planilha e variáveis não foram alterados. PR55 permanece
em rascunho, sem merge. Este registro posterior é somente documental.


## Main f1cd748 publicada em 09/12/2026

A main `f1cd748` (PRs #97, #98, #99, #100 e #101) foi publicada no deployment
`dpl_CEm1ka37rRyy56iGUeQzrRSQhN8a`, READY, e promovida para o endereço estável
[CRM Prospecção](https://crm-prospeccao-bice.vercel.app). A produção anterior
era a main `a2e7f2a` (PR #94).

- **Fonte:** cópia limpa da main em worktree separada, sem arquivos fora do
  Git. O `.env.local` que o `vercel link` baixou foi apagado antes do envio.
  Como a cópia estava sem branch, o deployment não traz o SHA nos metadados.
- **CI:** a árvore de `f1cd748` é idêntica à do último commit do #101, cuja
  `catraca` passou. A CI da própria main ainda rodava na hora da promoção.
- **Banco:** nenhuma migração aplicada nesta publicação. A conferência da CI
  do #101 registrou 64 migrações, nada pendente e nenhuma divergência, já com
  a 0063 (contato sem data mantém o retorno).
- **Online:** o endereço estável resolveu para o novo deployment; `/login`
  retornou 200, e `/meu-dia` e `/gestao` sem sessão retornaram 307 para login.
  Não se criou sessão online.
- Variáveis, Google, workflow e planilha não foram alterados.


## Main 59779bf publicada em 10/12/2026

A main `59779bf` (PR #103, ligação rápida) foi publicada no deployment
`dpl_FicnvDFzEgXaRpXi5dwzZNxqNvex`, READY, como produção do endereço estável
[CRM Prospecção](https://crm-prospeccao-bice.vercel.app). A produção anterior
era a main `f1cd748` (`dpl_CEm1ka37rRyy56iGUeQzrRSQhN8a`).

- **Banco antes do código:** `ALVO=railway npm run db:pendentes` mostrou 64
  aplicadas e só `0064_telefones_resumos.sql` pendente; `db:aplicar` aplicou a
  0064 com invariantes ok; a conferência seguinte deu 65 aplicadas e nada
  pendente. Destino conferido sem imprimir senha: `ballast.proxy.rlwy.net:38667`.
- **Fonte:** cópia limpa da main em worktree separada. O `.env.local` que o
  `vercel link` baixou foi apagado e a mudança que ele fez no `.gitignore` foi
  desfeita antes do envio. O deployment não traz o SHA nos metadados.
- **CI:** a árvore de `59779bf` é idêntica à do último commit do #103
  (`f9389fc`), cuja `catraca` passou. A CI da própria main ainda rodava na hora
  da publicação; a da main anterior (`f117e33`) falhou num teste de navegador
  instável da Carteira, sem relação com o #103.
- **Online:** o endereço estável aponta para o novo deployment; `/login`
  retornou 200, e `/meu-dia`, `/gestao` e `/fila/localizar` sem sessão
  retornaram 307 para login. Não se criou sessão online.
- Variáveis, Google, workflow e planilha não foram alterados.

## Main a222bc4 publicada em 10/12/2026

A main `a222bc4` (PR #111, fatia 2: tentativas que não se perdem) foi publicada
no deployment `dpl_GdtqqxSZ4XyqCdFdTABaxN18MoYc`, READY, e promovida para o
endereço estável [CRM Prospecção](https://crm-prospeccao-bice.vercel.app). A
produção anterior era a main `59779bf` (`dpl_FicnvDFzEgXaRpXi5dwzZNxqNvex`).

- **Banco antes do código:** `ALVO=railway npm run db:pendentes` mostrou 65
  aplicadas e só `0065_tentativas.sql` pendente; `db:aplicar` aplicou a 0065
  com invariantes ok; a conferência seguinte deu 66 aplicadas e nada pendente.
  Destino conferido sem imprimir senha: `ballast.proxy.rlwy.net:38667/crm_ch`.
  A 0065 entrou antes do merge: o código anterior segue funcionando com ela
  (a assinatura de 7 argumentos de `contato_registrar_direto` continua).
- **Fonte:** cópia limpa da main em worktree separada. O `.env.local` que o
  `vercel link` baixou foi apagado e a mudança que ele fez no `.gitignore` foi
  desfeita antes do envio.
- **CI:** a `catraca` do #111 passou no último commit da branch, que é a árvore
  squash publicada.
- **Online:** o endereço estável aponta para o novo deployment; `/login`
  retornou 200, e `/meu-dia`, `/gestao`, `/fila/localizar` e `/funil` sem
  sessão retornaram 307 para login. Não se criou sessão online.
- **Primeiro dia:** o Meu dia de cada vendedor traz de uma vez as empresas cuja
  última tentativa foi "não atendeu" e que estavam sem retorno, a maioria
  atrasada (ver `docs/db/0065.md`, "Tentar de novo").
- Variáveis, Google, workflow e planilha não foram alterados.

## Main 1d3d301 publicada em 11/12/2026

A main `1d3d301` (PR #108, Next 16.4.1 → 16.4.6, fora da faixa vulnerável
16.0.0 a 16.4.4) foi publicada no deployment `dpl_CHAavcHo6koEj83Ef5x6ppTwYgUT`,
READY, e promovida para o endereço estável
[CRM Prospecção](https://crm-prospeccao-bice.vercel.app). A produção anterior
era a main `a222bc4` (`dpl_GdtqqxSZ4XyqCdFdTABaxN18MoYc`).

- **Banco:** nenhuma migração nesta publicação; a 0065 já estava aplicada.
- **Fonte:** cópia limpa da main em worktree separada. O `.env.local` que o
  `vercel link` baixou foi apagado e a mudança que ele fez no `.gitignore` foi
  desfeita antes do envio.
- **CI:** a `catraca` do #108 passou depois de a branch ser atualizada com a
  main que já trazia a fatia 2 (#111 e #112).
- **Online:** o endereço estável aponta para o novo deployment; `/login`
  retornou 200, e `/meu-dia`, `/gestao`, `/fila/localizar` e `/funil` sem
  sessão retornaram 307 para login. Não se criou sessão online.
- Variáveis, Google, workflow e planilha não foram alterados.

## Main 24c33fa publicada em 11/12/2026

A main `24c33fa` (PRs #109, #114, #105 e #113, além dos registros #115 e #107)
foi publicada no deployment `dpl_GMaEocRUjafKvxJ3iFwAkqgPy5ER`, READY, e
promovida para o endereço estável
[CRM Prospecção](https://crm-prospeccao-bice.vercel.app). A produção anterior
era a main `1d3d301` (`dpl_CHAavcHo6koEj83Ef5x6ppTwYgUT`).

- **O que entrou:** modo ligação, uma empresa por vez da prospecção pessoal
  (#113, rota nova `/fila/ligacao`); telefones com ícones de Ligar e WhatsApp,
  sem Copiar, e dois números à vista no card (#105); cross-spawn 7.1.2 e
  zod 4.6.6 pelo npm audit (#109); minimatch e typescript-eslint, só no
  lockfile (#114).
- **Banco:** nenhuma migração nesta publicação; nenhum arquivo novo em
  `db/migracoes` desde `1d3d301`.
- **Fonte:** cópia limpa da main em worktree separada. O `.env.local` que o
  `vercel link` baixou foi apagado e a mudança que ele fez no `.gitignore` foi
  desfeita antes do envio. Preparado com `--prod --skip-domain`, conferido e
  então promovido.
- **CI:** cada PR passou na `catraca` depois de atualizado com a main, um por
  vez; a do #113 já rodou com o #105 dentro, e a árvore publicada é idêntica à
  do último commit do #113. A CI da main em `24c33fa` falhou na primeira
  tentativa num teste de navegador instável ("tarefa 9: toque em 1280px", em
  `tests/e2e/redesign-crm.spec.ts`, por tempo esgotado) e passou ao rodar de
  novo, com o mesmo código.
- **Online:** antes da promoção, o deployment novo respondeu `/login` 200 e
  `/fila/ligacao` 307 para login. Depois, o endereço estável aponta para o novo
  deployment; `/login` retornou 200, e `/meu-dia`, `/gestao`,
  `/fila/localizar`, `/fila/ligacao` e `/funil` sem sessão retornaram 307 para
  login. Não se criou sessão online.
- Variáveis, Google, workflow e planilha não foram alterados.

## Main cb1eea0 publicada em 11/12/2026

A main `cb1eea0` (PR #117: o Meu dia volta aos telefones com Ligar, WhatsApp e
Copiar escritos, um número à vista e os outros em "mais N") foi publicada no
deployment `dpl_7pCuHnwJXrMR2eeFuW8WB9usduos`, READY, e promovida para o
endereço estável [CRM Prospecção](https://crm-prospeccao-bice.vercel.app). A
produção anterior era a main `24c33fa` (`dpl_GMaEocRUjafKvxJ3iFwAkqgPy5ER`).

- **Banco:** nenhuma migração nesta publicação.
- **Fonte:** a mesma cópia limpa em worktree separada da publicação anterior,
  posta em `cb1eea0`; sem `.env.local` e sem mudança no `.gitignore`.
  Preparado com `--prod --skip-domain`, conferido e então promovido.
- **CI:** a `catraca` do #117 passou com a branch em dia com a main; a árvore
  publicada é idêntica à do último commit do #117.
- **Online:** antes da promoção, o deployment novo respondeu `/login` 200 e
  `/meu-dia` e `/fila/ligacao` 307 para login. Depois, o endereço estável aponta
  para o novo deployment; `/login` retornou 200, e `/meu-dia`, `/gestao`,
  `/fila/localizar`, `/fila/ligacao` e `/funil` sem sessão retornaram 307 para
  login. Não se criou sessão online.
- Variáveis, Google, workflow e planilha não foram alterados.
