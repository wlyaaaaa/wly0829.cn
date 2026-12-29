import onRequest from './dist/live.js';

export default {
  async fetch(request, env, ctx) {
    // Cloudflare can normalize Accept-Encoding before the Worker sees it.
    const encoding = request.cf?.clientAcceptEncoding;
    const response = await onRequest({ request, env, clientEncoding: typeof encoding === 'string' ? encoding : request.cf ? '' : undefined });
    if (!response.headers.has('Content-Encoding')) return response;
    // Only an intact upstream gzip stream needs manual passthrough.
    return new Response(response.body, {
      status: response.status, headers: response.headers, encodeBody: 'manual'
    });
  }
};
