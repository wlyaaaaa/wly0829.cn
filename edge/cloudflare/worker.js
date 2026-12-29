import onRequest from './dist/live.js';

export default {
  async fetch(request, env, ctx) {
    // Cloudflare can normalize Accept-Encoding before the Worker sees it.
    const encoding = request.cf?.clientAcceptEncoding;
    if (typeof encoding === 'string' && encoding !== request.headers.get('Accept-Encoding')) {
      const headers = new Headers(request.headers);
      headers.set('Accept-Encoding', encoding);
      request = new Request(request, { headers });
    }
    const response = await onRequest({ request, env });
    if (!response.headers.has('Content-Encoding')) return response;
    // The shared handler already encoded this stream. Do not gzip it twice.
    return new Response(response.body, {
      status: response.status, headers: response.headers, encodeBody: 'manual'
    });
  }
};
