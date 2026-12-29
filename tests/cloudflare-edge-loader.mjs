// Run the existing EdgeOne suites against the built Worker without editing their fixtures.
import { registerHooks } from 'node:module';
import worker from '../edge/cloudflare/worker.js';

export default ({ request, env }) => worker.fetch(request, env, {});
registerHooks({
  resolve(specifier, context, next) {
    return specifier === '../edge/edgeone/edge-functions/[[path]].js' && context.parentURL?.includes('/tests/')
      ? { url: import.meta.url, shortCircuit: true } : next(specifier, context);
  }
});
