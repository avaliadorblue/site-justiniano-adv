// Lê e valida "ads" do site.config.json. Só valores públicos: nenhum token ou chave de API entra aqui. Guia: CAMPANHAS.md
// O Pixel lê sozinho o endereço completo, que nas páginas de tema indica o assunto jurídico. Por isso só funciona na inicial.
// Ampliar exige a validação registrada em CHECKLIST-PRIVACIDADE.md, item "Meta nas páginas de tema", e mudança em fornecedoresNa.
export const VALIDADE_DIAS = 180;

/** Problema de configuração vira aviso e desliga só a parte afetada. */
export function lerAnuncios(cfg) {
  const ads = cfg.ads ?? {}, avisos = [], v = x => String(x ?? '').trim();
  const site = new URL(cfg.dominio).hostname, nada = { ativo: false, google: null, meta: null, avisos };
  if (typeof ads.ativo !== 'boolean') { avisos.push('ads.ativo deve ser true ou false: anúncios desligados'); return nada; }
  if (!ads.ativo) return nada;
  if (v(ads.host) !== site) { avisos.push(`ads.host deve ser "${site}", o mesmo do domínio: anúncios desligados`); return nada; }
  if (!Number.isInteger(ads.versaoPreferencias) || ads.versaoPreferencias < 1) { avisos.push('ads.versaoPreferencias deve ser um número inteiro a partir de 1: anúncios desligados'); return nada; }

  const g = { id: v(ads.google?.id), whatsapp: v(ads.google?.rotuloWhatsApp), telefone: v(ads.google?.rotuloTelefone) };
  let google = null;
  if (g.id || g.whatsapp || g.telefone) {
    const rotulo = canal => { if (/^[\w-]{6,40}$/.test(g[canal])) return g[canal]; avisos.push(`Google: rótulo de ${canal} ${g[canal] ? 'inválido' : 'ausente'}, canal sem medição`); return ''; };
    if (!/^AW-\d{8,14}$/.test(g.id)) avisos.push(`Google desligado: id ${g.id ? 'inválido' : 'ausente'}. Exemplo de formato: AW- e só números`);
    else {
      google = { id: g.id, whatsapp: rotulo('whatsapp'), telefone: rotulo('telefone') };
      if (google.whatsapp && google.whatsapp === google.telefone) { avisos.push('Google desligado: use uma ação de conversão para cada canal, com rótulos diferentes'); google = null; }
      else if (!google.whatsapp && !google.telefone) { avisos.push('Google desligado: nenhum rótulo válido'); google = null; }
    }
  }
  const pixel = v(ads.meta?.pixelId);
  if (pixel && !/^\d{10,20}$/.test(pixel)) avisos.push('Meta desligada: pixelId inválido. Use só os números');
  const meta = /^\d{10,20}$/.test(pixel) ? { pixelId: pixel } : null;
  if (!google && !meta) avisos.push('ads.ativo está ligado, mas nenhum fornecedor tem configuração válida: nada foi incluído nas páginas');
  return { ativo: !!(google || meta), google, meta, host: site, versao: ads.versaoPreferencias, avisos };
}

/** Fornecedores que podem funcionar em cada tipo de página. O aceite do visitante não amplia esta lista. */
export const fornecedoresNa = (a, tipo) => ({
  google: a.ativo && /^(inicial|tema)$/.test(tipo) ? a.google : null,
  meta: a.ativo && tipo === 'inicial' ? a.meta : null,
});

/** Destinos liberados na CSP, só onde o fornecedor funciona. Sem frame-src e sem curingas. Conferir no Tag Assistant ao ativar */
export function destinosCsp(a) {
  const d = { 'script-src': [], 'img-src': [], 'connect-src': [] }, soma = (k, ...h) => d[k].push(...h.map(x => 'https://' + x));
  if (a.google) {
    soma('script-src', 'www.googletagmanager.com', 'www.googleadservices.com', 'www.google.com');
    soma('img-src', 'www.googletagmanager.com', 'www.googleadservices.com', 'googleads.g.doubleclick.net', 'pagead2.googlesyndication.com', 'www.google.com');
    soma('connect-src', 'www.googletagmanager.com', 'www.googleadservices.com', 'googleads.g.doubleclick.net', 'ad.doubleclick.net', 'pagead2.googlesyndication.com', 'www.google.com');
  }
  if (a.meta) {
    soma('script-src', 'connect.facebook.net'); soma('img-src', 'www.facebook.com'); soma('connect-src', 'www.facebook.com');
  }
  return d;
}
