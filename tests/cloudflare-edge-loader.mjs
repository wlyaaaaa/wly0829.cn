import worker from '../edge/cloudflare/worker.js';

export default ({ request, env }) => worker.fetch(request, env);
