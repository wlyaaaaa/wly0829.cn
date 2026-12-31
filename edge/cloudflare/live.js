const prefix = '/computer-access/live/v1/';
const origins = new Set(['https://wly0829.cn', 'https://www.wly0829.cn']);
const OSS_FALLBACK_URL = 'https://wly0829-img-media-shanghai.cn-shanghai.oss.aliyuncs.com/live/v1/fallback.json';
const VISITOR_CONTENT = OSS_FALLBACK_URL.replace(/fallback\.json$/, 'visitor-content/');
const VISITOR_AT = 'X-Live-Visitor-Content-At';
const VISITOR_GENERATION = 'X-Live-Visitor-Content-Generation';
const ORIGIN_SYNC = 'X-Live-Origin-Sync';
const VISITOR_ERROR = 'X-Live-Edge-Error';
const visitorAge = (row, path) => row?.max_age_seconds?.[path] === 3600 &&
    !['home', 'home?view=header', 'pages/home-v1'].includes(path) ? 3_600_000 : 1_800_000;
const VISITOR_WAIT = 7000, SNAPSHOT_WAIT = 5000, RECOVERY_WAIT = 8000;
const remaining = (limit, deadline = Infinity) => Math.max(1, Math.min(limit, deadline - Date.now()));
const FALLBACK_POLICY = 'policy-11'; // Same generation as the PCConfig exporter and live client.
const HOST_WATCH_URL = 'https://wly-host-watch.password-factor-service.workers.dev/';
const decoder = new TextDecoder();
const directoryUrl = VISITOR_CONTENT + 'index.json';
// Only two fixed URLs. Keep parsed data, never a response, stream or request.
const ossVersions = new Map();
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

// OSS can omit the gzip header, and fetch can retain it after decoding.
// Check the bytes before forwarding the stream.
async function jsonStream(response, clientEncoding, headers, signal) {
  const [probe, stream] = response.body.tee();
  const reader = probe.getReader();
  // Cancellation of one tee branch need not settle until the other finishes.
  const cancel = () => reader.cancel().catch(() => {});
  signal.addEventListener('abort', cancel);
  let body = stream;
  try {
    const nextChunk = async () => {
      while (!signal.aborted) {
        const {done, value} = await reader.read();
        if (done || signal.aborted) break;
        if (value.byteLength) return ArrayBuffer.isView(value)
          ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength) : new Uint8Array(value);
      }
      throw Error('missing JSON data');
    };
    const first = await nextChunk();
    const packed = first[0] === 0x1f && (first[1] ?? (await nextChunk())[0]) === 0x8b;
    // Leave already decoded JSON to the gateway's native compression.
    if (packed) {
      if (acceptsGzip(clientEncoding)) headers.set('Content-Encoding', 'gzip');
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
  return JSON.parse(decoder.decode(plain));
}

async function readVersion(url, signal, debug, confirm) {
  // Always revalidate. Confirm against this request's original version even if
  // another request has replaced the isolate's copy while the body was opening.
  const prior = confirm || ossVersions.get(url);
  const headers = {'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'};
  if (prior) headers['If-None-Match'] = prior.etag;
  try {
    const get = () => fetch(url, {cache: 'no-store', signal, headers});
    const response = debug ? await visitorTimed(debug, 'live_directory', get) : await get();
    const {status} = response, etag = response.headers.get('ETag');
    if (status === 304 && prior && etag === prior.etag && !signal.aborted) {
      const modified = response.headers.get('Last-Modified');
      return modified ? {...prior, modified} : prior;
    }
    if (status !== 200 || url === directoryUrl && !etag || signal.aborted) {
      ossVersions.delete(url);
      response.body?.cancel().catch(() => {});
      return {status};
    }
    if (confirm && etag === confirm.etag) {
      response.body?.cancel().catch(() => {});
      return confirm;
    }
    if (debug) debug.step = 'parse-directory';
    const value = debug ? await visitorTimed(debug, 'live_directory_json', () => readOssJson(response))
      : await readOssJson(response);
    const row = {status, etag, value, modified: response.headers.get('Last-Modified')};
    if (signal.aborted) throw Error('snapshot');
    if (etag && (url === directoryUrl ? validVisitorDirectory(value) : validSnapshot(value))) ossVersions.set(url, row);
    else ossVersions.delete(url);
    return row;
  } catch (error) {
    ossVersions.delete(url);
    throw error;
  }
}

function validSnapshot(value) {
  const proof = value?.publication;
  return value?.metadata_only === true && proof?.policy === FALLBACK_POLICY &&
    typeof proof.audience === 'string' && /^[a-f0-9]{64}$/.test(proof.audience) &&
    typeof value.at === 'string' && Number.isFinite(Date.parse(value.at));
}

async function cloudSnapshot(resource, deadline) {
  // The fixed OSS address cannot prove that its audience is still current.
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), remaining(SNAPSHOT_WAIT, deadline));
  let value, modified;
  try {
    ({value, modified} = await readVersion(OSS_FALLBACK_URL, controller.signal));
  } finally { clearTimeout(timer); }
  if (!validSnapshot(value)) throw Error('snapshot');
  const proof = value.publication;
  const observed = value.resources?.[resource]?.at;
  const at = typeof observed === 'string' && Number.isFinite(Date.parse(observed)) ? new Date(observed).toISOString() : null;
  const instant = Date.now(), received = Date.parse(modified);
  const shutdown = value.v === 1 && Number.isInteger(value.seq) && value.host_off_basis === 'windows_poweroff' &&
    value.host_off_at === value.at && Date.parse(value.at) <= instant;
  return {at, audience: proof.audience, rules: proof.rules, hostOffAt: shutdown ? new Date(value.at).toISOString() : null,
    unmarked: !('host_off_basis' in value || 'host_off_at' in value),
    lastSeen: Number.isFinite(received) && received <= instant ? new Date(received).toISOString() : null};
}

function isRecordVariant(resource, query) {
  if (query.size !== 1 + Number(query.has('cursor')) || query.has('cursor') && !/^\d{1,9}$/.test(query.get('cursor'))) return false;
  const section = query.get('section');
  return resource === 'projects/phone-collector/records' && section === 'traffic_days30' ||
    resource === 'projects/pcconfig/records' && ['software', 'runtimes', 'startup', 'software_changes', 'software_versions',
      'startup_summary', 'startup_own', 'startup_windows', 'startup_other', 'startup_changes'].includes(section);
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
      'state', 'limit', 'project', 'cursor', 'category', 'date', 'exclude', 'exclude_check_only', 'section', 'points'].includes(key)) return null;
    query.set(key, split < 0 ? '' : decode(item.slice(split + 1)));
  }
  if (query.has('date') && (resource !== 'automation/runs' || query.get('category') !== 'excerpt' ||
      !/^\d{4}-\d\d-\d\d$/.test(query.get('date')) || Array.from(query.keys()).some(k => !['category', 'date', 'cursor'].includes(k)))) return null;
  // 普通目录按 offline_route 排除在线现读的详情。指定代号的续页仍按原目录校验。
  if (!pinned) {
    if (['computer/hardware', 'computer/usage', 'computer/responsiveness',
         'computer/displays/recovery', 'backups/recovery-kit/verification', 'agents/startup'].includes(resource) ||
        resource.startsWith('projects/') && !['projects/changes', 'projects/artifacts'].includes(resource) && !isRecordVariant(resource, query) ||
        resource.startsWith('automation/types/') || query.has('project')) return null;
  }
  if (resource === 'chats' && (query.get('window') === '30d' || ['done', 'archived'].includes(query.get('state'))) ||
      resource === 'ledger' && query.has('before')) return null;
  if (resource === 'computer/charts' && query.get('group') === '长期' && query.get('range') !== '24h') return null;
  if (query.has('points') && (!['computer/charts', 'phone/charts'].includes(resource) ||
      !['240', '480', '960', '1920', '2560'].includes(query.get('points')) ||
      !['24h', '7d'].includes(query.get('range')) ||
      !query.get('group') ||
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

function routeTimestamp(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return NaN;
  const time = Date.parse(value), day = value.slice(0, 10);
  // Date.parse 会把二月三十日归到三月。
  return Number.isFinite(time) && new Date(day).toISOString().startsWith(day) ? time : NaN;
}

function visitorPublicationTime(generation, route, now, maxAge) {
  const published = Date.parse(generation?.published_at ?? generation?.at);
  const routeAt = Object.prototype.hasOwnProperty.call(generation?.route_at || {}, route)
    ? routeTimestamp(generation.route_at[route]) : published;
  const start = Math.min(published, routeAt);
  return published <= now && routeAt <= now && now - start < maxAge ? start : NaN;
}

async function visitorReadout(request, headers, instant, debug, {route, clientEncoding, recovery, deadline = Infinity, paged = false}) {
  const maxAge = row => Math.max(recovery ? 30 * 60_000 : 0, visitorAge(row, route));
  const pinned = request.headers.get(VISITOR_GENERATION);
  const expired = () => {
    if (!pinned || recovery) return null;
    headers.set('Content-Type', 'application/json; charset=utf-8');
    visitorTiming(headers, debug, instant);
    return new Response(request.method === 'HEAD' ? null
      : JSON.stringify({error: 'live_visitor_generation_expired', text: '这份名单已变，请从第一页再读'}),
      {status: 409, headers});
  };
  debug.step = 'start';
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(),
    remaining(recovery ? RECOVERY_WAIT : VISITOR_WAIT, deadline));
  const options = {cache: 'no-store', signal: controller.signal, headers: {'Cache-Control': 'no-cache'}};
  let body = null;
  const discard = () => {
    body?.cancel?.().catch(() => {});
    controller.abort();
  };
  try {
    debug.step = 'read-directory';
    const startOnline = () => recovery || visitorTimed(debug, 'live_metadata', cloudSnapshot)
      .then(status => status?.unmarked ? status : null)
      .catch(error => visitorException(debug, 'read-metadata', error));
    let online = paged && !recovery ? null : startOnline();
    // 8 秒里给探测最多 1 秒先行，已知关机就省掉重读。慢探测与余下 7 秒重读并行。
    let recoveryRules;
    if (recovery) {
      const checked = recovery.then(status => {
        recoveryRules = status?.rules;
        if (!recoveryRules) controller.abort();
      });
      let start;
      await Promise.race([checked, new Promise(resolve => {
        start = setTimeout(resolve, remaining(RECOVERY_WAIT - VISITOR_WAIT, deadline - VISITOR_WAIT));
      })]);
      clearTimeout(start);
      if (controller.signal.aborted) return null;
    }
    const index = await readVersion(directoryUrl, controller.signal, debug);
    if (index.status !== 200) {
      if (index.status === 404 && pinned && !recovery) {
        online ||= startOnline();
        if (await online) return expired();
        return null;
      }
      if (!online) return index.status === 404 ? null : visitorFailure(debug, 'read-directory', 'HTTPError', String(index.status));
      if (!await online) return null;
      if (index.status === 404) return expired();
      return visitorFailure(debug, 'read-directory', 'HTTPError', String(index.status));
    }
    if (!index.etag) return visitorFailure(debug, 'read-directory', 'MetadataError', 'Missing ETag');
    const manifest = index.value;
    if (!validVisitorDirectory(manifest)) return null;
    if (controller.signal.aborted || recoveryRules && manifest.rules !== recoveryRules) return null;
    const selected = visitorGeneration(manifest, pinned);
    // 目录在请求途中可能刚发布。按解析完成时刻判龄，总预算和耗时仍从原请求起算。
    const at = Date.parse(selected?.at), parsedAt = Date.now();
    const published = visitorPublicationTime(selected, route, parsedAt, maxAge(selected));
    if (!/^[a-f0-9]{32}$/.test(selected?.id || '') ||
        !Number.isFinite(at) || at > parsedAt || !Number.isFinite(published)) {
      online ||= startOnline();
      return await online.then(status => status?.rules === manifest.rules) ? expired() : null;
    }
    const file = visitorFile(selected, route);
    if (!/^[a-f0-9]{64}$/.test(file || '')) {
      debug.unlisted = true;
      controller.abort();
      return null;
    }
    online ||= startOnline();
    const admitted = online.then(status => status?.rules === manifest.rules);
    const etag = '"visitor-' + selected.id + '-' + file + '"';
    const conditional = !recovery && (request.headers.get('If-None-Match') || '').split(',')
      .some(value => ['*', etag].includes(value.trim().replace(/^W\//, '')));
    const sendBody = !conditional && request.method === 'GET';
    if (sendBody) {
      debug.step = 'read-body';
      const bodyRead = visitorTimed(debug, 'live_body_headers', () =>
        fetch(VISITOR_CONTENT + 'generations/' + selected.id + '/' + file + '.json.gz', options)
      ).then(packet => ({packet}), error => ({error}));
      // Read the selected object while metadata is still in flight. Nothing can
      // be sent until the rules match and the final directory check succeeds.
      if (!await admitted) {
        controller.abort();
        bodyRead.then(({packet}) => packet?.body?.cancel()).catch(() => {});
        return null;
      }
      const {packet, error} = await bodyRead;
      if (error) throw error;
      if (packet.status !== 200) {
        packet.body?.cancel().catch(() => {});
        return visitorFailure(debug, 'read-body', 'HTTPError', String(packet.status));
      }
      body = await jsonStream(packet, clientEncoding, headers, controller.signal);
    } else if (!await admitted) return null;
    // Confirm last. A conditional GET returns either the same ETag without a body
    // or the renewed directory itself, without another OSS round trip.
    debug.step = 'confirm-directory';
    let confirmed = selected;
    const stillListed = await visitorTimed(debug, 'live_confirm', async () => {
      const {value: latest} = await readVersion(directoryUrl, controller.signal, null, index);
      if (latest === manifest) return true;
      if (!validVisitorDirectory(latest) || latest.rules !== manifest.rules) return false;
      confirmed = visitorGeneration(latest, pinned);
      return confirmed?.id === selected.id && Date.parse(confirmed.at) === at && visitorFile(confirmed, route) === file;
    });
    const checkedAt = Date.now();
    if (!stillListed || controller.signal.aborted || checkedAt >= deadline ||
        !(visitorPublicationTime(confirmed, route, checkedAt, maxAge(confirmed)) >= published)) {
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

export default async function onRequest({request, env = {}, clientEncoding = request.headers.get('Accept-Encoding')}) {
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
  let route, visitorUnlisted = false;
  const pagedRequest = url.searchParams.has('cursor');
  if (!old && !request.headers.has('X-Cockpit-Device')) {
    const debug = {step: 'route', timing: []};
    try {
      route = visitorRoute(url, request.headers.get(VISITOR_GENERATION));
      if (route && request.headers.get(ORIGIN_SYNC) !== '1') {
        const visitor = await visitorReadout(request, new Headers(Array.from(headers.entries())), instant, debug, {route, clientEncoding, paged: pagedRequest});
        if (visitor) return visitor;
        visitorUnlisted = Boolean(debug.unlisted);
      }
    } catch (error) {
      visitorException(debug, debug.step, error);
    }
    if (debug.error) headers.set(VISITOR_ERROR, debug.error);
    visitorTiming(headers, debug, instant);
  }
  if (homePack) return missingHomePack(); // The reader falls back to the original routes; the computer has no bundle route.
  // 网页等 28 秒。留 2 秒传输，探测和重读共用最后 8 秒，初读用时也从回源预算中扣除。
  // 带 cursor= 的分页路由未入 OSS 清单（或显式回源同步）时不白扣回源预算，给满 22s。
  const skipPagedRetry = pagedRequest && (visitorUnlisted || request.headers.get(ORIGIN_SYNC) === '1');
  const canRetry = route && !skipPagedRetry && request.method === 'GET';
  const deadline = canRetry ? instant + 26_000 : Infinity;
  const originWait = old ? 10000 : remaining(22000, deadline - RECOVERY_WAIT);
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
        method: old ? 'GET' : request.method, headers: {Accept: 'application/json', 'Accept-Encoding': old ? 'identity' : 'gzip',
          'X-Live-Origin-Budget-Ms': String(Math.max(1000, Math.round(originWait))),
          ...(validDevice ? {'X-Cockpit-Device': device} : {}), ...(safeOrigin ? {Origin: safeOrigin} : {}),
          ...(safeFetchMode ? {'Sec-Fetch-Mode': safeFetchMode} : {}), ...(match ? {'If-None-Match': old ? match : match.replace(/W\//g, '')} : {})},
        signal: controller.signal, redirect: 'manual', cache: 'no-store'});
      empty = request.method === 'HEAD' || [101, 103, 204, 205, 304].includes(upstream.status);
      stream ||= !empty && upstream.status === 200;
      bytes = empty || stream ? null : new Uint8Array(await upstream.arrayBuffer());
    } catch (error) {
      // A broken error body is still an HTTP error, especially for 503.
      transportFailure = !upstream || [200, 502, 504, 520, 521, 522, 523, 524, 530].includes(upstream.status);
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
      const plain = async () => JSON.parse(decoder.decode(packed ? await gunzip(bytes) : bytes));
      // 源站答了、只是这一项读不到（live_source_unavailable、live_variant_unavailable）也原样转：浏览器按“在线、这一项暂时读不到”显示，不当整个服务掉线（M813）。
      const preserve503 = upstream.status === 503 && (request.method === 'HEAD' ||
        ['live_public_paused', 'live_publication_revoked', 'live_detail_unavailable', 'live_source_unavailable',
          'live_variant_unavailable', 'agents_startup_unavailable', 'agent_hooks_source_unavailable']
          .includes((bytes && await plain().catch(() => null))?.error));
      if (!preserve503) {
        transportFailure = [502, 504, 520, 521, 522, 523, 524, 530].includes(upstream.status);
        if ([500, 503].includes(upstream.status)) connection = 'service';
        throw Error('origin');
      }
    }
    let body = empty ? null : old ? upstream.body : bytes;
    if (stream && !old) {
      try { body = await jsonStream(upstream, clientEncoding, headers, controller.signal); }
      catch (error) { transportFailure = true; throw error; }
    }
    for (const key of ['Content-Type', 'ETag', 'Date']) if (upstream.headers.has(key)) headers.set(key, upstream.headers.get(key));
    if (stream && !old) return new Response(body, {headers});
    if (packed && clientEncoding !== null && !acceptsGzip(clientEncoding)) body = await gunzip(bytes);
    else if (packed) headers.set('Content-Encoding', 'gzip');
    return new Response(body, {status: upstream.status, headers});
  } catch { if (old) return new Response('Upstream unavailable', {status: 504, headers}); }
  finally { clearTimeout(timer); }
  const query = new URLSearchParams(url.searchParams);
  query.delete('refresh');
  query.delete('opened');
  const variant = String(query);
  const resource = url.pathname.slice(prefix.length) + (variant ? '?' + variant : '');
  // 两路关机依据与访客成品并行读取。只有两路都确认在线，才允许用同规则的成品。
  const probe = externalShutdown(deadline);
  const status = cloudSnapshot(screen ? undefined : resource, deadline).catch(() => null).then(async snapshot => {
    const windowsOff = screen || connection === 'unreachable' ? snapshot?.hostOffAt : null;
    return {snapshot, windowsOff, offAt: windowsOff || await probe};
  });
  if (canRetry && transportFailure && Date.now() < deadline) {
    const recovery = status.then(({offAt, snapshot}) => offAt === false && snapshot?.unmarked &&
      typeof snapshot.rules === 'string' && snapshot.rules ? snapshot : null);
    const debug = {timing: [headers.get('Server-Timing')]};
    try {
      const retryHeaders = new Headers(Array.from(headers.entries()));
      retryHeaders.delete(VISITOR_ERROR);
      retryHeaders.set('Date', new Date(Date.now()).toUTCString());
      const visitor = await visitorReadout(request, retryHeaders, instant, debug, {route, clientEncoding, deadline, recovery});
      if (visitor?.status === 200) return visitor;
    } catch { /* Keep the original disconnection response. */ }
  }
  const {snapshot, windowsOff, offAt} = await status;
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
