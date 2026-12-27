# Campanhas: páginas de destino, medição e ativação

**Situação: anúncios desligados** (`ads.ativo: false`, IDs vazios). Nada abaixo foi criado nas contas do Google ou da Meta. Criativo, segmentação e destino dependem da revisão do advogado responsável, pelas regras de publicidade da OAB (Provimento 205/2021) e pelas políticas de cada plataforma.

## Páginas de destino

Acrescente os parâmetros ao fim da URL. Os códigos são neutros: a página já identifica o tema, e o significado de `c01` e `a01` fica em uma planilha interna.

| URL final | Intenção de busca informativa | H1 | Chamadas da primeira tela | Destino das âncoras | UTM Google | UTM Meta | Evento esperado, depois do aceite |
|---|---|---|---|---|---|---|---|
| https://www.justiniano.adv.br/ | Conhecer o advogado, as formas de atendimento e as áreas | Direito imobiliário e regularização de imóveis em Itu/SP | Ver áreas de atuação; Informações de atendimento | `#atuacao`; `#contato-direto` | `?utm_source=google&utm_medium=cpc&utm_campaign=c01&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c01&utm_content=a01` (destino permitido; o Pixel não carrega se a origem ou o endereço puder revelar o assunto) | Google: intenção por WhatsApp ou telefone. Meta: `PageView` e `Contact`, com a limitação ao lado |
| https://www.justiniano.adv.br/adjudicacao-compulsoria | Entender o que fazer com imóvel quitado sem escritura | Imóvel quitado sem escritura: a adjudicação compulsória | Informações de atendimento; Ver documentos | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c02&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c02&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/analise-de-compra | Saber o que verificar antes de comprar | O que verificar antes de comprar um imóvel | Informações de atendimento; Ver documentos | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c03&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c03&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/atuacao-em-cartorio | Entender escritura, registro e nota devolutiva | Escritura, registro e nota devolutiva em cartório | Informações de atendimento; Como ler uma nota devolutiva | `#contato-direto`; `#nota-devolutiva` | `?utm_source=google&utm_medium=cpc&utm_campaign=c04&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c04&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/averbacao-de-construcao | Entender como a obra entra na matrícula | Averbação de construção: a obra na matrícula | Informações de atendimento; Ver documentos | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c05&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c05&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/imovel-rural | Entender CCIR, CAR, georreferenciamento e matrícula | Imóvel rural: matrícula, CCIR, CAR e georreferenciamento | Informações de atendimento; Ver documentos | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c06&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c06&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/inventario | Entender partilha e registro de imóvel de herança | Imóvel de herança: inventário, partilha e registro | Informações de atendimento; Ver documentos | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c07&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c07&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/loteamento-irregular | Entender a situação registral de um lote | Lote sem matrícula própria: a situação do loteamento | Informações de atendimento; Ver documentos | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c08&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c08&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/regularizacao-de-imoveis | Identificar a pendência pelos documentos | Regularização de imóveis: como identificar a pendência | Informações de atendimento; Identificar a pendência | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c09&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c09&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/retificacao-de-area | Entender divergência de medidas, desmembramento e unificação | Medidas do terreno diferentes das que constam na matrícula | Informações de atendimento; Ver documentos | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c10&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c10&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |
| https://www.justiniano.adv.br/usucapiao | Entender posse, prazo e requisitos do usucapião | Usucapião de imóvel, em cartório ou na Justiça | Informações de atendimento; Ver documentos | `#contato-direto`; `#documentos` | `?utm_source=google&utm_medium=cpc&utm_campaign=c11&utm_content=a01` | `?utm_source=meta&utm_medium=paid_social&utm_campaign=c11&utm_content=a01` (destino pendente de aprovação; Pixel bloqueado nesta página) | Google: intenção por WhatsApp ou telefone. Meta: nenhum, porque o endereço revela o assunto |

**Uso das colunas:** pesquisa do Google pode levar a qualquer das 11 páginas, conforme o termo. Meta, só com conteúdo educativo e só para caminhos aprovados: hoje, a página inicial. As UTMs da Meta nas páginas de tema ficam prontas, mas só devem ser usadas depois da aprovação em `CHECKLIST-PRIVACIDADE.md`, seção 3. Mesmo sem o Pixel, quem anuncia escolhe o destino, e a Meta sabe para qual página o clique foi. O bloqueio do site não muda isso.

A página 404 e `/privacidade` não são destino de campanha e nunca carregam tags, mesmo com aceite.

**Regra dos códigos:** `utm_source` com `google`, `meta`, `facebook` ou `instagram`; campanha e conteúdo com uma letra e até quatro números. Não use tema, nome, telefone ou termo pesquisado. Fora desse padrão, o Pixel não carrega, para não enviar dado pessoal que esteja no endereço.

**Identificadores de clique:** só são aceitos uma vez cada, com letras, números, `-` e `_`, ao menos um número e de 20 a 200 caracteres (500 no `fbclid`). Fora disso, o do Google é ignorado e o da Meta impede o Pixel. O formato barra texto livre, telefone e CPF, mas não prova que o valor seja inofensivo.

`gclid`, `gbraid`, `wbraid` e `fbclid` são acrescentados pelas plataformas. O site não os grava nem os copia para links. A Cloudflare os mantém ao redirecionar `/pagina.html` e `/pagina/` para `/pagina`.

## Limites de conteúdo

- **Google Search:** descreva a informação da página ("documentos para usucapião", "como ler uma nota devolutiva"). Não prometa resultado, prazo, gratuidade ou desconto.
- **Meta:** só impulsione conteúdo educativo, sem oferta de serviço. Não presuma a situação de quem lê ("você está sem escritura?").
- Sem remarketing, lista de clientes, público semelhante ou segmentação por problema jurídico.

## O que cada plataforma recebe

| | Google Ads | Meta Pixel |
|---|---|---|
| Quando carrega | Só depois do aceite específico, nas 11 páginas | Só depois do aceite específico, na página inicial |
| Eventos | `conversion`, um por ativação de WhatsApp ou telefone | `PageView`, um por carregamento, e `Contact`, um por ativação |
| Endereço informado | Só `https://www.justiniano.adv.br/`, mais o identificador do clique, se houver | O endereço da página inicial e o da anterior, que o Pixel lê sozinho |
| Desligado | Personalização, Analytics e conversões otimizadas | Eventos automáticos e correspondência avançada |

**Meta nas páginas de tema: bloqueada.** O Pixel lê sozinho o endereço, e `/inventario` ou `/usucapiao` revela à Meta o assunto consultado. Por isso ele só funciona na página inicial, e também não carrega ali se a página anterior, um parâmetro ou um fragmento puder indicar o assunto. O aceite do visitante não muda isso, nem elimina as restrições da própria plataforma. Tecnicamente, um anúncio da Meta poderia abrir uma página de tema, mas a visita e o contato não seriam medidos, e esse destino ainda não está aprovado. A decisão de 25/12/2026, de usar o Pixel nas 11 páginas, foi suspensa em 27/12/2026. Para liberar, é preciso a validação descrita em `CHECKLIST-PRIVACIDADE.md`, seção 3.

O link do WhatsApp leva só o número do escritório: UTMs, textos e assunto da página nunca entram nele. Copiar ou restaurar a mensagem sugerida, exibir o mapa, abrir rotas e avaliar não contam como ativação, e exibir o mapa não autoriza publicidade.

**O que os números significam:** alguém ativou um link do WhatsApp ou do telefone. Não é mensagem enviada, ligação atendida, contato recebido nem contratação. Recusas, bloqueadores e navegadores reduzem a contagem, e a atribuição nunca será completa.

## Roteiro de ativação

Pare se algum passo falhar.

1. **Política.** Resolva as pendências de `src/paginas/privacidade.html`: controlador, fornecedores, retenção, transferência internacional e canal de direitos. Só depois da aprovação jurídica registre `"situacao":"aprovada"` e a data real em `"dataRevisao"`, na primeira linha (`CHECKLIST-PRIVACIDADE.md`, seção 4). Com a minuta, o build recusa `ads.ativo: true`.
2. **Google Ads.** Crie duas ações de conversão do site, uma para WhatsApp e outra para telefone: **secundárias**, contagem **"Uma"**, sem valor. Desative as conversões otimizadas e a coleta automática de dados fornecidos pelo usuário. Copie o ID (`AW-` e números) e o rótulo de cada ação.
3. **Meta.** Crie o Pixel no Gerenciador de Eventos. Desative a correspondência avançada automática e os eventos sem código. Não ative a API de Conversões.
4. **Configuração.** Preencha `ads` em `site.config.json`. Para usar um fornecedor só, deixe o outro vazio:

```json
"ads": {
  "ativo": true,
  "host": "www.justiniano.adv.br",
  "google": {"id": "(ID AW)", "rotuloWhatsApp": "(rótulo)", "rotuloTelefone": "(rótulo)"},
  "meta": {"pixelId": "(só números)"},
  "versaoPreferencias": 1
}
```

   Esses IDs são públicos. Nunca coloque token, senha ou chave de API nesse arquivo.

5. **Build.** Rode `npm run build` e leia os avisos. Um ID inválido desliga só o fornecedor afetado. Depois, `npm run test:anuncios`. O primeiro teste passa a falhar de propósito, porque confere que o site está desligado: ajuste-o na mesma alteração.
6. **Publicação autorizada.** As tags só funcionam em `https://www.justiniano.adv.br`. Prévias e localhost não disparam nada.
7. **Google Tag Assistant.** Abra uma página de tema pelo Tag Assistant. Confira, nesta ordem: nenhuma tag antes do aceite; depois, consentimento padrão negado e atualização só de `ad_storage` e `ad_user_data`; uma conversão por clique, com o rótulo do canal. No painel de rede, confirme que o endereço enviado é só a página inicial e que o título é "Site".
8. **Meta Events Manager > Testar eventos.** Na inicial, confira um `PageView` e um `Contact` por clique, sem eventos automáticos nem dados pessoais. Em uma página de tema, confira que nada é enviado.
9. **Se algo sair do previsto**, volte `ads.ativo` para `false` e publique. Isso retira as tags e o painel.

Mudou a finalidade, o fornecedor ou as páginas em que ele funciona? Aumente `versaoPreferencias` na mesma alteração: todos os visitantes serão perguntados de novo. A escolha vale 180 dias, prazo a confirmar pelo responsável (`VALIDADE_DIAS`, em `scripts/anuncios.mjs`), contados da resposta: reabrir o site não renova. Ao vencer, mesmo com a página aberta, o envio para, os cookies acessíveis são apagados e a pergunta volta. O clique feito depois do vencimento não conta, nem após um novo aceite.

## Conferir na Cloudflare, sem alterar a zona

- [ ] **DNS e domínio:** `www.justiniano.adv.br` ligado ao Worker `site-justiniano-adv`, sem registro concorrente.
- [ ] **SSL/TLS:** certificado ativo, HTTPS obrigatório e nenhum ciclo de redirecionamento.
- [ ] **Redirecionamentos:** `http://` e o domínio sem `www` levam ao endereço final com caminho e parâmetros. Teste: `https://justiniano.adv.br/usucapiao?gclid=TESTE&utm_source=google`.
- [ ] **WAF:** nenhuma regra desafia visitas com `gclid` ou `fbclid`, nem os robôs do Google e da Meta que conferem o destino.
- [ ] **Cache:** nenhuma regra guarda HTML por muito tempo ou separa o cache por `gclid`.
- [ ] **CSP:** uma única linha `Content-Security-Policy` por resposta. Nenhuma Transform Rule acrescenta outra.
- [ ] **Tags duplicadas:** Zaraz, Google Tag Gateway, Web Analytics, Cloudflare Apps e Snippets desligados. Confira também se não há contêiner GTM antigo. O código não usa GTM.

## O que já foi testado e o que depende das contas

| Testado neste projeto, com IDs fictícios e SDKs simulados | Só com IDs, contas e site publicado |
|---|---|
| Desligado, primeira visita, recusa, só Google, só Meta, ambos, revogação, nova visita, outra aba, armazenamento bloqueado e escolha que vence com a página aberta | Recebimento das conversões e dos eventos nas contas |
| 11 destinos, 404 e privacidade; prévia, localhost e bloqueador | O que os SDKs verdadeiros enviam por conta própria |
| Um evento por ação, inclusive toque duplo e teclado | Se a CSP cobre todos os destinos reais, inclusive domínios do Google por país |
| CSP por página e redirecionamento com parâmetros no Wrangler local | DNS, certificado, WAF e regras do painel |

## Fontes

- [Google: CSP para tags](https://developers.google.com/tag-platform/security/guides/csp)
- [Google: parâmetros da página no gtag.js](https://developers.google.com/analytics/devguides/collection/ga4/views)
- [Meta: configuração avançada do Pixel](https://developers.facebook.com/documentation/meta-pixel/advanced.md)
- [Meta: eventos padrão](https://developers.facebook.com/documentation/meta-pixel/reference)
- [Cloudflare: cabeçalhos em arquivos estáticos](https://developers.cloudflare.com/workers/static-assets/headers/)

As páginas do Google e da Meta foram consultadas só por resumo de busca. Releia-as antes de ativar.
