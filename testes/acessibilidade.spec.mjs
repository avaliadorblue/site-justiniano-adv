// axe-core sem regras desativadas, em vários estados da página, e percurso completo por teclado
import { test, expect, PAGINAS, direto } from './apoio/base.mjs';
import AxeBuilder from '@axe-core/playwright';

const TELAS = [['celular', { width: 390, height: 800 }], ['computador', { width: 1280, height: 800 }]];

async function auditar(page, info, estado) {
  const r = await new AxeBuilder({ page }).analyze();
  const violacoes = r.violations.map(v => `${v.impact} ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`);
  // "incomplete" são os casos que o axe não consegue decidir sozinho: ficam anotados para revisão humana, sem contar como aprovados
  const revisar = r.incomplete.map(v => `${v.id} (${v.nodes.length}): ${v.nodes[0].target.join(' ')}`);
  if (revisar.length) info.annotations.push({ type: 'revisão manual', description: `${estado}: ${revisar.join('; ')}` });
  expect(r.passes.length, 'o axe precisa ter examinado a página').toBeGreaterThan(20);
  expect(violacoes, estado).toEqual([]);
}

for (const p of PAGINAS) test.describe(p.nome, () => {
  for (const [tela, viewport] of TELAS) {
    test(`axe, ${tela}`, async ({ page }, info) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(viewport);
      await page.goto(p.rota);
      await auditar(page, info, 'página carregada');
      // Estado com tudo aberto: rascunho, aviso do WhatsApp e menu
      if (await page.locator('#rascunho').count()) {
        await page.locator('details:has(#rascunho) > summary').click();
        await page.click('#copiar');
        await expect(page.locator('#estado')).toHaveText('Escreva algo para copiar.');
      }
      if (p.tipo !== 'institucional') {
        const [aba] = await Promise.all([page.context().waitForEvent('page'), direto(page).click()]);
        await aba.close();
        await expect(page.locator('#aviso-wa-acoes')).toBeVisible();
      }
      await auditar(page, info, 'rascunho e aviso abertos');
      if (await page.locator('#menu-botao').isVisible()) { await page.locator('#menu-botao').click(); await auditar(page, info, 'menu aberto'); }
    });

    test(`teclado, ${tela}: foco visível e nunca encoberto`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(viewport);
      await page.goto(p.rota);
      // Abre o rascunho sem clicar: o clique mudaria o ponto de partida do Tab
      await page.evaluate(() => { const d = document.querySelector('details:has(#rascunho)'); if (d) d.open = true; });
      const problemas = [];
      for (const tecla of ['Tab', 'Shift+Tab']) {
        let passos = 0;
        await page.evaluate(() => { window.__focados = new Set(); });
        for (; passos < 150; passos++) {
          await page.keyboard.press(tecla);
          const r = await page.evaluate(() => {
            const e = document.activeElement;
            if (!e || e === document.body) return null;
            window.__focados.add(e);
            if (e.tagName === 'IFRAME') return { visivel: true, contorno: true }; // o foco está dentro do mapa, outro documento
            const q = e.getBoundingClientRect(), s = getComputedStyle(e), barra = [...document.querySelectorAll('.barra')].find(x => x.checkVisibility());
            const fixo = e.closest('header,.contato-rapido,[href="#conteudo"]');
            const topo = fixo ? -1 : document.querySelector('header').getBoundingClientRect().bottom, base = fixo ? innerHeight + 1 : barra ? barra.getBoundingClientRect().top : innerHeight;
            const cabe = q.height <= base - topo - 40;
            return {
              nome: `${e.tagName}${e.id ? '#' + e.id : ''} "${e.textContent.trim().slice(0, 25)}"`,
              visivel: cabe ? q.top >= topo - 0.5 && q.bottom <= base + 0.5 : q.top < base - 40 && q.bottom > topo + 40,
              contorno: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2,
            };
          });
          if (!r) { if (passos) break; continue; }
          if (!r.visivel) problemas.push(`${tecla}: foco encoberto em ${r.nome}`);
          if (!r.contorno) problemas.push(`${tecla}: sem contorno em ${r.nome}`);
        }
        expect(passos, 'o foco percorre a página e sai dela').toBeGreaterThan(15);
        expect(passos, 'sem armadilha de foco').toBeLessThan(150);
        // Todo controle visível recebe foco; em um grupo de opções únicas, basta uma parada (as setas percorrem as demais)
        expect(await page.evaluate(() => [...document.querySelectorAll('a[href],button,input,select,textarea,summary')]
          .filter(e => e.checkVisibility({ visibilityProperty: true }) && !e.disabled && e.tabIndex >= 0 && !window.__focados.has(e))
          .filter(e => e.type !== 'radio' || ![...window.__focados].some(f => f.type === 'radio' && f.name === e.name))
          .map(e => `${e.tagName}#${e.id} "${e.textContent.trim().slice(0, 30)}"`)), `${tecla}: controle fora do percurso`).toEqual([]);
      }
      expect([...new Set(problemas)]).toEqual([]);
    });
  }
});

test.describe('menu de reserva, sem JavaScript', () => {
  test.use({ viewport: { width: 390, height: 800 }, errosEsperados: { lista: [/ERR_FAILED \(.*\/assets\/site\./, /recurso: \/assets\/site\./] } });
  test('axe com o menu aberto', async ({ page }, info) => {
    await page.route(/\/assets\/site\./, r => r.abort());
    await page.goto('/usucapiao');
    await page.locator('#menu-reserva summary').click();
    await auditar(page, info, 'menu de reserva aberto');
  });
});
