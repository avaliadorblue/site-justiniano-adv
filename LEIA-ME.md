# Site da Justiniano Advocacia e Consultoria

HTML estático, sem banco de dados. Um Worker pequeno (`servidor/`) responde só a `/api/*` e fica inativo sem configuração. Requer Node.js 22.18 ou mais novo para gerar e publicar.

A pasta `docs/` e o `RELATORIO-FINAL.md`, citados aqui e em comentários do código, são documentos internos e não estão neste repositório. Consulte-os antes de publicar ou ativar anúncios.

## Publicar

1. `npm ci` (só na primeira vez; instala exatamente as versões do `package-lock.json`)
2. `npx wrangler login` (só na primeira vez; abre o navegador)
3. `npm run deploy` (gera `dist/`, confere e publica na Cloudflare)

Para ver no computador antes: `npm run preview` e abrir http://localhost:8787.
As páginas não funcionam corretamente com duplo clique no arquivo: use o preview.

Alternativa sem terminal: no painel da Cloudflare, criar um projeto do Pages por envio direto e enviar a pasta `dist/`. Assim, as rotas `/api/*` não existem.

## Alterar

| O quê | Onde |
|---|---|
| Número do WhatsApp, telefone exibido, Instagram, perfil no Google e domínio | `site.config.json` |
| Saudação do WhatsApp de cada página | `saudacao`, na primeira linha do arquivo em `src/paginas/` |
| Bloco "Copiar resumo" e "Abrir WhatsApp" (todos os formulários) | `src/parciais/resumo.html` |
| Barra "Contato rápido" (texto do botão de cada página) | `barra`, na primeira linha do arquivo em `src/paginas/` |
| Botões de contato direto | `src/parciais/contato-direto.html` |
| Aviso exibido depois de abrir o WhatsApp | `src/parciais/aviso-whatsapp.html` e `src/site.js` |
| Texto de uma página | `src/paginas/` |
| Logo (todas as páginas) | `src/assets/logo.svg`, símbolos `logo-monograma` e `logo-nome` |
| Fotos | `src/assets/`; o build recusa referência a arquivo que não existe, mesmo em comentário |
| Formação do advogado (todas as páginas) | `src/parciais/formacao.html` |
| Página inicial | `src/paginas/index.html` |
| Página geral de regularização (antiga inicial) | `src/paginas/regularizacao-de-imoveis.html` |
| Rodapé: advogado, OAB e aviso legal | `src/parciais/identificacao.html` |
| Aviso de privacidade (página, em minuta) | `src/paginas/privacidade.html` |
| Aviso curto antes do formulário | `src/parciais/aviso-privacidade.html` |
| Google, Meta e newsletter (desativados) | Variáveis de ambiente: `TRACKING_SETUP.md` |

Depois de qualquer alteração, rode `npm test` e, se tudo passar, `npm run deploy`. Não edite `dist/`: ela é refeita a cada build.
A variável de ambiente `WHATSAPP_NUMERO`, se definida no build, vale mais que o `site.config.json` só para o WhatsApp. O telefone de voz vem sempre de `telefoneExibido`.

## Privacidade

As respostas da triagem ficam só na memória da página. O link do WhatsApp leva apenas a saudação, que revela o assunto da página; o resumo sai do site somente se o visitante copiar e colar. Depois do envio, o WhatsApp e o escritório tratam a mensagem.

Os textos jurídicos foram revistos e aguardam aprovação do advogado responsável: veja o antes e depois em `docs/revisao-comunicacao.md`. O build recusa a volta das alegações retiradas.

O aviso de privacidade é uma **minuta**: não publique como versão final antes de resolver `docs/pendencias-privacidade.md`. A análise de finalidade e hipótese legal está em `docs/matriz-privacidade.md`. A pasta `docs/` não vai para o site.

Para a versão final em `src/paginas/privacidade.html`: preencha os itens com `data-pendente` e retire essa marca, troque `"situacao": "minuta"` por `"situacao": "aprovada"` na primeira linha e atualize a data em "Versão deste aviso". O build então retira o aviso de minuta e o `noindex` e inclui a página no sitemap.

## Títulos e indexação

Cada página define `<title>` e `description` uma vez. O build copia os dois para o Open Graph e gera `canonical` e `og:url` a partir do nome do arquivo. O verificador recusa títulos repetidos, endereços trocados, imagem social ausente, JSON-LD inválido e sitemap com página `noindex`. A tabela de títulos e o método para comparar CTR estão em `docs/indexacao.md`.

## Desempenho

O CSS fica dentro de cada página e é minificado no build. Colocá-lo em arquivo separado foi testado e deixou a primeira visita mais lenta. Medições, condições e decisões estão em `docs/desempenho.md`. Estilo usado por uma só página fica em parcial próprio, como `estilos-linha-do-tempo.css`.

## Testes

O build e a publicação não precisam de navegador. Para os testes, instale o Chromium uma vez: `npx playwright install chromium`.

| Comando | O que faz |
|---|---|
| `npm run build` | Gera `dist/` e roda as verificações estáticas |
| `npm run tipos` | `tsc --noEmit` no código do navegador e do Worker |
| `npm run lint` | ESLint em todo o projeto |
| `npm run test:estatico` | Confirma que o build e o verificador reprovam erros simulados e testa a API sem rede; não usa navegador |
| `npm run test:comportamento` | Contato, triagem, FAQ, menu, barra, sem JavaScript, falhas simuladas, medição, rotas e mídia simulada |
| `npm run test:acessibilidade` | axe-core e percurso por teclado, em celular e computador |
| `npm test` | Todos os anteriores |
| `npm run test:provas` | Reintroduz erros antigos em cópias e exige que os testes os detectem |

Os testes usam o Wrangler local, dados sintéticos e nenhum acesso externo a partir das páginas. Cobertura, versões, resultados e limites: `docs/testes.md`.

## Sem JavaScript

Links, telefone, navegação e FAQ funcionam direto do HTML. O menu, o FAQ recolhível e "Organizar informações" só são ativados no fim de `site.js`; se ele falhar, a página continua utilizável.

## Medição e anúncios

Cada ação gera um único evento `site:medicao` em `window`. Ele não sai do navegador, não fica guardado e não usa `dataLayer`. Google, Meta e newsletter estão **desativados** até existirem variáveis de ambiente e aprovação. Eventos, consentimento, configuração e testes: `TRACKING_SETUP.md`.

`whatsapp_tentativa` indica que alguém tocou no botão. **Não é contato recebido.** O número de conversas reais vem da contagem feita no atendimento.

Migração dos nomes antigos (`formulario_whatsapp` e `clique_whatsapp`) e conciliação com o atendimento: `docs/medicao.md`.
