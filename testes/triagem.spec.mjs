// Contato e triagem nas 11 páginas com atendimento
import { test, expect, FLUXOS, DADOS, TEL, abrirWhatsapp, abrirTriagem, areaDeTransferencia, semTransbordo, urlWhatsapp } from './apoio/base.mjs';

test('são 11 páginas com contato e triagem', () => { expect(FLUXOS.map(p => p.nome)).toHaveLength(11); });

for (const p of FLUXOS) test.describe(p.nome, () => {
  for (const [aparelho, viewport] of [['celular', { width: 390, height: 800 }], ['computador', { width: 1280, height: 900 }]]) {
    test(`fluxo completo, ${aparelho}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await areaDeTransferencia(page, 'funciona');
      await page.goto(p.rota);
      // Contato direto, sem passar pela triagem
      const direto = page.locator('#contato-direto a');
      await abrirWhatsapp(page, direto.first(), p);
      await expect(page.locator('#aviso-wa-texto')).toContainText('Falta enviar a mensagem no WhatsApp');
      await page.click('#aviso-wa-fechar');
      await expect(page.locator('#aviso-wa-texto')).toBeEmpty();
      await direto.nth(1).click();
      expect(await page.evaluate(() => window.__tel)).toEqual([TEL]);
      // Triagem opcional
      await expect(page.locator('#f-nome')).toBeHidden();
      await abrirTriagem(page);
      await expect(page.locator('[data-sem-js]')).toBeHidden();
      await page.fill('#f-nome', DADOS.nome);
      await page.fill('#f-resumo', DADOS.relato);
      const texto = page.locator('#f-texto');
      await expect(texto).toHaveValue(new RegExp(`^Área: .+\\n[\\s\\S]*${DADOS.nome}`));
      expect(await texto.inputValue()).toContain(DADOS.relato);
      await page.click('#f-copiar');
      await expect(page.locator('#f-aviso')).toHaveText(''); // só confirma depois que o navegador confirmar
      await expect(page.locator('#f-aviso')).toHaveText('Resumo copiado. Abra o WhatsApp e cole na conversa.');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await texto.inputValue());
      await abrirWhatsapp(page, page.locator('form[data-lead] a[href*="wa.me"]'), p);
      await expect(page.locator('#f-nome')).toHaveValue(DADOS.nome); // o rascunho continua na página
      expect(await semTransbordo(page)).toBeLessThanOrEqual(0);
    });
  }

  test('edição, exclusão e espaços', async ({ page }) => {
    await page.goto(p.rota);
    await abrirTriagem(page);
    const texto = page.locator('#f-texto'), aviso = page.locator('#f-aviso');
    // Só espaços equivale a não responder
    await page.fill('#f-nome', '   ');
    await page.fill('#f-resumo', ' \n ');
    await expect(texto).toHaveValue('');
    await page.fill('#f-nome', `  ${DADOS.nome}  `);
    await expect(texto).toHaveValue(new RegExp(`: ${DADOS.nome}$`));
    // Texto editado não é sobrescrito por novas respostas
    await texto.fill('Minha versão');
    await page.fill('#f-resumo', DADOS.relato);
    await expect(texto).toHaveValue('Minha versão');
    await expect(page.locator('#f-estado')).toContainText('Você editou o resumo');
    // Texto apagado continua apagado: novas respostas, saída do campo, cópia e WhatsApp não o trazem de volta
    for (const vazio of ['', '  \n ']) {
      await texto.fill(vazio);
      await page.fill('#f-nome', DADOS.nome + vazio.length);
      await page.locator('#f-resumo').press('Tab');
      await expect(texto).toHaveValue(vazio);
      await page.click('#f-copiar');
      await expect(aviso).toContainText('O resumo está vazio');
      await abrirWhatsapp(page, page.locator('form[data-lead] a[href*="wa.me"]'), p);
      await expect(texto, 'prévia apagada voltou').toHaveValue(vazio);
    }
    // Só o visitante refaz o resumo
    await page.click('#f-refazer');
    await expect(texto).toHaveValue(new RegExp(DADOS.nome));
    await expect(page.locator('#f-refazer')).toBeHidden();
  });

  test('histórico: apagar, sair, voltar e recarregar não restaura a prévia', async ({ page }) => {
    const vazio = async () => {
      await expect(page.locator('form[data-lead]')).toBeAttached();
      await page.waitForTimeout(150); // o navegador devolve os campos depois de carregar
      expect(await page.inputValue('#f-texto'), 'prévia restaurada pelo histórico').toBe('');
      expect(await page.inputValue('#f-resumo'), 'resposta restaurada pelo histórico').toBe('');
      expect(await page.locator('form[data-lead] :checked:not(option)').count()).toBe(0);
    };
    await page.goto(p.rota);
    await abrirTriagem(page);
    for (const volta of ['voltar', 'recarregar']) {
      await page.locator('#organizar').evaluate(e => { e.open = true; });
      await page.fill('#f-nome', DADOS.nome);
      await page.fill('#f-resumo', DADOS.relato);
      await page.locator('#f-texto').fill('');
      if (volta === 'voltar') { await page.locator('footer a[href="/privacidade"]').click(); await page.waitForURL('**/privacidade'); await page.goBack(); } else await page.reload();
      await vazio();
    }
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length), 'nada gravado').toBe(0);
  });

  test('telefone opcional', async ({ page }) => {
    await page.goto(p.rota);
    await abrirTriagem(page);
    const tel = page.locator('#f-telefone'), erro = page.locator('#e-f-telefone'), texto = page.locator('#f-texto'), quer = page.locator('#f-quer-telefone');
    expect(await page.locator('form[data-lead] [required]').count()).toBe(0);
    await expect(tel).toBeHidden();
    await page.fill('#f-nome', DADOS.nome);
    await expect(texto).not.toHaveValue(/Telefone/);
    await quer.check();
    await expect(tel).toBeFocused();
    await page.click('#f-copiar');
    await expect(erro).toContainText('Informe o telefone ou desmarque');
    await tel.fill('123');
    await page.click('#f-copiar');
    await expect(tel).toBeFocused();
    await expect(tel).toHaveAttribute('aria-invalid', 'true');
    await tel.fill(DADOS.telefone);
    await expect(erro).toBeHidden();
    await expect(texto).toHaveValue(new RegExp(`Telefone alternativo: ${DADOS.telefoneFormatado.replace(/[()]/g, '\\$&')}`));
    await tel.press('Tab');
    await expect(tel).toHaveValue(DADOS.telefoneFormatado);
    await tel.fill('123');
    await tel.press('Tab');
    await quer.uncheck(); // desistir remove o número e o erro
    await expect(tel).toBeHidden();
    await expect(erro).toBeHidden();
    await expect(texto).not.toHaveValue(/Telefone/);
  });

  if (p.temDocumentos) test('seleção exclusiva de documentos', async ({ page }) => {
    await page.goto(p.rota);
    await abrirTriagem(page);
    const op = page.locator('[data-exclusivo] input'), texto = page.locator('#f-texto'), n = await op.count();
    expect(n).toBeGreaterThan(2);
    const nenhum = op.last(), valorNenhum = await nenhum.getAttribute('value');
    for (let i = 0; i < n - 1; i++) await op.nth(i).check();
    expect(await op.evaluateAll(l => l.filter(o => o.checked).length), 'documentos podem somar').toBe(n - 1);
    await nenhum.check();
    expect(await op.evaluateAll(l => l.filter(o => o.checked).length)).toBe(1);
    expect(await texto.inputValue()).toContain(valorNenhum);
    await op.first().check();
    await expect(nenhum).not.toBeChecked();
    expect(await texto.inputValue()).toContain(await op.first().getAttribute('value'));
    expect(await texto.inputValue()).not.toContain(valorNenhum);
  });

  test('links na mesma aba, Enter e saudação única', async ({ page }) => {
    await page.goto(p.rota);
    const hrefs = await page.locator('a[href*="wa.me"]').evaluateAll(l => l.map(a => a.getAttribute('href')));
    expect(new Set(hrefs)).toEqual(new Set([urlWhatsapp(p)]));
    await abrirTriagem(page);
    await page.fill('#f-nome', DADOS.nome);
    await page.press('#f-nome', 'Enter'); // não envia nem recarrega
    await expect(page.locator('#f-nome')).toHaveValue(DADOS.nome);
    expect(page.context().pages()).toHaveLength(1);
    // Navegadores internos podem ignorar a nova aba: a saída continua levando só a saudação
    const link = page.locator('form[data-lead] a[href*="wa.me"]');
    await link.evaluate(a => a.removeAttribute('target'));
    await link.click();
    await page.waitForURL('https://wa.me/**');
    expect(decodeURIComponent(new URL(page.url()).search)).toBe('?text=' + p.saudacao);
  });
});

test('página guardada na memória do navegador mantém o rascunho e a exclusão', async ({ page }) => {
  await page.goto('/inventario');
  await abrirTriagem(page);
  await page.fill('#f-nome', DADOS.nome);
  await page.fill('#f-texto', '');
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await expect(page.locator('#f-nome')).toHaveValue(DADOS.nome);
  await expect(page.locator('#f-texto')).toHaveValue('');
});

test('sem saída para dados: formulário sem envio nativo', async ({ page }) => {
  await page.goto('/usucapiao');
  await abrirTriagem(page);
  await page.fill('#f-resumo', DADOS.relato);
  await page.locator('form[data-lead]').evaluate(f => { f.requestSubmit(); });
  await expect(page).toHaveURL(/\/usucapiao$/);
  await expect(page.locator('#f-resumo')).toHaveValue(DADOS.relato);
});
