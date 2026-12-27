// Localização e contato, lidos de site.config.json: uma só fonte para a seção da inicial, o rodapé, a política e os dados estruturados
/** Confere o formato e devolve os valores dos marcadores das páginas. */
export function lerLocal(cfg, whatsapp) {
  const { endereco: e = {}, horario: h = {}, latitude: lat, longitude: lon, googlePlaceId: id, mapaIncorporado: mapa, mensagemWhatsApp: msg, cidadesAtendidas: cidades } = cfg;
  const exige = (ok, o) => { if (!ok) throw new Error(`site.config.json: ${o}`); };
  exige(['logradouro', 'bairro', 'cidade', 'uf'].every(k => typeof e[k] === 'string' && e[k].trim() && !/["<>&{}]/.test(e[k])) && /^\d{5}-\d{3}$/.test(e.cep), '"endereco" incompleto. CEP no formato 00000-000');
  exige(lat > -34 && lat < 6 && lon > -74 && lon < -34, '"latitude" ou "longitude" fora do Brasil');
  exige([h.abre, h.fecha].every(x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)) && h.abre < h.fecha && typeof h.texto === 'string' && [h.abre, h.fecha].every(x => h.texto.includes(x.replace(':', 'h'))), '"horario" inválido, ou o texto não repete os horários');
  exige(/^ChIJ[\w-]{23}$/.test(id), '"googlePlaceId" inválido');
  exige(/^https:\/\/www\.google\.com\/maps\/embed\?pb=[^\s"'<>]+$/.test(mapa), '"mapaIncorporado" deve ser o endereço de "Incorporar um mapa", do Google Maps');
  exige(typeof msg === 'string' && msg.trim() && msg.length <= 200, '"mensagemWhatsApp" ausente ou com mais de 200 caracteres');
  exige(Array.isArray(cidades) && cidades.length && cidades.every(c => /^[\p{L} '-]+$/u.test(c)), '"cidadesAtendidas" inválido');
  const linha = `${e.logradouro} - ${e.bairro}, ${e.cidade} - ${e.uf}`, destino = encodeURIComponent(`${linha}, ${e.cep}`);
  return {
    WA: `https://wa.me/${whatsapp}`, // só o número: a mensagem fica no campo da página, para copiar
    MENSAGEM: msg.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    ENDERECO: `${linha}, CEP ${e.cep}`, LOGRADOURO: e.logradouro, BAIRRO: e.bairro, CIDADE: e.cidade, UF: e.uf, CEP: e.cep, HORARIO: h.texto,
    PLACE_ID: id, MAPA: mapa, LATITUDE: String(lat), LONGITUDE: String(lon), ABRE: h.abre, FECHA: h.fecha,
    ROTA_GOOGLE: `https://www.google.com/maps/dir/?api=1&amp;destination=${destino}&amp;destination_place_id=${id}`,
    ROTA_WAZE: `https://waze.com/ul?ll=${lat},${lon}&amp;navigate=yes`,
    AVALIAR: `https://search.google.com/local/writereview?placeid=${id}`,
    CIDADES_JSON: cidades.map(c => JSON.stringify({ '@type': 'City', name: c, containedInPlace: { '@type': 'State', name: 'São Paulo' } })).join(', '),
  };
}
