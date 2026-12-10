# CNAEs por SKU no Banco de empresas

> **Substituída no Banco em 2026-12-10.** O assistente do Banco passou a trabalhar por categoria e tipo de empresa, e o Público-alvo por SKU saiu. Ver `2026-12-10-categorias-assistente-banco-design.md`. Os CNAEs por SKU daqui continuam sendo a fonte das categorias.

O assistente do Banco usa a planilha `cnae-por-sku.xlsx` para ampliar o mapa dos 40 SKUs publicáveis. Os compradores mais diretamente ligados ao produto ficam em **Prioritários**. Os demais canais aparecem em **Expansão** no campo Público-alvo, dentro de Refinar busca. Ao pedir sugestões sem selecionar um público, o vendedor recebe apenas opções prioritárias. A escolha explícita de Games também libera esse canal nos projetores.

O servidor usa a mesma matriz do seletor e confirma cada código no catálogo oficial do IBGE já incluído no CRM. A expansão é uma escolha de público. A classificação fiscal de atividade principal ou secundária continua sendo definida no formulário e nos pedidos explícitos de CNAE secundário. Aplicar uma sugestão atualiza o rascunho, com a busca iniciada pelo vendedor no fluxo existente.

- Câmeras têm varejo e atacado de segurança, instalação e monitoramento como públicos distintos. Telefonia, informática, materiais elétricos, variedades, atacado generalista e provedores são expansão. O texto da Q10 trata de 4G, e o cabo também ganha os canais de material elétrico.
- Pet shops e distribuidores de acessórios pet ficam entre os prioritários. Atacado de ração e outros canais com eventual revenda de acessórios ficam em expansão.
- Eletroportáteis e distribuidores de aparelhos elétricos de uso pessoal ficam entre os prioritários do massageador. Farmácias, perfumarias e distribuidores de higiene ficam em expansão. Artigos médicos e ortopédicos ficam fora do mapa até a finalidade do produto ser confirmada.
- Minicâmeras preservam o CNAE de varejo de áudio e vídeo. Lojas de artigos fotográficos ficam em expansão. Games continua disponível para os dois projetores com justificativas ligadas aos acessórios de cada modelo. No NTV, os públicos de áudio e vídeo, telefonia e informática refletem os canais próprios do produto.
- Lojas de variedades e atacadistas generalistas ficam em expansão nos SKUs em que a planilha os indica. Para canais de afinidade, o motivo informa o mix ou o uso que o vendedor precisa conferir. Os perfis do Google continuam usando seu catálogo atual.

Os testes conferem a cobertura dos 40 SKUs, os códigos oficiais, a separação de canais, as diferenças entre modelos, a validação do público no servidor e o preenchimento do formulário no desktop e no celular com serviços externos simulados.
