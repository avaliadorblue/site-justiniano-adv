# Rastreamento, consentimento e captura de contatos

Tudo aqui está **desligado por padrão**. Sem variáveis preenchidas, o site publicado não tem banner, Pixel, tag do Google nem formulário de newsletter, e as rotas `/api` não enviam nada.

O build também recusa ligar qualquer item sem `RASTREAMENTO_APROVACAO` preenchida ou enquanto o aviso de privacidade estiver em minuta.

## 1. Onde cada parte fica

| Parte | Arquivo |
|---|---|
| Ponto único de eventos | `src/rastreamento/tracking.ts` |
| Google (GTM ou GA4 e Ads) e Consent Mode v2 | `src/rastreamento/google.ts` |
| Pixel da Meta | `src/rastreamento/meta.ts` |
| Escolha do visitante | `consentimento.ts` e `painel.ts`, em `src/rastreamento/`; texto em `src/parciais/midia-escolha.html` |
| UTMs, primeiro e último toque | `src/rastreamento/atribuicao.ts` |
| Formulário e modal de newsletter | `src/rastreamento/newsletter.ts`, `src/parciais/newsletter.html` e `newsletter-form.html` |
| Rotas da API (Worker) | `servidor/` |
| Regras comuns, como páginas sem marketing | `src/compartilhado/regras.ts` |
| Leitura e validação das variáveis públicas | `scripts/ambiente.mjs` |

## 2. Variáveis de ambiente

O projeto não usa Next.js. O prefixo `PUBLIC_` equivale a `NEXT_PUBLIC_`: o valor é gravado nas páginas e qualquer pessoa pode vê-lo. **Nunca coloque um segredo em uma variável `PUBLIC_`.**

### No build

Cloudflare: Worker `site-justiniano-adv` > Settings > Build > Variables and secrets. No computador: `.dev.vars`.

| Variável | Conteúdo |
|---|---|
| `RASTREAMENTO_APROVACAO` | Quem aprovou e a data. Obrigatória para ligar qualquer item |
| `PUBLIC_GTM_ID` | `GTM-…`. Se preenchida, o site não carrega GA4 nem Ads direto: configure-os no Tag Manager |
| `PUBLIC_GA4_ID` | `G-…` |
| `PUBLIC_GOOGLE_ADS_ID` e `PUBLIC_GOOGLE_ADS_CONVERSION_LABEL` | `AW-…` e o rótulo da conversão. Só juntas |
| `PUBLIC_META_PIXEL_ID` | Só números. **Cadastre também no Worker**, para a API de Conversões |
| `PUBLIC_CONSENT_MODE` | `avancado` (padrão) ou `basico`. Veja a seção 3 |
| `PUBLIC_NEWSLETTER` | `1` mostra o formulário no fim das páginas de tema e da inicial |
| `PUBLIC_NEWSLETTER_MODAL` | `1` liga também o modal de saída, só em computador |

### No Worker

Segredos: `npx wrangler secret put NOME`, ou Settings > Variables and Secrets, tipo Secret.

| Variável | Tipo | Conteúdo |
|---|---|---|
| `META_CAPI_ACCESS_TOKEN` | Segredo | Token da API de Conversões |
| `EMAIL_MARKETING_API_KEY` | Segredo | Chave do provedor de e-mail |
| `EMAIL_MARKETING_LIST_ID` | Segredo | ID da lista. No Resend, ID do segmento |
| `EMAIL_MARKETING_PROVIDER` | Texto | `brevo`, `activecampaign`, `mailchimp` ou `resend` |
| `EMAIL_MARKETING_API_URL` | Texto | Só ActiveCampaign: `https://SUACONTA.api-us1.com` |
| `PUBLIC_META_PIXEL_ID` | Texto | O mesmo do build |
| `META_CAPI_TEST_EVENT_CODE` | Texto | Só durante testes. **Apague depois** |
| `META_GRAPH_VERSION` | Texto | Padrão `v26.0` |

`keep_vars` no `wrangler.jsonc` evita que uma publicação apague as variáveis de texto do painel. As prévias de branch têm configuração própria: segredos com `npx wrangler preview secret put NOME`.

### No computador

```bash
cp .env.example .dev.vars
```

Preencha e rode `npm run preview`. O Git ignora `.dev.vars`. Não faça commit de `dist/` gerada com IDs de teste.

## 3. Consentimento

Antes de qualquer tag, os quatro sinais do Consent Mode v2 (`ad_storage`, `ad_user_data`, `ad_personalization`, `analytics_storage`) começam em `denied`. A escolha fica no `localStorage` e pode ser revista em "Preferências de privacidade", no rodapé.

| Escolha | Google | Meta |
|---|---|---|
| Nenhuma, ou "Rejeitar não essenciais", modo `avancado` | Carrega com tudo negado: avisos sem cookies, para estimativas | Não carrega |
| Nenhuma, ou "Rejeitar não essenciais", modo `basico` | Não carrega antes de um aceite | Não carrega |
| Só Analytics | `analytics_storage` liberado | Não carrega |
| Só Marketing | `ad_storage`, `ad_user_data` e `ad_personalization` liberados; remarketing | Pixel e API de Conversões |
| Aceitar tudo | Tudo | Pixel e API de Conversões |

No modo `avancado`, o Google recebe a página visitada e dados técnicos, como o IP, **antes da escolha**. Decida com o responsável pela privacidade se isso é aceitável. O texto do aviso muda conforme o modo.

Ao retirar a autorização, os cookies acessíveis são apagados e a página recarrega. Se houver rascunho escrito, a pessoa decide quando recarregar.

**Inventário:** Pixel, API de Conversões, remarketing, personalização e dados para conversões otimizadas ficam desligados nessa página, mesmo com aceite. A política do Google trata serviços ligados a luto como sensíveis e não permite públicos próprios. A lista está em `PAGINAS_SEM_MARKETING`.

**Outra pergunta:** ao mudar a finalidade ou o texto do banner, altere `TEXTO_ESCOLHA` em `scripts/ambiente.mjs`. A pergunta volta a todos. Trocar IDs ou o modo já faz isso.

## 4. Eventos

| Gatilho | GA4 / GTM | Meta | Parâmetros |
|---|---|---|---|
| Página aberta | `page_view` | `PageView` | `page_title`, `page_location` só com UTMs (e `gclid`/`fbclid` com aceite) |
| Página de tema aberta | `view_item` | `ViewContent` | Nome da área, ID da página, categoria `direito_imobiliario` |
| Primeiro toque em WhatsApp por visita à página | `generate_lead` | `Lead` (Pixel e servidor) | `method: whatsapp`, `lead_status: tentativa`, `posicao`, `event_id` |
| Primeiro toque no telefone por visita à página | `generate_lead` | `Lead` (Pixel e servidor) | `method: telefone`, `lead_status: tentativa`, `posicao`, `event_id` |
| Newsletter, só depois do `200` da API | `generate_lead` | `Lead` (Pixel e servidor) | `method: newsletter`, `lead_status: cadastro_confirmado`, `event_id` |
| Rolagem de 50% e 90% | `scroll_50`, `scroll_90` | `Scroll50`, `Scroll90` | |
| 60 segundos com a aba à vista | `tempo_60s` | `Tempo60s` | |

Google Ads direto: `generate_lead` também envia `conversion`, com `transaction_id` igual ao `event_id`. O remarketing usa um `page_view` só para `AW-…`, com aceite de marketing.

- **`tentativa` não é contato recebido.** O site sabe que a pessoa tocou no botão, não que enviou a mensagem.
- **Sem duplicidade:** Pixel e servidor usam o mesmo `event_id`. O site não é SPA: cada rota é um carregamento, com um `page_view`.
- **Sem valor em `ViewContent`:** o site não informa preço, por causa das regras de publicidade da OAB.
- **Sem `AddToCart`, `InitiateCheckout` e `Purchase`:** o site não vende. Um novo evento de servidor precisa entrar em `EVENTOS_CAPI`.
- **Rascunho:** nada do que é escrito no rascunho é enviado, nem em SHA-256.
- **Dados em SHA-256:** só os da newsletter, com aceite de marketing. À Meta vão e-mail e nome, pelo servidor; ao Google, o e-mail. O servidor também sabe tratar telefone, mas nenhum formulário o envia.

## 5. Origem das visitas

São guardados `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `gclid` e `fbclid`.

- Antes da escolha, só na memória da página. Se a pessoa mudar de página sem escolher, a origem se perde.
- Com aceite de analytics ou marketing: primeiro toque por 90 dias (`localStorage`) e último toque até fechar a aba (`sessionStorage`).
- `gclid` e `fbclid` exigem aceite de marketing.
- Os campos ocultos (`primeira_utm_source`, `ultima_utm_source` etc.) entram no formulário de newsletter. O rascunho não os recebe porque nunca é enviado.

## 6. Newsletter

| Provedor | Comportamento |
|---|---|
| Brevo | Cria ou atualiza e põe na lista. Crie antes os atributos de texto `NOME`, `INTERESSES` e, para cada origem, `PRIMEIRA_…` e `ULTIMA_…` (ex.: `PRIMEIRA_UTM_SOURCE`, `ULTIMA_GCLID`) |
| Mailchimp | Confirmação por e-mail (`pending`). Crie os campos `P_SRC`, `P_MED`, `P_CAMP`, `P_TERM`, `P_CONT`, `P_GCLID`, `P_FBCLID` e os mesmos com `U_` |
| ActiveCampaign | Põe na lista; interesse e origem vão em uma nota do contato |
| Resend | Cria o contato e o põe no segmento. Não recebe interesse nem UTMs |

Proteções: campo invisível, tempo mínimo de 2 segundos, validação do e-mail, autorização obrigatória, mesma origem, limite de tamanho e 10 pedidos por minuto por IP. Erros são registrados sem dados pessoais.

O modal aparece no máximo uma vez a cada 30 dias, depois de 30 segundos, e nunca sobre o banner ou depois de uma interação com contato ou com rascunho escrito.

**Conteúdo:** o Provimento 205/2021 da OAB veda mala direta, salvo a clientes, pessoas de relação ou com autorização prévia, e sem oferta de serviços. Veda também a distribuição indiscriminada de material. Por isso o formulário oferece conteúdo informativo, sem brinde ou "isca".

## 7. Ligar

1. Resolva as pendências do aviso de privacidade e marque-o como `aprovada`. Com a newsletter, informe também o serviço de e-mail e o prazo de guarda.
2. Cadastre os segredos e variáveis do Worker.
3. Cadastre as variáveis de build e rode um novo build.
4. Confira a política de segurança (CSP): com IDs preenchidos, o build acrescenta em `dist/_headers` só os domínios dos serviços ligados. Abra o console do navegador e veja se há bloqueios; a lista foi testada apenas com provedores simulados. Frames de terceiros continuam bloqueados.
5. Faça os testes da seção 8 **antes** de ativar campanhas.

Para desligar, apague as variáveis de build e publique de novo. Para cortar a API na hora, apague `META_CAPI_ACCESS_TOKEN` e `EMAIL_MARKETING_API_KEY`.

### Nas plataformas

- **GA4:** na medição otimizada, desligue rolagens, cliques de saída, interações com formulário e "alterações de página com base em eventos do histórico". Marque `generate_lead` como evento principal e separe por `lead_status`.
- **Google Ads:** aceite os termos de dados do cliente e ligue conversões otimizadas pela tag do Google. Não importe do GA4 a mesma conversão.
- **GTM:** use gatilhos de evento personalizado com os nomes da seção 4. Defina `page_location` pela variável `endereco` da camada de dados. O site bloqueia HTML personalizado e pixels de fora do Google.
- **Meta:** desligue correspondência avançada automática e eventos automáticos. Não instale o mesmo Pixel por parceiro ou GTM.

## 8. Testar

### Google Tag Assistant

1. Abra [tagassistant.google.com](https://tagassistant.google.com), **Add domain**, informe o endereço do site e conecte. Com GTM, use **Visualizar** no contêiner.
2. Antes de escolher no banner, veja a aba **Consent**: os quatro sinais em `Denied` no evento de padrão.
3. Clique em **Aceitar tudo**: deve aparecer uma atualização com `Granted`.
4. Confira um `page_view` por página e um `view_item` nas páginas de tema.
5. Toque em WhatsApp: um `generate_lead` e, com Ads direto, uma `conversion`.
6. No GA4, confira em **Administrador > DebugView**.
7. Repita em janela anônima com **Rejeitar não essenciais**: nenhum sinal em `Granted`.

### Meta: Gerenciador de Eventos

1. No Pixel, abra **Testar eventos** e copie o código (`TEST…`).
2. Cadastre-o no Worker como `META_CAPI_TEST_EVENT_CODE`.
3. Abra o site pelo campo da própria tela, clique em **Aceitar tudo** e toque em WhatsApp.
4. Devem aparecer `PageView`, `ViewContent` e dois `Lead`, um do **Navegador** e um do **Servidor**, com o mesmo ID. Um deles é marcado como desduplicado.
5. Abra `/inventario` e repita: nada deve chegar.
6. **Apague `META_CAPI_TEST_EVENT_CODE`.**

### Rotas da API

Respostas esperadas: `204` na CAPI sem token e `503` na newsletter sem provedor; `403` para outra origem; `400` para dados inválidos; `429` acima do limite; `502` se o provedor falhar. O motivo aparece em **Workers > Logs**.

### Testes automáticos

```bash
npm test
```

Usam identificadores fictícios e provedores simulados. Não comprovam o recebimento em contas reais: isso só a seção 8 mostra.
