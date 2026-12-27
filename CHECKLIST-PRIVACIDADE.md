# Checklist de privacidade e publicação

Documento interno, fora de `src/`: não vai para o site. **O repositório é público:** registre aqui só a situação de cada item e onde a comprovação está guardada. Nunca coloque dados de clientes, contratos, documentos, senhas ou tokens.

**Situação: minuta.** Nenhum item jurídico foi confirmado. Marque um item só com a confirmação do responsável.

## 1. A confirmar pelo responsável

| | Item | O que decidir ou comprovar | Situação |
|---|---|---|---|
| [ ] | Controlador de fato | Quem decide sobre os dados: o advogado, como pessoa física, ou uma sociedade | Pendente |
| [ ] | Registro aplicável | Inscrição individual ou registro da sociedade na OAB e no CNPJ, se houver. Se houver sociedade, atualizar juntos `src/parciais/identificacao.html` (rodapé) e `src/parciais/empresa.html` (JSON-LD), mantendo Diego Justiniano da Silva, OAB/SP nº 376.601 | Pendente |
| [ ] | Contato para direitos | Canal para pedidos dos titulares. Hoje o aviso indica telefone e WhatsApp | Pendente |
| [ ] | Encarregado | Nome e contato, ou a hipótese de dispensa e o seu fundamento | Pendente |
| [ ] | Prazo ou critério de descarte | Um para cada operação da seção 2 | Pendente |
| [ ] | Provedores e países | Cloudflare, WhatsApp, Google (mapa) e telefonia: contrato ou termos aceitos, papel de cada um e países | Pendente |
| [ ] | Transferência internacional | Mecanismo aplicável a cada provedor, conforme a LGPD (arts. 33 a 36) e a regulamentação da ANPD em vigor | Pendente |
| [ ] | Texto do aviso | Leitura final de `src/paginas/privacidade.html` e data da revisão | Pendente |
| [ ] | Página de usucapião | Redação sobre justo título e boa-fé (art. 1.242 do Código Civil). Conferir também "Dispensa contrato e boa-fé", no extraordinário: o art. 1.238 fala em título | Pendente |
| [ ] | Convite para avaliar, no rodapé de todas as páginas, e mensagem sugerida para o WhatsApp | Compatibilidade com o Provimento 205/2021 e o Código de Ética | Pendente |

## 2. Operações: fundamento, prazo e comprovação

| | Operação | O que acontece hoje | A confirmar |
|---|---|---|---|
| [ ] | Registros de conexão | A Cloudflare recebe IP, navegador, página e horário. O site não tem servidor próprio nem grava registros | Fundamento, prazo, quem acessa os registros no painel e se há dever de guarda |
| [ ] | Mensagem sugerida | Já vem escrita e pode ser editada. A edição fica na memória da página: não é gravada nem enviada | Confirmar o texto do aviso |
| [ ] | Área de transferência | Recebe a mensagem só quando a pessoa toca em "Copiar mensagem". Outros aplicativos ou a sincronização do aparelho podem ter acesso | Suficiência do aviso ao lado do botão |
| [ ] | WhatsApp e telefone | O link leva só o número do escritório. Depois do envio, tratam os dados o serviço e o escritório | Fundamento, prazo das conversas e descarte de quem não contratou |
| [ ] | Mapa do Google | Está em todas as páginas e só é pedido depois do clique em "Exibir mapa do Google", com aviso antes. A escolha não é gravada e não autoriza publicidade | Fundamento e suficiência do aviso |
| [ ] | Escolhas opcionais (anúncios) | Desligadas. Se ligadas, o navegador guarda a resposta por fornecedor, a versão e a validade, por até 180 dias | Fundamento, prazo e **como comprovar o consentimento**: o registro fica só no aparelho do visitante, e o escritório não tem cópia |

## 3. Meta nas páginas de tema: bloqueada

O Pixel lê sozinho o endereço da página, e `/inventario` ou `/usucapiao` revela o assunto consultado. Ele só pode funcionar na página inicial e não carrega se a página anterior, um parâmetro ou um fragmento puder indicar o assunto. **O consentimento do visitante não elimina as restrições da plataforma** nem as regras da OAB.

- [ ] Validação expressa de privacidade, com nome, data e local da comprovação
- [ ] Validação das regras vigentes da Meta para dados sensíveis e serviços jurídicos
- [ ] Só com as duas: alterar `fornecedoresNa`, em `scripts/anuncios.mjs`, os textos do painel e do aviso, e aumentar `versaoPreferencias`

Decisão atual: **não autorizada**.

## 4. Como aprovar o aviso

1. Resolva as seções 1 e 2 e retire do texto qualquer pendência.
2. Na primeira linha de `src/paginas/privacidade.html`, registre a data real da revisão: `<!--pagina {"situacao":"aprovada","dataRevisao":"AAAA-MM-DD"}-->`.
3. Rode `npm test`. O build recusa estado desconhecido, data impossível ou futura e aprovação com frase de minuta ou campo pendente. Um teste confere que o repositório está em minuta: atualize-o na mesma alteração.

Mudou o texto depois de aprovado? Volte para `minuta` até a nova confirmação.

## 5. Antes de publicar

`npm run deploy` recusa publicar enquanto o aviso for minuta. Essa guarda **não protege** os outros caminhos:

| Caminho | Protegido? | Controle |
|---|---|---|
| `npm run deploy` | Sim | `scripts/guarda-publicacao.mjs` |
| Push ou merge no `main` | Não | A Cloudflare roda `npm run build` e `npx wrangler deploy` e publica. Confira esta lista antes do merge |
| `npx wrangler deploy` direto | Não | Rode antes `node scripts/guarda-publicacao.mjs` |
| Envio de `dist/` ao Pages | Não | Rode antes `node scripts/guarda-publicacao.mjs` e só envie se ele passar |
| Prévias de branch e `npm run preview` | Livres, de propósito | Servem para a revisão. As prévias de branch são públicas |

- [ ] Decidir se o site pode continuar no ar com o aviso em minuta (com `noindex`). A versão publicada em 26/12/2026 já está assim
- [ ] Opcional: trocar o comando de deploy da Cloudflare por `node scripts/guarda-publicacao.mjs && npx wrangler deploy`. Com a minuta, isso impede qualquer publicação pelo `main`

## 6. Conferir no painel da Cloudflare, sem alterar nada nesta etapa

- [ ] **DNS:** `www` e domínio raiz levam ao Worker `site-justiniano-adv`, sem registro concorrente
- [ ] **Certificado e HTTPS:** certificado ativo e "Always Use HTTPS" ligado. Em 27/12/2026, `http://www.justiniano.adv.br/usucapiao` respondeu 200, sem redirecionar, em uma consulta feita por proxy: confirme em outra rede
- [ ] **Origem:** Full (strict) só importa se houver outro servidor de origem
- [ ] **HSTS em uma só camada:** não há cabeçalho hoje. Depois do HTTPS validado, começar com `Strict-Transport-Security: max-age=300` e ampliar aos poucos até `31536000`, sem subdomínios nem `preload`
- [ ] **WAF e 429:** nenhuma regra barra visitantes comuns, `robots.txt`, `sitemap.xml`, `/assets/*` ou robôs de busca
- [ ] **Cache:** nenhuma regra guarda HTML por muito tempo
- [ ] **Injeções desligadas:** Zaraz, Web Analytics, Google Tag Gateway, Rocket Loader, ofuscação de e-mail e Snippets
- [ ] **Redirecionamento 301 do domínio raiz:** mantém caminho e parâmetros, sem ciclo. Teste: `https://justiniano.adv.br/usucapiao?utm_source=google`
- [ ] **Endereços técnicos:** `workers.dev` de produção, um eventual `pages.dev` e as prévias, sem competir com o domínio
