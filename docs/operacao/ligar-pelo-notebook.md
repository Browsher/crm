# Ligar pelo notebook

Os telefones da empresa aparecem com três botões: **Ligar**, **WhatsApp** e
**Copiar** (spec `docs/superpowers/specs/2026-12-07-ligacao-rapida-design.md`).
O CRM não faz a ligação. Ele só entrega o número ao aparelho:

- **Ligar** é um link `tel:+55<DDD><número>`. No celular, abre o discador com o
  número pronto. No notebook, o Windows entrega o link ao aplicativo escolhido
  para `tel:`. Sem nenhum aplicativo que saiba ligar, nada acontece ou o Windows
  pergunta com qual aplicativo abrir.
- **WhatsApp** é um link `https://wa.me/55<DDD><número>`, aberto em nova aba. Com
  o WhatsApp instalado no computador, a página oferece abrir o aplicativo; sem
  ele, segue para o WhatsApp Web. No celular, abre o aplicativo.
- **Copiar** copia o número formatado, por exemplo `(11) 98888-7777`, e o botão
  confirma com "Copiado". Se o navegador negar a cópia, aparece "Não foi
  possível copiar. Selecione o número e copie manualmente."

## Para o Ligar discar pelo celular da empresa

O caminho é o aplicativo **Vincular ao Celular** do Windows (Phone Link), com o
celular da empresa pareado ao notebook. Os nomes dos menus mudam entre versões
do Windows; o que vale é conferir cada item abaixo.

1. **Parear o celular.** Abrir Configurações › Bluetooth e dispositivos ›
   Celular (em algumas versões, "Dispositivos móveis") e seguir o pareamento do
   Vincular ao Celular com o celular da empresa. No Android, o celular usa o app
   "Vincular ao Windows"; no iPhone, o pareamento é por Bluetooth.
2. **Permitir chamadas.** No Vincular ao Celular, abrir a área de Chamadas e
   aceitar as permissões que ele pedir, no notebook e no celular. O Bluetooth
   do notebook precisa estar ligado.
3. **Escolher o aplicativo do `tel:`.** Clicar em **Ligar** no CRM. Se o Windows
   perguntar com qual aplicativo abrir, escolher Vincular ao Celular e marcar
   para usar sempre. Se não perguntar e abrir outro aplicativo, trocar em
   Configurações › Aplicativos › Aplicativos padrão, na escolha de padrões por
   tipo de link, o item `TEL`.
4. **Testar com um número conhecido.** A chamada deve sair pelo celular da
   empresa, com o áudio no notebook. Anotar o resultado na tabela de verificação
   manual da fatia (`docs/db/divida-tecnica.md`, "Fatia ligação rápida").

O que conferir quando não funciona:

- o celular aparece como conectado no Vincular ao Celular;
- o celular está perto do notebook, com Bluetooth ligado nos dois;
- o padrão do `TEL` ainda é o Vincular ao Celular (atualizações do Windows ou de
  outro aplicativo de chamadas podem trocá-lo);
- o navegador não bloqueou o link: alguns pedem confirmação antes de abrir um
  aplicativo externo.

## Sem pareamento

O vendedor não fica sem ligar:

- **Copiar** e discar no celular da empresa;
- ou **WhatsApp**, que funciona no notebook sem pareamento, pelo aplicativo do
  computador ou pelo WhatsApp Web, desde que a conta do WhatsApp da empresa
  esteja conectada nele.

Depois do contato, o resultado se registra no CRM como sempre, pelo painel de
atendimento.

## Número usado, riscado e "tentar de novo"

Desde a fatia 2 (spec `docs/superpowers/specs/2026-12-10-tentativas-design.md`):

- **Número usado.** Clicar em **Ligar** ou **WhatsApp** no painel de
  atendimento preenche o campo "Número usado" do formulário com aquele número e
  o canal (`· ligação` ou `· WhatsApp`). Dá para trocar à mão ou deixar em "Não
  informar". O histórico mostra o número em cada tentativa.
- **Mandei mensagem no WhatsApp** é um resultado próprio. Use quando mandou
  mensagem e ainda não teve resposta.
- **Riscar um número.** "Marcar número" oferece "Não existe" e "É de outra
  empresa". O número riscado vai para o fim da lista, sem Ligar, WhatsApp e
  Copiar, e fica riscado para todos os vendedores. "Desfazer" devolve. O
  histórico registra quem riscou e quem desfez.
- **Tentar de novo.** "Liguei, não falei com ninguém" sem data volta sozinho no
  Meu dia em 2 dias úteis; "Mandei mensagem" volta em 1. Se já havia um retorno
  combinado, ele continua valendo, e o formulário avisa. Feriados ainda contam
  como dia útil.
- **Hora do retorno.** O próximo passo aceita hora. No Meu dia, o retorno de
  hoje com hora já passada aparece como atrasado.
