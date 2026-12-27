// Foco e ampliação: contorno inteiro, menu aberto sem cobrir o foco, zoom de 200% e 400%, contraste forçado e movimento reduzido
import { test, expect, PAGINAS, semTransbordo } from './apoio/base.mjs';

/** Percorre a página com Tab e devolve os focos sem contorno, cortados por uma área com rolagem ou fora da parte livre da tela. */
async function percorrer(page) {
  const problemas = new Set();
  let passos = 0;
  for (; passos < 150; passos++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const q = e.getBoundingClientRect(), s = getComputedStyle(e), nome = `${e.tagName}${e.id ? '#' + e.id : ''} "${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)}"`, erros = [];
      if (s.outlineStyle !== 'solid' || s.outlineWidth !== '3px' || s.outlineOffset !== '3px' || s.outlineColor !== 'rgb(18, 48, 29)' || !/^rgb\(255, 255, 255\) 0px 0px 0px 3px$/.test(s.boxShadow)) erros.push('contorno diferente do padrão');
      // O contorno ocupa 6 px em volta: não pode sair da tela nem de um ancestral que recorta
      const anel = { left: q.left - 6, right: q.right + 6, top: q.top - 6, bottom: q.bottom + 6 };
      // Em campo de várias linhas, o navegador rola até a linha do cursor, não até o campo inteiro: ela é conferida abaixo
      const corta = (c, onde) => { for (const l of ['left', 'right']) if (l === 'left' ? anel.left < c.left - 0.5 : anel.right > c.right + 0.5) erros.push(`contorno cortado (${l}) em ${onde}`); if (e.tagName !== 'TEXTAREA' && q.height + 12 <= c.bottom - c.top && (anel.top < c.top - 0.5 || anel.bottom > c.bottom + 0.5)) erros.push(`contorno cortado na vertical em ${onde}`); };
      corta({ left: 0, top: 0, right: innerWidth, bottom: innerHeight }, 'tela');
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        if (getComputedStyle(p).overflowX === 'visible' && getComputedStyle(p).overflowY === 'visible') continue;
        corta(p.getBoundingClientRect(), p.id || p.className.slice(0, 30));
      }
      // O que está de fato na tela no meio do controle? Cabeçalho, barra e menu não podem ficar por cima
      const x = q.left + Math.min(q.width, innerWidth) / 2, livre = [0.25, 0.5, 0.75].filter(k => { const t = document.elementFromPoint(x, q.top + q.height * k); return t && (e.contains(t) || t.contains(e)); });
      if (!livre.length) erros.push('foco encoberto');
      if (e.tagName === 'TEXTAREA' && document.elementFromPoint(x, q.top + 22) !== e) erros.push('linha do cursor encoberta');
      return erros.map(m => `${m}: ${nome}`);
    });
    if (!r) { if (passos) break; continue; }
    r.forEach(m => problemas.add(m));
  }
  expect(passos).toBeGreaterThan(15);
  expect(passos).toBeLessThan(150);
  return [...problemas];
}

// 1280 x 1024 com zoom de 400%, 200% e 100%, e o celular de 320 px
const TELAS = [['zoom de 400%', 320, 256], ['zoom de 200%', 640, 512], ['celular de 320 px', 320, 640], ['computador', 1440, 900]];
for (const p of PAGINAS) for (const [nome, width, height] of TELAS) test(`${p.nome}: foco inteiro e livre, ${nome}`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height });
  await page.goto(p.rota);
  expect(await page.locator('#topo').evaluate(e => getComputedStyle(e).position), 'cabeçalho solto só em tela muito baixa').toBe(height < 416 ? 'absolute' : 'fixed');
  expect(await semTransbordo(page), 'rolagem horizontal').toBeLessThanOrEqual(0);
  expect(await percorrer(page)).toEqual([]);
});

for (const p of PAGINAS) test(`${p.nome}: sem rolagem horizontal de 375 a 1440 px`, async ({ page }) => {
  await page.goto(p.rota);
  for (const width of [375, 430, 768, 1024, 1279, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect.soft(await semTransbordo(page), `${width} px`).toBeLessThanOrEqual(0);
  }
});

for (const p of PAGINAS) test(`${p.nome}: Tab além do menu aberto fecha o menu`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(p.rota);
  const menu = page.locator('#menu-movel');
  await page.locator('#menu-botao').click();
  await menu.locator('a').last().focus();
  await expect(menu).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(menu, 'menu aberto sobre o controle em foco').toBeHidden();
  await expect(page.locator('#menu-botao')).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.querySelector('main, footer').contains(document.activeElement) || !!document.activeElement.closest('main, footer'))).toBe(true);
});

for (const p of PAGINAS) test(`${p.nome}: salto ao conteúdo`, async ({ page }) => {
  await page.goto(p.rota);
  await page.keyboard.press('Tab');
  const salto = page.locator('a[href="#conteudo"]');
  await expect(salto).toBeFocused();
  await expect(salto).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !document.activeElement.closest('header') && document.querySelector('#conteudo').compareDocumentPosition(document.activeElement) !== Node.DOCUMENT_POSITION_PRECEDING), 'o próximo Tab segue do conteúdo').toBe(true);
});

test('contraste forçado: o contorno usa a cor do sistema', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  const cor = await page.evaluate(() => { const d = document.body.appendChild(document.createElement('i')); d.style.color = 'Highlight'; return getComputedStyle(d).color; });
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return [s.outlineStyle, s.outlineWidth, s.outlineColor]; })).toEqual(['solid', '3px', cor]);
});

for (const p of PAGINAS.filter(x => x.tipo === 'tema' && x.nome !== 'regularizacao-de-imoveis')) test(`${p.nome}: o retorno do topo leva à inicial`, async ({ page }) => {
  for (const viewport of [{ width: 320, height: 640 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto(p.rota);
    const volta = page.getByRole('link', { name: 'Voltar à página inicial da Justiniano Advocacia' });
    await expect(volta).toHaveText('←\u00a0Página inicial');
    const c = await volta.boundingBox(), alto = await volta.evaluate(a => parseFloat(getComputedStyle(a, '::after').height));
    expect(Math.max(c.height, alto), 'área de toque').toBeGreaterThanOrEqual(36);
    expect(c.x + c.width).toBeLessThanOrEqual(viewport.width);
    await volta.click();
    await expect(page).toHaveURL(u => u.pathname === '/');
  }
});

test('movimento reduzido: nenhuma transição', async ({ page }) => {
  await page.goto('/usucapiao');
  const sinal = page.locator('.faq-sinal').first(), ler = () => sinal.evaluate(e => getComputedStyle(e).transitionDuration);
  expect(await ler()).toBe('0.3s');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(parseFloat(await ler())).toBe(0);
});
