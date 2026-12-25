import { expect, TEL, abrirWhatsapp } from './base.mjs';

/** Página em que site.js não rodou: links, navegação e FAQ precisam bastar. */
export async function utilizavelSemScript(page, p) {
  await expect(page.locator('button:visible'), 'botão sem função').toHaveCount(0);
  for (const r of await page.locator('.faq-resposta').all()) await expect(r).toBeVisible();
  const rodape = page.locator('footer');
  await expect(rodape.locator('p:has(strong:text-is("Ligar")) a')).toHaveAttribute('href', TEL);
  await abrirWhatsapp(page, rodape.locator('a[href*="wa.me"]').first(), p);
  if (p.tipo === 'inicial' || p.tipo === 'tema') {
    await abrirWhatsapp(page, page.locator('#contato-direto a').first(), p);
    await page.locator('#organizar > summary').click();
    await expect(page.locator('[data-sem-js]')).toBeVisible();
    await expect(page.locator('form[data-lead]')).toBeHidden();
  }
  await page.locator('#menu-link').click();
  await expect(page).toHaveURL(/#navegacao$/);
  await expect(page.locator('#navegacao a').first()).toBeInViewport();
}
