// Worker: responde só a /api/*. As páginas continuam servidas direto dos arquivos estáticos.
import { rotaCapi } from './capi.ts';
import { rotaNewsletter } from './newsletter.ts';
import { json, type Env } from './util.ts';

export default {
  async fetch(req, env, ctx): Promise<Response> {
    switch (new URL(req.url).pathname) {
      case '/api/tracking/meta-capi': return rotaCapi(req, env, ctx);
      case '/api/newsletter/subscribe': return rotaNewsletter(req, env, ctx);
      default: return json(404, { erro: 'rota' });
    }
  },
} satisfies ExportedHandler<Env>;
