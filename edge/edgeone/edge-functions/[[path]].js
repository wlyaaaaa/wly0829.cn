const prefix = '/computer-access/live/v1/';
const origins = new Set(['https://wly0829.cn', 'https://www.wly0829.cn']);
const OSS_FALLBACK_URL = 'https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com/live/v1/fallback.json';
const VISITOR_CONTENT = OSS_FALLBACK_URL.replace(/fallback\.json$/, 'visitor-content/');
const VISITOR_AT = 'X-Live-Visitor-Content-At';
const VISITOR_GENERATION = 'X-Live-Visitor-Content-Generation';
const ORIGIN_SYNC = 'X-Live-Origin-Sync';
const VISITOR_ERROR = 'X-Live-Edge-Error';
const MAX_VISITOR_AGE = 15 * 60_000;
const VISITOR_WAIT = 7000, SNAPSHOT_WAIT = 5000;
const remaining = (limit, deadline = Infinity) => Math.max(1, Math.min(limit, deadline - Date.now()));
const FALLBACK_POLICY = 'policy-11'; // Same generation as the PCConfig exporter and live client.
const HOST_WATCH_URL = 'https://wly-host-watch.password-factor-service.workers.dev/';
async function transformBytes(stream, bytes) {
  const writer = stream.writable.getWriter(), reader = stream.readable.getReader();
  const reading = async () => {
    const chunks = []; let length = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      const chunk = ArrayBuffer.isView(value) ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength) : new Uint8Array(value);
      chunks.push(chunk); length += chunk.byteLength;
    }
    const result = new Uint8Array(length); let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
    return result;
  };
  const writing = async () => { await writer.write(bytes); await writer.close(); };
  const [body] = await Promise.all([reading(), writing()]);
  return body;
}
const gunzip = bytes => transformBytes(new DecompressionStream('gzip'), bytes);

function acceptsGzip(header) {
  const weights = new Map();
  for (const item of (header || '').toLowerCase().split(',')) {
    const [encoding, ...params] = item.split(';').map(part => part.trim());
    let weight = 1;
    for (const param of params) {
      const [key, value] = param.split('=');
      if (key.trim() === 'q') weight = Number(value);
    }
    weights.set(encoding, weight > 0 && weight <= 1);
  }
  return weights.get('gzip') ?? weights.get('*') ?? false;
}

const curveRoute = url => url.pathname === prefix + 'computer/smooth' || url.pathname === prefix + 'computer/charts';

// EdgeOne limits arrayBuffer() to 1 MB. A fetch can also decode gzip while
// retaining its header, so inspect only the first byte of these JSON streams.
async function curveStream(response, request, headers, signal) {
  const [probe, stream] = response.body.tee();
  const reader = probe.getReader();
  // Cancellation of one tee branch need not settle until the other finishes.
  const cancel = () => reader.cancel().catch(() => {});
  signal.addEventListener('abort', cancel);
  let body = stream;
  try {
    let first;
    do {
      if (signal.aborted) throw Error('aborted');
      first = await reader.read();
      if (first.done || signal.aborted) throw Error('missing curve data');
    } while (!first.value.byteLength);
    const chunk = first.value;
    const firstByte = ArrayBuffer.isView(chunk) ? new Uint8Array(chunk.buffer, chunk.byteOffset, 1)[0]
      : new Uint8Array(chunk, 0, 1)[0];
    if (/gzip/i.test(response.headers.get('Content-Encoding') || '') && firstByte === 0x1f) {
      if (acceptsGzip(request.headers.get('Accept-Encoding'))) headers.set('Content-Encoding', 'gzip');
      else body = stream.pipeThrough(new DecompressionStream('gzip'));
    }
  } catch (error) {
    stream.cancel().catch(() => {});
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
  }
  headers.set('X-Live-Compression', headers.has('Content-Encoding') ? 'gzip-stream' : 'identity-stream');
  return body;
}

async function readOssJson(response) {
  // OSS 预压缩对象即使请求 identity 也可能返回 gzip；运行时解压后仍可能保留响应头。
  const bytes = new Uint8Array(await response.arrayBuffer());
  const plain = bytes[0] === 0x1f && bytes[1] === 0x8b ? await gunzip(bytes) : bytes;
  return JSON.parse(new TextDecoder().decode(plain));
}

async function cloudSnapshot(resource, deadline) {
  // The fixed OSS address cannot prove that its audience is still current.
  // 限时用 AbortController：EdgeOne 运行时文档只列了它和 AbortSignal.abort()，没列 AbortSignal.timeout()。
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), remaining(SNAPSHOT_WAIT, deadline));
  let value, modified;
  try {
    const response = await fetch(OSS_FALLBACK_URL, {cache: 'no-store', signal: controller.signal});
    if (!response.ok) throw Error('snapshot');
    modified = response.headers.get('Last-Modified');
    value = await readOssJson(response);
  } finally { clearTimeout(timer); }
  const proof = value?.publication;
  if (value?.metadata_only !== true || proof?.policy !== FALLBACK_POLICY ||
      typeof proof.audience !== 'string' || !/^[a-f0-9]{64}$/.test(proof.audience) ||
      typeof value.at !== 'string' || !Number.isFinite(Date.parse(value.at))) throw Error('snapshot');
  const observed = value.resources?.[resource]?.at;
  const at = typeof observed === 'string' && Number.isFinite(Date.parse(observed)) ? new Date(observed).toISOString() : null;
  const instant = Date.now(), received = Date.parse(modified);
  const shutdown = value.v === 1 && Number.isInteger(value.seq) && value.host_off_basis === 'windows_poweroff' &&
    value.host_off_at === value.at && Date.parse(value.at) <= instant;
  return {at, audience: proof.audience, rules: proof.rules, hostOffAt: shutdown ? new Date(value.at).toISOString() : null,
    unmarked: !('host_off_basis' in value || 'host_off_at' in value),
    lastSeen: Number.isFinite(received) && received <= instant ? new Date(received).toISOString() : null};
}

function visitorRoute(url, pinned) {
  if (pinned && !/^[a-f0-9]{32}$/.test(pinned)) return null;
  const resource = url.pathname.slice(prefix.length);
  if (['screen', 'access', 'connect', 'status', 'authorization', 'ai-messages'].includes(resource.split('/')[0]) ||
      /^(?:items|tasks|chats|reports|ledger)\//.test(resource) && resource !== 'items/closed' ||
      resource.startsWith('automation/') && resource !== 'automation/runs' && !/^automation\/types\/[a-z][a-z0-9-]*$/.test(resource)) return null;
  // Omit URLSearchParams iteration and sort: the origin path only needs its string form.
  const query = new Map(), decode = value => decodeURIComponent(value.replace(/\+/g, ' '));
  for (const item of String(url.searchParams).split('&')) {
    if (!item) continue;
    const split = item.indexOf('='), key = decode(split < 0 ? item : item.slice(0, split));
    if (key === 'refresh' || key === 'opened') continue;
    if (query.has(key) || !['group', 'range', 'days', 'target', 'scope', 'view', 'window', 'status',
      'state', 'limit', 'project', 'cursor', 'category', 'exclude', 'exclude_check_only', 'section', 'points'].includes(key)) return null;
    query.set(key, split < 0 ? '' : decode(item.slice(split + 1)));
  }
  // 普通目录按 offline_route 排除在线现读的详情。指定代号的续页仍按原目录校验。
  if (!pinned) {
    if (['computer/hardware', 'computer/usage', 'computer/responsiveness',
         'computer/displays/recovery', 'backups/recovery-kit/verification', 'agents/startup'].includes(resource) ||
        resource.startsWith('projects/') && !['projects/changes', 'projects/artifacts'].includes(resource) ||
        resource.startsWith('automation/types/') || query.has('project')) return null;
  }
  if (resource === 'chats' && (query.get('window') === '30d' || ['done', 'archived'].includes(query.get('state'))) ||
      resource === 'ledger' && query.has('before')) return null;
  if (query.has('points') && (!['computer/charts', 'phone/charts'].includes(resource) ||
      !['240', '480', '960', '1920', '2560'].includes(query.get('points')) ||
      !['24h', '7d'].includes(query.get('range')) ||
      !query.get('group') || resource === 'computer/charts' && query.get('group') === '长期' ||
      Array.from(query.keys()).some(key => !['group', 'range', 'points'].includes(key)))) return null;
  const projectRecords = /^projects\/[a-zA-Z][a-zA-Z0-9_.-]{0,79}\/records$/.test(resource);
  if ((projectRecords || query.has('section')) &&
      (!projectRecords || !/^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(query.get('section') || ''))) return null;
  const encode = value => encodeURIComponent(value).replace(/%20/g, '+')
    .replace(/[!'()*]/g, ch => '%' + ch.charCodeAt(0).toString(16).toUpperCase());
  const q = Array.from(query.keys()).sort().map(key => encode(key) + '=' + encode(query.get(key))).join('&');
  return resource + (q ? '?' + q : '');
}

function visitorFailure(debug, step, type, message) {
  debug.error ||= [step, type, message].join(' | ');
  return null;
}

function visitorException(debug, step, error) {
  const type = /^(?:Error|TypeError|ReferenceError|RangeError|SyntaxError|URIError|AbortError|NetworkError|NotSupportedError)$/
    .test(error?.name) ? error.name : 'Error';
  const raw = typeof error?.message === 'string' ? error.message : '';
  // Preserve common runtime diagnostics without putting upstream content, URLs or header values in a public header.
  const names = new Set('query url request response headers snapshot index body bytes length constructor URL URLSearchParams Headers AbortController DecompressionStream TextDecoder Array Map Promise fetch setTimeout clearTimeout entries sort keys searchParams arrayBuffer json call apply'.split(' '));
  const missing = raw.match(/^([A-Za-z_$][\w$.]{0,60}) is not (?:a function|a constructor|defined)$/);
  const property = raw.match(/^Cannot read (?:properties of (?:null|undefined) \(reading '(\w+)'\)|property '(\w+)' of (?:null|undefined))$/);
  const known = missing?.[1].split('.').every(name => names.has(name)) ||
    property && names.has(property[1] || property[2]) ||
    /^(?:URI malformed|Invalid URL|fetch failed|Failed to fetch|The operation was aborted|snapshot|Illegal invocation|Invalid argument)\.?$/i.test(raw);
  const message = known ? raw : type === 'SyntaxError' ? 'Invalid JSON or runtime syntax' : 'Details omitted';
  return visitorFailure(debug, step, type, message);
}

async function visitorTimed(debug, name, run) {
  const began = Date.now();
  try { return await run(); }
  finally { debug.timing.push(name + ';dur=' + (Date.now() - began)); }
}

function visitorTiming(headers, debug, instant) {
  if (debug.timing.length)
    headers.set('Server-Timing', [...debug.timing, 'live_edge;dur=' + (Date.now() - instant)].join(', '));
}

function validVisitorDirectory(manifest) {
  return manifest?.v === 1 && manifest.policy === FALLBACK_POLICY &&
    manifest.rules && Array.isArray(manifest.generations);
}

const visitorGeneration = (manifest, pinned) => pinned
  ? manifest.generations.find(g => g?.id === pinned) : manifest.generations[0];
const visitorFile = (generation, route) => Object.prototype.hasOwnProperty.call(generation?.routes || {}, route)
  ? generation.routes[route] : null;

function visitorPublicationTime(generation, now, maxAge) {
  const published = Date.parse(generation?.published_at ?? generation?.at);
  return published <= now && now - published < maxAge ? published : NaN;
}

function homeReadingTime(packet) {
  const chats = packet?.data?.chats;
  return Date.parse(chats?.root_counts?.at ?? chats?.board?.as_of ?? chats?.source_at ?? chats?.at);
}

async function visitorReadout(request, url, headers, instant, debug, {route, allowStale, maxStaleAge, snapshot, deadline = Infinity}) {
  const maxAge = allowStale ? maxStaleAge : MAX_VISITOR_AGE;
  const pinned = request.headers.get(VISITOR_GENERATION);
  const expired = () => {
    if (!pinned || allowStale) return null;
    headers.set('Content-Type', 'application/json; charset=utf-8');
    visitorTiming(headers, debug, instant);
    return new Response(request.method === 'HEAD' ? null
      : JSON.stringify({error: 'live_visitor_generation_expired', text: '这份名单已变，请从第一页再读'}),
      {status: 409, headers});
  };
  debug.step = 'start';
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), remaining(VISITOR_WAIT, deadline));
  const options = {cache: 'no-store', signal: controller.signal, headers: {'Cache-Control': 'no-cache'}};
  // OSS's automatic gzip representation drops the stored object's ETag.
  const directoryOptions = {...options, headers: {...options.headers, 'Accept-Encoding': 'identity'}};
  const directoryUrl = VISITOR_CONTENT + 'index.json';
  let body = null;
  const discard = () => {
    body?.cancel?.().catch(() => {});
    controller.abort();
  };
  try {
    debug.step = 'read-directory';
    const online = (allowStale ? Promise.resolve(snapshot) : visitorTimed(debug, 'live_metadata', cloudSnapshot))
      .then(status => status?.unmarked ? status : null)
      .catch(error => visitorException(debug, 'read-metadata', error));
    const index = await visitorTimed(debug, 'live_directory', () =>
      fetch(directoryUrl, directoryOptions));
    if (!index.ok && !await online) return null;
    if (index.status === 404) return expired();
    if (!index.ok) return visitorFailure(debug, 'read-directory', 'HTTPError', String(index.status));
    const indexVersion = index.headers.get('ETag');
    if (!indexVersion) return visitorFailure(debug, 'read-directory', 'MetadataError', 'Missing ETag');
    debug.step = 'parse-directory';
    const manifest = await visitorTimed(debug, 'live_directory_json', () => readOssJson(index));
    if (!validVisitorDirectory(manifest)) return null;
    if (allowStale && manifest.rules !== snapshot.rules) return null;
    const admitted = online.then(status => status?.rules === manifest.rules);
    const selected = visitorGeneration(manifest, pinned);
    // 目录在请求途中可能刚发布。按解析完成时刻判龄，总预算和耗时仍从原请求起算。
    const at = Date.parse(selected?.at), parsedAt = Date.now();
    const published = visitorPublicationTime(selected, parsedAt, maxAge);
    if (!/^[a-f0-9]{32}$/.test(selected?.id || '') ||
        !Number.isFinite(at) || at > parsedAt || !Number.isFinite(published)) return await admitted ? expired() : null;
    const file = visitorFile(selected, route);
    if (!/^[a-f0-9]{64}$/.test(file || '')) return null;
    const etag = '"visitor-' + selected.id + '-' + file + '"';
    const conditional = !allowStale && (request.headers.get('If-None-Match') || '').split(',')
      .some(value => ['*', etag].includes(value.trim().replace(/^W\//, '')));
    const sendBody = !conditional && request.method === 'GET';
    const homePack = route === 'pages/home-v1';
    const checkHome = route === 'home' || route === 'home?view=header' || homePack;
    let encoding = null, homeDeadline = Infinity;
    if (sendBody || checkHome) {
      debug.step = 'read-body';
      const stream = curveRoute(url);
      const bodyRead = visitorTimed(debug, stream ? 'live_body_headers' : 'live_body', async () => {
        const snapshot = await fetch(VISITOR_CONTENT + 'generations/' + selected.id + '/' + file + '.json.gz', options);
        return [snapshot.status, !snapshot.ok ? null : stream ? snapshot : await snapshot.arrayBuffer()];
      }).then(packet => ({packet}), error => ({error}));
      // Read the selected object while metadata is still in flight. Nothing can
      // be sent until the rules match and the final directory check succeeds.
      if (!await admitted) { controller.abort(); return null; }
      const {packet, error} = await bodyRead;
      if (error) throw error;
      const [code, wire] = packet;
      if (!wire) return visitorFailure(debug, 'read-body', 'HTTPError', String(code));
      if (stream) {
        body = await curveStream(wire, request, headers, controller.signal);
      } else {
        let bytes = new Uint8Array(wire);
        const compressed = bytes[0] === 0x1f && bytes[1] === 0x8b;
        let plain;
        if (checkHome) {
          // A new directory can still point to an old conversation reading.
          debug.step = 'read-home-clock';
          plain = compressed ? await gunzip(bytes) : bytes;
          const home = JSON.parse(new TextDecoder().decode(plain));
          const resources = home?.data?.resources;
          const times = homePack
            ? [homeReadingTime(resources?.home), homeReadingTime(resources?.['home?view=header'])]
            : [homeReadingTime(home)];
          const checkedAt = Date.now();
          homeDeadline = Math.min(...times) + maxAge;
          if (times.some(at => !(at <= checkedAt)) || homeDeadline <= checkedAt) return null;
        }
        if (sendBody) {
          const gzip = acceptsGzip(request.headers.get('Accept-Encoding'));
          if (compressed) {
            if (gzip) encoding = 'gzip';
            else {
              debug.step = 'decompress-body';
              bytes = plain ?? await gunzip(bytes);
            }
          } else if (gzip && bytes.length) {
            try {
              bytes = await transformBytes(new CompressionStream('gzip'), bytes);
              encoding = 'gzip';
            } catch { /* The fetch may already have decoded the body; it is safe to send as-is. */ }
          }
          body = bytes;
        }
      }
    } else if (!await admitted) return null;
    // Confirm last. A conditional GET returns either the same ETag without a body
    // or the renewed directory itself, without another OSS round trip.
    debug.step = 'confirm-directory';
    let confirmed = selected;
    const stillListed = await visitorTimed(debug, 'live_confirm', async () => {
      const refresh = await fetch(directoryUrl, {...directoryOptions,
        headers: {...directoryOptions.headers, 'If-None-Match': indexVersion}});
      const refreshedVersion = refresh.headers.get('ETag');
      if (refresh.status === 304) return refreshedVersion === indexVersion;
      if (!refresh.ok || !refreshedVersion) return false;
      if (refreshedVersion === indexVersion) return true;
      const latest = await readOssJson(refresh);
      if (!validVisitorDirectory(latest) || latest.rules !== manifest.rules) return false;
      confirmed = visitorGeneration(latest, pinned);
      return confirmed?.id === selected.id && Date.parse(confirmed.at) === at && visitorFile(confirmed, route) === file;
    });
    const checkedAt = Date.now();
    if (!stillListed || controller.signal.aborted || checkedAt >= deadline || checkedAt >= homeDeadline ||
        !(visitorPublicationTime(confirmed, checkedAt, maxAge) >= published)) {
      discard();
      return null;
    }
    debug.step = 'make-response';
    headers.set('Content-Type', 'application/json; charset=utf-8');
    headers.set('ETag', etag);
    headers.set('X-Live-Source', 'visitor-content');
    headers.set(VISITOR_AT, new Date(at).toISOString());
    headers.set(VISITOR_GENERATION, selected.id);
    visitorTiming(headers, debug, instant);
    if (encoding) headers.set('Content-Encoding', encoding);
    return new Response(body, {status: conditional ? 304 : 200, headers});
  } catch (error) {
    discard();
    return visitorException(debug, debug.step, error);
  } finally { clearTimeout(timer); }
}

async function externalShutdown(deadline) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), remaining(2500, deadline));
  try {
    const response = await fetch(HOST_WATCH_URL, {cache: 'no-store', signal: controller.signal});
    if (!response.ok) return null;
    const value = await response.json(), now = Date.now();
    const checked = Date.parse(value?.checked_at), off = Date.parse(value?.host_off_at);
    // false 表示明确在线；读不到探针的 null 不能给断连兜底放行。
    if (value?.state === 'online' && value.diagnosis !== 'host_offline' && value.host_off_at == null &&
        Number.isFinite(checked) && checked <= now && now - checked <= 10 * 60_000) return false;
    if (value?.state !== 'offline' || !Number.isFinite(checked) || !Number.isFinite(off) ||
        checked > now || now - checked > 10 * 60_000 || checked < off) return null;
    // Only the legacy probe lacks a diagnosis and needs the 20-minute threshold here.
    if (value.diagnosis === undefined ? checked - off < 20 * 60_000 : value.diagnosis !== 'host_offline') return null;
    return new Date(off).toISOString();
  } catch { return null; }
  finally { clearTimeout(timer); }
}

export default async function onRequest({request, env = {}}) {
  const url = new URL(request.url), old = url.pathname === '/computer-access/state';
  const screen = url.pathname === prefix + 'screen';
  const homePack = url.pathname === prefix + 'pages/home-v1';
  const instant = Date.now(), now = new Date(instant).toISOString(), device = request.headers.get('X-Cockpit-Device') || '';
  const validDevice = /^[A-Za-z0-9_-]{43}$/.test(device);
  const headers = new Headers({'Cache-Control': 'no-store', Vary: old ? 'Origin, Accept-Encoding, X-Cockpit-Device' : 'X-Cockpit-Device, Origin, Accept-Encoding, ' + VISITOR_GENERATION + ', ' + ORIGIN_SYNC, Date: new Date(instant).toUTCString()});
  headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS'); headers.set('Access-Control-Allow-Headers', 'X-Cockpit-Device, If-None-Match, ' + VISITOR_GENERATION + ', ' + ORIGIN_SYNC);
  headers.set('Access-Control-Expose-Headers', 'ETag, Date, X-Live-Source, X-Live-Fallback-Policy, X-Live-Fallback-Audience, X-Live-Connection, X-Live-Offline-Since, X-Live-Last-Seen, ' + VISITOR_AT + ', ' + VISITOR_GENERATION + ', ' + VISITOR_ERROR); headers.set('Access-Control-Max-Age', '86400');
  if (origins.has(request.headers.get('Origin'))) { headers.set('Access-Control-Allow-Origin', request.headers.get('Origin')); headers.set('Access-Control-Allow-Credentials', 'true'); }
  const reply = (value, status = 200) => { headers.set('Content-Type', 'application/json; charset=utf-8'); return new Response(request.method === 'HEAD' || status === 304 ? null : JSON.stringify(value), {status, headers}); };
  const fail = (error, text, status = 503) => reply({error, text, now}, status);
  if (!old && !url.pathname.startsWith(prefix)) return fail('not_found', '没有这个接口', 404);
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers});
  if (!['GET', 'HEAD'].includes(request.method)) return fail('method', '只接受读取', 405);
  const missingHomePack = () => fail('live_missing', '没有这份访客首页成品', 404);
  if (homePack && (String(url.searchParams) || request.headers.has('X-Cockpit-Device') ||
      request.headers.has(VISITOR_GENERATION) || request.headers.has(ORIGIN_SYNC))) return missingHomePack();
  let route;
  if (!old && !request.headers.has('X-Cockpit-Device')) {
    const debug = {step: 'route', timing: []};
    try {
      route = visitorRoute(url, request.headers.get(VISITOR_GENERATION));
      if (route && request.headers.get(ORIGIN_SYNC) !== '1') {
        const visitor = await visitorReadout(request, url, new Headers(Array.from(headers.entries())), instant, debug, {route});
        if (visitor) return visitor;
      }
    } catch (error) {
      visitorException(debug, debug.step, error);
    }
    if (debug.error) headers.set(VISITOR_ERROR, debug.error);
    visitorTiming(headers, debug, instant);
  }
  if (homePack) return missingHomePack(); // The reader falls back to the original routes; the computer has no bundle route.
  // 网页等 28 秒。可兜底的请求留 2 秒传输，回源前扣掉初读耗时和后续探测、重读的预算。
  const canRetry = route && request.method === 'GET';
  const deadline = canRetry ? instant + 26_000 : Infinity;
  const originWait = old ? 6000 : remaining(22000, deadline - SNAPSHOT_WAIT - VISITOR_WAIT);
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), originWait);
  let connection = 'unreachable', transportFailure = false;
  try {
    let query = url.searchParams;
    if (old) {
      query = new URLSearchParams();
      if (url.searchParams.get('view') === 'cockpit') query.set('view', 'cockpit');
      if (url.searchParams.get('refresh') === '1') query.set('refresh', '1');
    }
    const target = old ? '/computer-access/api/status' : url.pathname, match = request.headers.get('If-None-Match');
    const reqOrigin = request.headers.get('Origin'), reqFetchMode = request.headers.get('Sec-Fetch-Mode');
    const safeOrigin = reqOrigin && origins.has(reqOrigin) ? reqOrigin : '';
    const safeFetchMode = reqFetchMode && /^(cors|navigate|same-origin|no-cors)$/.test(reqFetchMode) ? reqFetchMode : '';
    // 新接口回源要 gzip：隧道里少传四五倍，回源那层也不再因替我们解压把 ETag 改成弱标签。
    // If-None-Match 按标准做弱比较，去掉 W/ 再交给源站（源站只认原样的标签）。
    const began = Date.now();
    let upstream, empty, bytes, stream = old;
    try {
      upstream = await fetch((env.LIVE_ORIGIN || 'https://mcp.wly0829.cn') + target + (String(query) ? '?' + query : ''), {
        method: old ? 'GET' : request.method, headers: {Accept: 'application/json', 'Accept-Encoding': old ? 'identity' : 'gzip', ...(validDevice ? {'X-Cockpit-Device': device} : {}), ...(safeOrigin ? {Origin: safeOrigin} : {}), ...(safeFetchMode ? {'Sec-Fetch-Mode': safeFetchMode} : {}), ...(match ? {'If-None-Match': old ? match : match.replace(/W\//g, '')} : {})}, signal: controller.signal, redirect: 'manual', cache: 'no-store',
        // 平台单次读超时上限 22 秒，整笔回源由上面的计时器提前截止。
        ...(old ? {} : {eo: {timeoutSetting: {readTimeout: 22000}}})});
      empty = request.method === 'HEAD' || [101, 103, 204, 205, 304].includes(upstream.status);
      stream ||= !empty && upstream.status === 200 && curveRoute(url);
      bytes = empty || stream ? null : new Uint8Array(await upstream.arrayBuffer());
    } catch (error) {
      // A broken error body is still an HTTP error, especially for 503.
      transportFailure = !upstream || [200, 502, 504].includes(upstream.status);
      throw error;
    } finally {
      const elapsed = (stream ? 'live_upstream_headers' : 'live_upstream') + ';dur=' + (Date.now() - began);
      // 保留引号占位，只让引号外的逗号参与计时项匹配。
      const sourceTiming = upstream?.headers.get('Server-Timing')?.replace(/"(?:\\.|[^"\\])*(?:"|\\?$)/g, '""');
      const origin = sourceTiming?.match(/(?:^|,)\s*(pcconfig_origin;dur=\d+(?:\.\d+)?)(?=\s*[,;]|\s*$)/)?.[1];
      headers.set('Server-Timing', [headers.get('Server-Timing'), elapsed, origin].filter(Boolean).join(', '));
    }
    if (empty) await upstream.body?.cancel();
    const gzipBytes = bytes?.[0] === 0x1f && bytes[1] === 0x8b;
    const packed = gzipBytes && /gzip/i.test(upstream.headers.get('Content-Encoding') || '');
    if (!old && upstream.status >= 500) {
      const plain = async () => JSON.parse(new TextDecoder().decode(packed ? await gunzip(bytes) : bytes));
      // 源站答了、只是这一项读不到（live_source_unavailable、live_variant_unavailable）也原样转：浏览器按“在线、这一项暂时读不到”显示，不当整个服务掉线（M813）。
      const preserve503 = upstream.status === 503 && (request.method === 'HEAD' ||
        ['live_public_paused', 'live_publication_revoked', 'live_detail_unavailable', 'live_source_unavailable',
          'live_variant_unavailable', 'agents_startup_unavailable', 'agent_hooks_source_unavailable']
          .includes((bytes && await plain().catch(() => null))?.error));
      if (!preserve503) {
        transportFailure = [502, 504].includes(upstream.status);
        if ([500, 503].includes(upstream.status)) connection = 'service';
        throw Error('origin');
      }
    }
    let body = empty ? null : old ? upstream.body : bytes;
    if (stream && !old) {
      try { body = await curveStream(upstream, request, headers, controller.signal); }
      catch (error) { transportFailure = true; throw error; }
    }
    for (const key of ['Content-Type', 'ETag', 'Date']) if (upstream.headers.has(key)) headers.set(key, upstream.headers.get(key));
    if (stream && !old) return new Response(body, {headers});
    const encoding = request.headers.get('Accept-Encoding'), gzip = acceptsGzip(encoding);
    let codec = gzip ? 'not-encoded' : encoding === null ? 'no-accept-encoding' : 'identity-requested';
    if (packed && encoding !== null && !gzip) body = await gunzip(bytes);
    else if (packed) headers.set('Content-Encoding', 'gzip');
    else if (!gzipBytes && bytes?.length && gzip && upstream.status === 200 &&
             /^application\/json(?:\s*;|$)/i.test(headers.get('Content-Type') || '')) {
      let phase = 'constructor';
      try {
        const stream = new CompressionStream('gzip');
        phase = 'stream';
        body = await transformBytes(stream, bytes);
        headers.set('Content-Encoding', 'gzip');
      } catch {
        // Keep the readable upstream response if local encoding fails.
        codec = typeof CompressionStream === 'function' ? 'encoder-' + phase + '-error' : 'encoder-unavailable';
      }
    }
    if (!old && !empty && upstream.status === 200) headers.set('X-Live-Compression', headers.has('Content-Encoding') ? 'gzip' : codec);
    return new Response(body, {status: upstream.status, headers});
  } catch { if (old) return new Response('Upstream unavailable', {status: 504, headers}); }
  finally { clearTimeout(timer); }
  const query = new URLSearchParams(url.searchParams);
  query.delete('refresh');
  query.delete('opened');
  const variant = String(query);
  const resource = url.pathname.slice(prefix.length) + (variant ? '?' + variant : '');
  // 回源失败后并行读取两路关机依据（最长 5 秒），确认在线才重读访客目录。
  const probe = externalShutdown(deadline);
  const snapshot = await cloudSnapshot(screen ? undefined : resource, deadline).catch(() => null);
  const windowsOff = screen || connection === 'unreachable' ? snapshot?.hostOffAt : null;
  const offAt = windowsOff || await probe;
  if (canRetry && transportFailure && offAt === false && snapshot?.unmarked && Date.now() < deadline &&
      typeof snapshot.rules === 'string' && snapshot.rules) {
    const debug = {timing: [headers.get('Server-Timing')]};
    try {
      const retryHeaders = new Headers(Array.from(headers.entries()));
      retryHeaders.delete(VISITOR_ERROR);
      retryHeaders.set('Date', new Date(Date.now()).toUTCString());
      const visitor = await visitorReadout(request, url, retryHeaders, instant, debug,
        {route, deadline, allowStale: true, maxStaleAge: 30 * 60_000, snapshot});
      if (visitor?.status === 200) return visitor;
    } catch { /* Keep the original disconnection response. */ }
  }
  headers.set('X-Live-Connection', screen ? 'unreachable' : connection);
  const shutdown = offAt ? {host_off_basis: windowsOff ? 'windows_poweroff' : 'external_dual_probe', host_off_at: offAt} : null;
  if (shutdown) {
    headers.set('X-Live-Connection', 'host-off');
    headers.set('X-Live-Offline-Since', offAt);
  }
  if (screen || !snapshot) return shutdown ? reply({...shutdown, now}, 503)
    : fail('snapshot_unavailable', screen ? '连不上电脑' : '云端还没有最后一份');
  if (snapshot.lastSeen) headers.set('X-Live-Last-Seen', snapshot.lastSeen);
  headers.set('X-Live-Source', 'oss');
  headers.set('X-Live-Fallback-Policy', FALLBACK_POLICY);
  headers.set('X-Live-Fallback-Audience', snapshot.audience);
  headers.set('ETag', `"live-fallback-${snapshot.audience}"`);
  return reply({error: 'snapshot_metadata_only', at: snapshot.at, now, ...shutdown}, 503);
}
