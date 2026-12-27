# Site da Justiniano Advocacia e Consultoria

HTML estático, sem banco de dados e sem código no servidor. Requer Node.js 22.18 ou mais novo para gerar e publicar.

A pasta `docs/` e o `RELATORIO-FINAL.md`, citados aqui e em comentários do código, são documentos internos e não estão neste repositório. Consulte-os antes de publicar ou ativar anúncios.

## Publicar

1. `npm ci` (só na primeira vez; instala exatamente as versões do `package-lock.json`)
2. `npx wrangler login` (só na primeira vez; abre o navegador)
3. `npm run deploy` (gera `dist/`, confere e publica na Cloudflare). **Recusa enquanto o aviso de privacidade for minuta**

Para ver no computador antes: `npm run preview` e abrir http://localhost:8787.
As páginas não funcionam corretamente com duplo clique no arquivo: use o preview.

Alternativa sem terminal: no painel da Cloudflare, criar um projeto do Pages por envio direto e enviar a pasta `dist/`. Antes, rode `node scripts/guarda-publicacao.mjs` e só envie se ele passar.

**A guarda só protege `npm run deploy`.** Push ou merge no `main` (a Cloudflare publica sozinha), `npx wrangler deploy` direto e envio manual ao Pages não passam por ela. Confira antes o `CHECKLIST-PRIVACIDADE.md`. As prévias ficam livres, para a revisão.

## Alterar

| O quê | Onde |
|---|---|
| WhatsApp e mensagem sugerida (até 200 caracteres), telefone, endereço, horário, cidades atendidas, mapa, avaliações, Instagram, perfil no Google e domínio | `site.config.json` (conferido por `scripts/local.mjs`) |
| Mapa (só depois do clique), rotas e convite para avaliar, no rodapé de todas as páginas | `src/parciais/mapa-avaliacao.html` e `src/site.js` |
| Localização e contato da página inicial | `src/parciais/localizacao.html` |
| Aviso, "Abrir WhatsApp" e "Ligar" (o outro link direto do WhatsApp é "Abrir de novo", no aviso posterior) | `src/parciais/aviso-contato.html` |
| Texto ao lado do contato, campo da mensagem e botões de copiar e restaurar | `src/parciais/editor.html` |
| Barra "Contato rápido" (celular) e botão redondo | `src/parciais/contato-rapido.html` |
| Menu sem JavaScript | `src/parciais/menu-reserva.html`; os links vêm do menu móvel de cada página |
| Cabeçalhos de segurança e cache | `src/_headers` |
| Aviso exibido depois de abrir o WhatsApp | `src/parciais/aviso-whatsapp.html` e `src/site.js` |
| Texto de uma página | `src/paginas/` |
| Logo (todas as páginas) | `src/assets/logo.svg`, símbolos `logo-monograma` e `logo-nome` |
| Fotos | `src/assets/`; o build recusa referência a arquivo que não existe, mesmo em comentário |
| Formação do advogado (todas as páginas) | `src/parciais/formacao.html` |
| Página inicial | `src/paginas/index.html` |
| Página geral de regularização (antiga inicial) | `src/paginas/regularizacao-de-imoveis.html` |
| Rodapé: advogado, OAB e aviso legal | `src/parciais/identificacao.html` |
| Aviso de privacidade (página, em minuta) | `src/paginas/privacidade.html`; pendências em `CHECKLIST-PRIVACIDADE.md` |
| Google Ads e Meta (desligados) | `ads`, em `site.config.json`: `CAMPANHAS.md` |

Depois de qualquer alteração, rode `npm test` e, se tudo passar, `npm run deploy`. Não edite `dist/`: ela é refeita a cada build, inclusive na Cloudflare (`npm run build`). Ela está no `.gitignore`. A cópia antiga, versionada antes disso, não é usada na publicação e pode sair do Git em uma etapa própria.

**WhatsApp e telefone podem ser números diferentes.** O WhatsApp vem de `whatsapp`, com 55 + DDD + número. A ligação e o telefone exibido vêm de `telefoneExibido`. Hoje os dois usam o mesmo número; antes de trocar um, confira se o outro também muda.

A variável de ambiente `WHATSAPP_NUMERO`, se definida no build, substitui só o `whatsapp`, em todas as páginas. Aceita espaços e sinais, mas exige o 55. Ela não altera o telefone de voz e não aparece no `site.config.json`: se o número publicado parecer errado, confira também as variáveis do painel da Cloudflare.

## Privacidade

O link do WhatsApp leva só o número (`https://wa.me/551148133970`): nunca texto, assunto da página, UTM ou origem. O build recusa qualquer parâmetro. As páginas com aviso têm duas ações de WhatsApp: "Abrir WhatsApp", junto do aviso, e "Abrir de novo", depois da tentativa. A privacidade não tem nenhuma e leva ao aviso da inicial. Nos fontes, use `{{CONTATO}}` nos atalhos; `{{WA}}` só é aceito em `aviso-contato.html` e `aviso-whatsapp.html`, junto do aviso.

A mensagem sugerida (`mensagemWhatsApp`) já vem escrita no campo das 11 páginas com atendimento. Ela pode ser editada, copiada ou restaurada; se for apagada, não volta sozinha. O campo não tem formulário nem nome, não é gravado e só vai para a área de transferência quando a pessoa toca em "Copiar mensagem". Sem JavaScript, o texto continua selecionável. Depois do envio, o WhatsApp e o escritório tratam a mensagem.

Os textos jurídicos foram revistos e aguardam aprovação do advogado responsável: veja o antes e depois em `docs/revisao-comunicacao.md`. O build recusa a volta das alegações retiradas.

O aviso de privacidade é uma **minuta**: não publique como versão final antes de resolver `CHECKLIST-PRIVACIDADE.md`. A análise de finalidade e hipótese legal está em `docs/matriz-privacidade.md`. A pasta `docs/` não vai para o site.

Itens a definir não aparecem na página: ficam no `CHECKLIST-PRIVACIDADE.md`, e o build recusa "a confirmar" em texto publicado. Para a versão final em `src/paginas/privacidade.html`, depois da aprovação do controlador, registre na primeira linha `"situacao":"aprovada"` e a data real da revisão em `"dataRevisao":"AAAA-MM-DD"`. O texto de "Versão deste aviso" sai desses dados. O build recusa data impossível ou futura e qualquer frase de minuta que tenha sobrado; se tudo estiver certo, retira o aviso de minuta e o `noindex` e inclui a página no sitemap.

## Títulos e indexação

Cada página define `<title>` e `description` uma vez. O build copia os dois para o Open Graph e gera `canonical` e `og:url` a partir do nome do arquivo. O verificador recusa títulos repetidos, endereços trocados, imagem social ausente, JSON-LD inválido e sitemap com página `noindex`. A tabela de títulos e o método para comparar CTR estão em `docs/indexacao.md`.

Nas páginas de serviço, a primeira linha traz o nome legível do serviço: `<!--pagina {"tema": "Inventário de imóveis"}-->`. Dele saem a trilha visível (`src/parciais/trilha.html`) e o JSON-LD de serviço e trilha, gerado em `scripts/build.mjs`. O escritório e o advogado ficam só em `src/parciais/empresa.html`. O título vai até 60 caracteres: tema, Itu/SP e marca curta.

Para citar uma lei com link, escreva `{{ATO cc|Código Civil, art. 1.245}}`. As chaves e os endereços oficiais estão na lista `ATOS`, em `scripts/build.mjs`. Com os atos citados, o build monta a lista "Fontes oficiais citadas", ao lado das perguntas frequentes (`{{FONTES}}`; os nomes ficam em `NOMES`). O build recusa link para fonte não oficial.

Para exibir a revisão jurídica de um tema, registre-a na linha da página em `REVISAO-EDITORIAL.md` e acrescente à primeira linha do arquivo `"revisao": {"data": "AAAA-MM-DD", "revisor": "Nome de quem revisou"}`. Data futura, impossível ou sem registro no caderno interrompe o build. Não preencha sem a revisão ter ocorrido.

## Desempenho

O CSS fica dentro de cada página e é minificado no build. Colocá-lo em arquivo separado foi testado e deixou a primeira visita mais lenta. Medições, condições e decisões estão em `docs/desempenho.md`. Enquanto a Montserrat não chega, o texto usa uma fonte do aparelho com a largura ajustada ("Montserrat Reserva", em `src/parciais/fontes.html`), para as linhas não mudarem de lugar. Estilo usado por uma só página fica em parcial próprio, como `estilos-linha-do-tempo.css`.

## Trabalhar no projeto

Para instalar, gerar, testar o build e ver no computador, nesta ordem:

```bash
npm ci
```

```bash
npm run build
```

```bash
node --test scripts/testar.mjs
```

```bash
npm run preview
```

`scripts/testar.mjs` altera cópias em `.testes/`, nunca o site: parciais em ciclo ou incompletos, arquivos em CRLF, links e imagens ausentes, link do WhatsApp com mensagem e os demais erros que o build precisa recusar.

**Dependências:** atualize em uma etapa própria, sem mudança de texto ou visual junto. Altere `package.json` e `package-lock.json` juntos, com `npm install`, e rode `npm test` antes de seguir. O Tailwind fica na versão 3: a 4 muda a configuração e o CSS gerado e pede uma migração à parte. Para uma revisão futura: `@playwright/test` está fixo em 1.63.0, ao contrário dos demais pacotes, que usam `^`. Ao mudar essa versão, reinstale o Chromium e rode todas as suítes.

**Foco do teclado:** a regra está só em `estilos-comuns.css`. Não escreva `:focus-visible` em outro arquivo.

## Licenças

| Item | Origem | Condição |
|---|---|---|
| `cormorant-garamond.woff2` (v21) e `montserrat.woff2` (v31) | Google Fonts, recorte latino, sem alteração | SIL Open Font License 1.1: o aviso de autoria e a licença acompanham cada cópia. Estão em `src/licencas.txt`, que o build publica em `/licencas.txt` |
| Traçado de `icone-whatsapp.txt` | Simple Icons | CC0 1.0: não exige aviso. A marca WhatsApp é da Meta e segue as regras de uso dela |

Ao trocar uma fonte, atualize `src/licencas.txt`. O build recusa a publicação sem esse arquivo.

## Testes

O build e a publicação não precisam de navegador. Para os testes, instale o Chromium uma vez: `npx playwright install chromium`.

| Comando | O que faz |
|---|---|
| `npm run build` | Gera `dist/` e roda as verificações estáticas |
| `npm run lint` | ESLint em todo o projeto |
| `node --test scripts/testar.mjs` | Exemplos isolados do build e do verificador; já incluído em `test:estatico` |
| `npm run test:estatico` | Confirma que o build e o verificador reprovam erros simulados; não usa navegador |
| `npm run test:comportamento` | Contato, mensagem sugerida, mapa, avaliação, FAQ, menu, barra, sem JavaScript, CSP, falhas simuladas, medição e rotas |
| `npm run test:anuncios` | Consentimento, tags e eventos com Google e Meta simulados (`scripts/testar-ads.mjs`) |
| `npm run test:acessibilidade` | axe-core e percurso por teclado, em celular e computador. Um teste por vez, para não falhar por falta de CPU |
| `npm test` | Todos os anteriores |
| `npm run test:provas` | Reintroduz erros antigos em cópias e exige que os testes os detectem |

Os testes usam o Wrangler local, dados sintéticos e nenhum acesso externo a partir das páginas. Cobertura, versões, resultados e limites: `docs/testes.md`.

## Sem JavaScript

Links, telefone, navegação e FAQ funcionam direto do HTML. O menu vira um `details` nativo, e o cabeçalho rola com a página para não cobrir o texto. `site.js` acrescenta a classe `js` na última linha: se ele falhar, a página continua utilizável.

## Segurança

`src/_headers` define a política de conteúdo (CSP): só scripts, fontes, imagens e conexões do próprio site, e quadros só de `www.google.com`, para o mapa do rodapé, que existe em todas as páginas e só é pedido depois do clique. A exceção `'unsafe-inline'` vale apenas para estilos. Não escreva `<script>` nem `onclick` nas páginas: a política bloqueia, e o build recusa.

Se a Cloudflare injetar algo pelo painel (Web Analytics, Zaraz, ofuscação de e-mail, Rocket Loader), a política também bloqueia. Decida antes se o serviço é necessário e aprovado; só então ajuste a política. Os anúncios, quando aprovados e ligados, acrescentam no build só os domínios necessários, página por página.

## Conferir no painel da Cloudflare

- [ ] **Domínio:** `www.justiniano.adv.br` em Custom Domains do Worker `site-justiniano-adv`, com certificado ativo. Domínio raiz com regra 301 para `www`, mantendo caminho e parâmetros. Nenhum registro DNS concorrente.
- [ ] **Endereços técnicos:** `workers.dev` e um eventual `pages.dev` antigo. As prévias de branch já saem com `noindex`; confira o endereço `workers.dev` de produção.
- [ ] **HTTPS:** Always Use HTTPS, sem loop. Full (strict) só importa se houver outra origem. Depois disso, `Strict-Transport-Security` em uma só camada, começando com `max-age=300` até `31536000`, sem `includeSubDomains` nem `preload` antes de conferir todos os subdomínios.
- [ ] **WAF e cache:** eventos 429, desafios em HTML, `robots.txt`, `sitemap.xml` e `/assets/*`. Nenhuma Cache Rule guardando HTML por muito tempo.
- [ ] **Buscadores:** as regras de WAF não podem desafiar os robôs legítimos (Googlebot, Bingbot). Depois da publicação autorizada, envie o `sitemap.xml` no Search Console e rode o Rich Results Test na trilha (BreadcrumbList).
- [ ] **Antes e depois de cada publicação autorizada:** anote DNS, destino do deploy, certificado, HSTS, eventos do WAF e regras de cache. Depois confira a página inicial (200), um endereço inexistente (404) e um arquivo de `/assets/` (cache de um ano). Não mude regras da zona durante essa conferência.
- [ ] **Injeções:** Web Analytics, Zaraz e outras tags desligadas.

## Medição e anúncios

Abrir um link do WhatsApp ou do telefone gera um único evento `site:intencao_contato`, só com `canal` e `posicao`. Ele não sai do navegador. **Não é contato recebido**: o número de conversas reais vem da contagem feita no atendimento.

Google Ads e Meta Pixel estão **desligados** (`ads.ativo: false`). Nesse estado, `dist/` não tem painel, `medicao.js` nem domínio externo na CSP. O build recusa ligá-los enquanto o aviso de privacidade for minuta. A Meta fica bloqueada nas páginas de tema mesmo com aceite (`CHECKLIST-PRIVACIDADE.md`, seção 3).

| Parte | Arquivo |
|---|---|
| Validação dos IDs, validade da escolha e destinos da CSP | `scripts/anuncios.mjs` |
| Escolha do visitante, carregamento das tags e eventos | `src/medicao.js` |
| Painel e botão "Rever preferências" | `src/parciais/consentimento.html` e `src/parciais/identificacao.html` |
| Páginas de destino, UTMs, ativação e conferência no painel | `CAMPANHAS.md` |

A versão anterior, com GTM, API da Meta no servidor e newsletter, foi retirada. Ela está no histórico do Git, no branch `feat/martech-tracking-setup`.
