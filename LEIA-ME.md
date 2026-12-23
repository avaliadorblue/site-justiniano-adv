# Site da Justiniano Advocacia e Consultoria

HTML estático, sem servidor e sem banco de dados. Requer Node.js 22 ou mais novo só para gerar e publicar.

## Publicar

1. `npm install` (só na primeira vez)
2. `npx wrangler login` (só na primeira vez; abre o navegador)
3. `npm run deploy` (gera `dist/`, confere e publica na Cloudflare)

Para ver no computador antes: `npm run preview` e abrir http://localhost:8787.
As páginas não funcionam corretamente com duplo clique no arquivo: use o preview.

Alternativa sem terminal: no painel da Cloudflare, criar um projeto do Pages por envio direto e enviar a pasta `dist/`.

## Alterar

| O quê | Onde |
|---|---|
| Número do WhatsApp, telefone exibido, Instagram, perfil no Google e domínio | `site.config.json` |
| Texto de uma página | `src/paginas/` |
| Formação do advogado (todas as páginas) | `src/parciais/formacao.html` |
| Página inicial | `src/paginas/index.html` |
| Página geral de regularização (antiga inicial) | `src/paginas/regularizacao-de-imoveis.html` |
| Rodapé: advogado, OAB e aviso legal | `src/parciais/identificacao.html` |
| Google Tag Manager, Google Ads, Meta | `src/parciais/rastreamento.html` |

Depois de qualquer alteração, rode `npm run deploy`. Não edite `dist/`: ela é refeita a cada build.
A variável de ambiente `WHATSAPP_NUMERO`, se definida no build, vale mais que o `site.config.json`.

## Eventos para anúncios

Cada evento entra em `window.dataLayer` e também dispara `site:<evento>` em `window`.

| Evento | Quando |
|---|---|
| `formulario_whatsapp` | Formulário válido enviado (use como conversão) |
| `formulario_inicio` | Primeira resposta preenchida |
| `formulario_erro` | Tentativa com campo obrigatório faltando |
| `clique_whatsapp` | Clique em botão de WhatsApp fora do formulário |
| `clique_telefone` | Clique no telefone |
| `clique_instagram` | Clique no Instagram |
| `clique_google` | Clique no mapa ou no perfil do Google |

Todos levam `area_juridica` e `pagina`. Nome, telefone e resumo do caso nunca são enviados.
Ao instalar Google Ads ou Meta, inclua antes aviso e consentimento de cookies (LGPD).
