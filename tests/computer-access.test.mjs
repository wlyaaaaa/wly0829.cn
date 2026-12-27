import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { GRANT_STAGE_KEY, HOST_ORIGIN, adaptStatus, apiRequest, beijingTime, canEndGrant, canRetryVerification, canRestartUnsubmittedGrant, capacity, createGrantAttempt, createGrantRecovery, saveGrantRequest, createStatusReader, durationMinutes, errorMessages, grantLabel, grantResultNeedsQuery, hardwareBasis, hardwareSnapshot, isAccessOrigin, isHostOrigin, markGrantVerificationSubmitted, memorySpecification, networkConnection, readGrantStage, queryResultUpdate, rate, reductionAction, reductionFailureResult, resourceReadLabel, successfulGrantSnapshot, successfulReductionSnapshot, unresolvedAction } from "../app/computer-access-model.js";

test("all three close requests carry the paired device and settle unpaired rejection", async () => {
  const source = await readFile(new URL("../scripts/b2-live-runtime.js", import.meta.url), "utf8");
  const closeSource = source.slice(source.indexOf("async function lock("), source.indexOf("\nconst dialog="));
  const originalFetch = globalThis.fetch, token = "paired_" + "x".repeat(36);
  try {
    for (const kind of ["personal-data", "unrestricted", "windows"]) {
      for (const stored of [token, null, "invalid", "unreadable", "r".repeat(43)]) {
        let sent, result, notice;
        globalThis.fetch = async (url, options) => {
          sent = { url, ...options };
          return new Response(JSON.stringify(stored === token ? { state: "succeeded" } : { status: "error", error: "cockpit_owner_required" }), { status: stored === token ? 200 : 403 });
        };
        const env = { busy: false, formal: true, online: () => true, base: "https://synthetic.invalid", actions: [],
          status: { state_version: "v1", public_actions: { lock_data: true, end_unrestricted: true, lock_windows: true },
            personal_data: { state: "unlocked", expires_at_unix: 200 }, unrestricted: { state: "active", expires_at_unix: 200 }, host: { screen_state: "unlocked" } },
          localStorage: { getItem(key) { assert.equal(key, "wly-cockpit-device"); if (stored === "unreadable") throw Error("storage unavailable"); return stored; } },
          reader: { invalidate() {}, read() {} }, crypto: { randomUUID: () => "fake-request" }, clock: () => 100, createGrantRecovery: () => ({ start() {} }), render() {},
          rememberAction: value => { result = value; }, message: text => { notice = text; },
          apiRequest, canEndGrant, unresolvedAction, successfulReductionSnapshot, queryResultUpdate, reductionFailureResult, errorMessages };
        vm.runInNewContext(closeSource + "\nthis.close = lock;", env);
        await env.close(kind);
        assert.equal(sent.url, `https://synthetic.invalid/computer-access/api/locks/${kind}`);
        assert.equal(sent.method, "POST");
        assert.equal(sent.headers["X-Cockpit-Device"], /^[A-Za-z0-9_-]{43}$/.test(stored || "") ? stored : undefined);
        assert.equal(result.state, stored === token ? "succeeded" : "failed");
        assert.equal(unresolvedAction(result), false);
        if (stored === token) assert.doesNotMatch(notice, /未确认/);
        else { assert.equal(result.request_created, false); assert.equal(notice, "这台设备没配对，不能在这里关。"); }
      }
    }
  } finally { globalThis.fetch = originalFetch; }
});

test("only a complete authoritative grant updates remaining time and returns the form to ready", () => {
  const before = { state_version: "old", personal_data: { state: "unlocked", expires_at_unix: 100 }, unrestricted: { state: "active", expires_at_unix: 200 } };
  const success = { state: "succeeded", personal_data: { state: "succeeded", expires_at_unix: 300 } };
  const next = successfulGrantSnapshot(before, success, true);
  assert.equal(next.personal_data.expires_at_unix, 300);
  assert.deepEqual(next.unrestricted, before.unrestricted);
  assert.equal(next.state_version, "");
  assert.equal(before.personal_data.expires_at_unix, 100);
  for (const invalid of [{ ...success, state: "partial" }, { ...success, state: "unknown" }, { state: "succeeded" }, { state: "succeeded", personal_data: { state: "unknown", expires_at_unix: 300 } }]) assert.equal(successfulGrantSnapshot(before, invalid, true), null);
});

test("authorization calls reuse the paired device and busy verification is known unsubmitted", async () => {
  const caller = globalThis.fetch, storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const token = "p".repeat(43), calls = [];
  try {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => token } });
    globalThis.fetch = async (url, options) => {
      assert.equal(options.headers["X-Cockpit-Device"], token);
      calls.push(new URL(url).pathname.replace("/computer-access/api", ""));
      const busy = url.endsWith("/verify") && calls.length === 2;
      return new Response(JSON.stringify(busy ? { status: "error", error: "public_request_temporarily_busy" }
        : { request_id: "req", state: url.endsWith("/verify") ? "succeeded" : "pending", csrf_token: "fixture" }), { status: busy ? 503 : 200 });
    };
    const api = (path, options) => apiRequest(HOST_ORIGIN, path, options);
    const attempt = createGrantAttempt({ requestId: "req", body: {}, api, onCreated() {} });
    const result = await attempt.run("012345");
    assert.equal(result.factor_submitted, false);
    assert.equal(result.request_created, true);
    assert.equal(result.state, "pending");
    assert.equal(grantResultNeedsQuery(result), true);
    let sending = 0;
    const retry = createGrantAttempt({ requestId: "req", existing: true, api, onCreated() {}, onVerificationStarted() { sending++; } });
    assert.equal((await retry.run("123456")).state, "succeeded");
    assert.equal(retry.factorSubmitted, true);
    assert.equal(sending, 1);
    await api("/requests/cooldown");
    assert.deepEqual(calls, ["/requests", "/requests/req/verify", "/requests/req", "/requests/req/verify", "/requests/cooldown"]);
  } finally {
    globalThis.fetch = caller;
    if (storage) Object.defineProperty(globalThis, "localStorage", storage);
    else delete globalThis.localStorage;
  }
});

test("reducing actions settle explicit precreate rejection without inventing certainty for lost responses", () => {
  for (const error of ["public_state_changed", "public_lock_disabled", "public_owner_end_disabled", "public_windows_lock_disabled", "public_request_invalid"]) {
    const result = reductionFailureResult({ data: { error } }, "request-1", "windows");
    assert.equal(result.state, "failed");
    assert.equal(result.request_created, false);
    assert.equal(unresolvedAction(result), false);
    assert.equal(reductionFailureResult({ data: { error } }, "request-1", "windows", true).state, "unknown");
  }
  for (const failure of [new Error("network"), { data: { error: "public_access_unavailable" } }, { data: { error: "public_request_not_found" } }]) {
    assert.equal(reductionFailureResult(failure, "request-1", "windows").state, "unknown");
  }
});

test("hour input uses decimal half-up minutes and rejects out-of-range values before rounding", () => {
  for (const [input, expected] of [[".5", 30], ["1.", 60], ["0.5", 30], ["1.23", 74], ["2.25", 135], ["6.8", 408], ["17.3", 1038], ["72", 4320], ["1.225", 74], ["1.2249999999999999999999999", 73]]) assert.equal(durationMinutes(input), expected, input);
  for (const input of ["", " ", "0", "-1", "0.49999999", "72.000001", "NaN", "Infinity", "1e2", "1x", "."]) assert.equal(durationMinutes(input), null, input);
});

test("only the two exact HTTPS origins may display and submit the verification form", () => {
  for (const origin of ["https://wly0829.cn", "https://mcp.wly0829.cn"]) {
    assert.equal(isAccessOrigin(origin), true);
    assert.equal(isAccessOrigin(origin, false), false, "embedded pages cannot conduct verification");
  }
  assert.equal(isHostOrigin("https://mcp.wly0829.cn"), true);
  for (const origin of ["http://wly0829.cn", "http://mcp.wly0829.cn", "https://mcp.wly0829.cn.evil.test", "https://wly0829.cn.evil.test", "http://localhost:4179"]) assert.equal(isAccessOrigin(origin), false);
});

test("historical grant results never restore current authority and current_state wins on POST", () => {
  const before = { state_version: "new", unrestricted: { state: "inactive", expires_at_unix: 0 } };
  const old = { state: "succeeded", unrestricted: { state: "succeeded", expires_at_unix: 9999999999 } };
  assert.equal(successfulGrantSnapshot(before, old), null);
  assert.equal(successfulGrantSnapshot(before, { ...old, unrestricted: { ...old.unrestricted, current_state: "revoked" } }, true).unrestricted.state, "revoked");
});

test("fresh reduction receipts immediately project actual phase, historical receipts never end newer grants", () => {
  const before = { state_version: "new", personal_data: { state: "unlocked", expires_at_unix: 300 }, unrestricted: { state: "active", expires_at_unix: 300 } };
  for (const phase of ["locked", "closing"]) {
    const result = { action: "personal-data", state: "succeeded", personal_data: { state: phase, expires_at_unix: 0 } };
    const projected = successfulReductionSnapshot(before, result, true);
    assert.equal(projected.personal_data.state, phase);
    assert.equal(projected.personal_data.expires_at_unix, 0);
    assert.equal(projected.state_version, "");
    assert.deepEqual(projected.unrestricted, before.unrestricted);
    assert.equal(successfulReductionSnapshot(before, result), null);
  }
  const result = { action: "unrestricted", state: "succeeded", unrestricted: { state: "inactive", expires_at_unix: 0 } };
  assert.equal(successfulReductionSnapshot(before, result, true).unrestricted.state, "inactive");
  assert.equal(successfulReductionSnapshot(before, result), null);
  assert.equal(successfulReductionSnapshot(before, { state: "succeeded", action: "windows" }, true), null);
});

test("hardware adapter preserves missing, disconnected and stale observations", () => {
  const adapted = adaptStatus({ hardware: {
    cpu: { temperature_celsius: 52, sources: { temperature_celsius: { status: "stale", observed_at_unix: 123, timestamp_basis: "sample" } } },
    memory: { installed_bytes: 64 * 1024 ** 3, total_bytes: 61.6 * 1024 ** 3 },
    network: { download_bytes_per_second: null },
    volumes: [{ letter: "H:", connected: false, total_bytes: null, type: "removable" }, { letter: "Z:", type: "ramdisk", total_bytes: 1024 ** 3 }],
  } });
  assert.equal(adapted.hardware.cpu.temperature_c.state, "stale");
  assert.equal(adapted.hardware.cpu.observed_at_unix, 123);
  assert.equal(capacity(adapted.hardware.memory.installed_total_bytes), "64.0 GiB");
  assert.equal(adapted.hardware.volumes[0].state, "disconnected");
  assert.equal(capacity(adapted.hardware.volumes[0].total_bytes), "暂无数据");
  assert.match(adapted.hardware.volumes[1].mapping, /不计入物理盘容量/);
  assert.equal(rate(adapted.hardware.network.download_bytes_per_second), "暂无数据");
  assert.equal(rate({ value: 1024 ** 2, state: "stale" }), "1 MiB/s（已过期）");
});

test("group time follows the dynamic read while individual static and unknown sample times remain intact", () => {
  const cpu = adaptStatus({ hardware: { cpu: { model: "synthetic", temperature_celsius: 42, sources: {
    model: { observed_at_unix: 100, status: "ok", timestamp_basis: "sample" },
    temperature_celsius: { observed_at_unix: 200, status: "ok", source: "sensor", timestamp_basis: "provider_read" },
  } } } }).hardware.cpu;
  assert.equal(cpu.observed_at_unix, 200);
  assert.equal(cpu.model.observed_at_unix, 100);
  assert.equal(cpu.temperature_c.timestamp_basis, "provider_read");
  assert.equal(cpu.temperature_c.source, "sensor");
  assert.equal(cpu.timestamp_basis, "provider_read");
  assert.equal(hardwareBasis("LHM core average clock", "frequency"), "各核心当前频率的平均值");
  assert.match(hardwareBasis("lowest-metric active physical IPv4 default route; tunnels excluded", "network"), /不重复累计隧道/);
});

test("same-form retry requires a definite pre-commit failure and never retries unknown or partial commit", () => {
  for (const error of ["totp_verification_failed", "public_totp_cooldown", "public_totp_not_ready"])
    assert.equal(canRetryVerification({ state: "failed", error }), true);
  for (const value of [{ state: "pending", error: "public_totp_cooldown" }, { state: "unknown", error: "totp_verification_failed" }, { state: "failed", error: "public_access_response_unknown" }, { state: "failed", error: "totp_verification_failed", personal_data: { state: "succeeded" } }, { state: "partial", error: "totp_verification_failed" }])
    assert.equal(canRetryVerification(value), false);
});

function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
test("one user submit creates then verifies the exact bound request once", async () => {
  const calls = [];
  const attempt = createGrantAttempt({ requestId: "synthetic-id", body: { purpose: "personal_data", duration_hours: "1.23", combined: false }, onCreated() {}, api: async (path, options) => {
    calls.push({ path, options });
    return path === "/requests" ? { request_id: "synthetic-id", state: "pending", csrf_token: "synthetic-csrf" } : { state: "succeeded" };
  } });
  assert.deepEqual(await attempt.run("000000"), { state: "succeeded" });
  assert.deepEqual(calls.map(call => call.path), ["/requests", "/requests/synthetic-id/verify"]);
  assert.equal(calls[1].options.csrf, "synthetic-csrf");
  assert.equal(calls[1].options.body.totp, "000000");
});

test("unprepared, failed or mismatched create responses never receive the code", async () => {
  for (const prepared of [{ request_id: "synthetic-id", state: "failed", error: "public_totp_cooldown" }, { request_id: "synthetic-id", state: "unknown" }, { request_id: "another-id", state: "pending", csrf_token: "synthetic-csrf" }]) {
    const paths = [];
    const attempt = createGrantAttempt({ requestId: "synthetic-id", body: {}, onCreated() {}, api: async path => { paths.push(path); return prepared; } });
    await attempt.run("000000");
    assert.deepEqual(paths, ["/requests"]);
  }
});

test("cancel while create is pending cancels that request and never sends a factor", async () => {
  const created = deferred(), calls = [];
  const attempt = createGrantAttempt({ requestId: "synthetic-id", body: {}, onCreated() {}, api: async path => {
    calls.push(path); return path === "/requests" ? created.promise : { state: "cancelled" };
  } });
  const running = attempt.run("000000"), cancelling = attempt.cancel();
  created.resolve({ request_id: "synthetic-id", state: "pending", csrf_token: "synthetic-csrf" });
  assert.equal(await running, null);
  assert.deepEqual(await cancelling, { state: "cancelled" });
  assert.deepEqual(calls, ["/requests", "/requests/synthetic-id/cancel"]);
});

test("explicit creation rejection racing cancellation is recoverable without a nonexistent saved request", async () => {
  let reject;
  const created = new Promise((_, fail) => { reject = fail; });
  const calls = [];
  const attempt = createGrantAttempt({ requestId: "synthetic-id", body: {}, onCreated() { throw new Error("not created"); },
    api: async path => { calls.push(path); return created; } });
  const running = attempt.run("000000"), cancelling = attempt.cancel();
  reject(Object.assign(new Error("rejected"), { data: { status: "error", error: "public_state_changed" } }));
  assert.equal(await running, null);
  const result = await cancelling;
  assert.equal(result.state, "cancelled");
  assert.equal(result.request_created, false);
  assert.equal(result.factor_submitted, false);
  assert.deepEqual(calls, ["/requests"]);
});

test("cancel while verify is pending suppresses late verify and preserves actual cancel readback", async () => {
  for (const terminal of ["cancelled", "succeeded"]) {
    const verified = deferred(), started = deferred();
    const attempt = createGrantAttempt({ requestId: "synthetic-id", body: {}, onCreated() {}, api: async path => {
      if (path === "/requests") return { request_id: "synthetic-id", state: "pending", csrf_token: "synthetic-csrf" };
      if (path.endsWith("/verify")) { started.resolve(); return verified.promise; }
      return { state: terminal };
    } });
    const running = attempt.run("000000"); await started.promise;
    assert.deepEqual(await attempt.cancel(), { state: terminal });
    verified.resolve({ state: "succeeded" });
    assert.equal(await running, null);
  }
});

test("expired grants never render as active, unknown never means locked", () => {
  assert.equal(grantLabel({ state: "active", expires_at_unix: 100 }, 101), "已到期 · 等待主机确认");
  assert.equal(grantLabel(null, 101), "状态未知");
  assert.equal(grantLabel({ state: "closing" }, 101), "正在关闭资料");
});

test("all absolute display times use Beijing time regardless of the browser timezone", () => {
  assert.equal(beijingTime(Date.UTC(2026, 8, 24, 0, 30) / 1000), "2026/09/24 08:30:00 北京时间");
  assert.equal(beijingTime(Date.UTC(2026, 8, 23, 20, 30) / 1000, true), "04:30:00 北京时间");
  assert.equal(beijingTime(null), "时间未知");
});

test("unknown reduction requests remain classified separately from factor requests", () => {
  assert.equal(reductionAction({ action: "windows", state: "unknown" }), "windows");
  assert.equal(reductionAction({ error: "public_windows_lock_result_unknown", state: "unknown" }), "windows");
  assert.equal(reductionAction({ state: "unknown" }), null);
  assert.equal(unresolvedAction({ state: "unknown" }), true);
  assert.equal(unresolvedAction({ state: "failed" }), false);
});

test("lookup feedback distinguishes unchanged unknown, new success and query failure without changing old truth", () => {
  const previous = { request_id: "same-id", action: "windows", state: "unknown", error: "public_windows_lock_result_unknown" };
  const unchanged = queryResultUpdate(previous, previous, 100);
  assert.equal(unchanged.state, "unknown");
  assert.equal(unchanged.query_state, "unchanged");
  assert.equal(unchanged.queried_at_unix, 100);
  const succeeded = queryResultUpdate(previous, { request_id: "same-id", state: "succeeded" }, 110);
  assert.equal(succeeded.query_state, "updated");
  assert.equal(succeeded.error, undefined);
  assert.equal(succeeded.action, "windows");
  const failed = queryResultUpdate(succeeded, null, 120, true);
  assert.equal(failed.query_state, "failed");
  assert.equal(failed.state, "succeeded");
  assert.equal(failed.request_id, "same-id");
});

for (const [code, message] of [["public_state_changed", /状态已变化/], ["public_totp_code_already_used", /这个验证码已使用，请等下一个验证码后重新办理。已有授权保持原期限。/]]) test(`logical API failure ${code} shows its specific guidance without preparing a factor request`, async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ status: "error", error: code }), { status: 200 });
  try { await assert.rejects(apiRequest("", "/requests", { method: "POST", body: {} }), message); }
  finally { globalThis.fetch = originalFetch; }
});

test("status reads do not overlap and a late old poll cannot overwrite operation readback", async () => {
  const pending = [], seen = [];
  const reader = createStatusReader(signal => new Promise(resolve => pending.push({ resolve, signal })), data => seen.push(data), error => { throw error; });
  const first = reader.read();
  await reader.read();
  assert.equal(pending.length, 1);
  reader.invalidate();
  assert.equal(pending[0].signal.aborted, true);
  const second = reader.read({ replace: true });
  pending[1].resolve("new-state"); await second;
  pending[0].resolve("old-state"); await first;
  assert.deepEqual(seen, ["new-state"]);
});

test("built authorization page preserves the S13 form and state DOM", async () => {
  const html = await readFile(new URL("../dist/computer-access/index.html", import.meta.url), "utf8");
  for (const key of ["pd", "ur", "win"]) {
    const cell = html.match(new RegExp(`<article\\b[^>]*class="cell"[^>]*data-key="${key}"[\\s\\S]*?<\\/article>`))?.[0];
    assert.ok(cell, key);
    for (const name of ["cell__state", "cell__acts"]) assert.ok(cell.includes(`class="${name}"`), name);
  }
  for (const id of ["dealbar", "deal-tpl"]) assert.ok(html.includes(`id="${id}"`), id);
  assert.equal((html.match(/aria-label="第 [1-6] 位"/g) || []).length, 6);
  assert.ok(html.indexOf('id="cell-pd"') < html.indexOf('id="dealbar"'));
  assert.match(html, /name="referrer" content="strict-origin-when-cross-origin"/);
});


test("end buttons reflect actual grant state without conflating pending request cancellation", () => {
  for (const state of ["locked", "inactive", "expired", "revoked", "unknown"]) assert.equal(canEndGrant({ state, expires_at_unix: 200 }, 100), false);
  for (const state of ["unlocked", "active"]) {
    assert.equal(canEndGrant({ state, expires_at_unix: 200 }, 100), true);
    assert.equal(canEndGrant({ state, expires_at_unix: 100 }, 100), false);
  }
  for (const state of ["opening", "closing"]) assert.equal(canEndGrant({ state, expires_at_unix: 0 }, 100), true);
  assert.equal(canEndGrant(null, 100), false);
});

test("manual refresh reaches the status fetch without changing singleflight or generation safety", async () => {
  const pending = [], seen = [];
  const reader = createStatusReader((signal, options) => new Promise(resolve => pending.push({ signal, options, resolve })), (data, options) => seen.push({ data, options }), error => { throw error; });
  const initial = reader.read();
  await reader.read({ refresh: true });
  assert.equal(pending.length, 1);
  assert.equal(pending[0].options.refresh, false);
  reader.invalidate();
  const fresh = reader.read({ refresh: true });
  assert.equal(pending[1].options.refresh, true);
  pending[1].resolve("fresh"); await fresh;
  pending[0].resolve("old"); await initial;
  assert.deepEqual(seen, [{ data: "fresh", options: { refresh: true } }]);
});

test("reload cache projection strips all authority and request fields", () => {
  const saved = hardwareSnapshot({ hardware: { cpu: { model: "synthetic", usage_percent: 10 } }, hardware_observed_at_unix: 90, observed_at_unix: 100, personal_data: { state: "unlocked" }, unrestricted: { state: "active" }, state_version: "old", totp: "synthetic", request_id: "old" });
  assert.deepEqual(Object.keys(saved).sort(), ["hardware", "hardware_observed_at_unix", "observed_at_unix"]);
  assert.equal(saved.observed_at_unix, 90);
  assert.equal(hardwareSnapshot(null), null);
  assert.equal(hardwareSnapshot({ hardware: {} }), null);
});

test("initial page GET is consumed once and cancellation blocks its late result", async () => {
  let finishEarly, cancelled = 0, fetched = 0;
  const seen = [];
  const initialRead = { started: 100, promise: new Promise(resolve => { finishEarly = resolve; }), cancel: () => cancelled++ };
  const reader = createStatusReader(async () => { fetched++; return "current"; }, data => seen.push(data), error => { throw error; }, { initialRead, now: () => 200 });
  const first = reader.read();
  assert.equal(fetched, 0);
  reader.invalidate();
  assert.equal(cancelled, 1);
  await reader.read({ refresh: true });
  finishEarly("old"); await first;
  assert.deepEqual(seen, ["current"]);
  assert.equal(fetched, 1);
});

test("initial page GET expires during slow hydration and retains service failure classification", async () => {
  let cancelled = 0, fetched = 0;
  const seen = [], failures = [];
  const early = { started: 100, promise: Promise.resolve("old"), cancel: () => cancelled++ };
  const reader = createStatusReader(async () => { fetched++; return "fresh"; }, value => seen.push(value), error => failures.push(error), { initialRead: early, now: () => 10200 });
  await reader.read();
  assert.equal(cancelled, 1); assert.equal(fetched, 1); assert.deepEqual(seen, ["fresh"]);
  const serviceError = Object.assign(new Error("service"), { httpStatus: 502 });
  const offline = createStatusReader(async () => { throw new Error("must not double-fetch"); }, value => seen.push(value), error => failures.push(error), { initialRead: { ...early, promise: Promise.reject(serviceError) }, now: () => 200 });
  await offline.read();
  assert.equal(failures[0].httpStatus, 502);
});

test("built access page binds the current grant model, formal origins and recovery runtime", async () => {
  const dist = new URL("../dist/", import.meta.url);
  const html = await readFile(new URL("computer-access/index.html", dist), "utf8");
  const manifest = JSON.parse(await readFile(new URL("release-manifest.json", dist), "utf8"));
  const runtimeUrl = html.match(/<script\b[^>]*src="([^"]*\/auth\.js)"/)?.[1];
  assert.ok(runtimeUrl, "access runtime is referenced");
  const artifact = url => Object.entries(manifest.oss.objects).find(([, row]) => row.url === url)?.[0];
  const runtimePath = artifact(runtimeUrl);
  assert.ok(runtimePath, "access runtime belongs to the finalized manifest");
  const runtime = await readFile(new URL(runtimePath, dist), "utf8");
  assert.match(runtime, /createGrantRecovery\(\(\) => query\(\)/);
  assert.match(runtime, /const local = !isAccessOrigin\(location\.origin, window\.top === window\)/);
  const imports = [];
  const win = {};
  vm.runInNewContext(runtime.replace(/\bimport\s*\(/g, "captureImport("), {
    window: win,
    performance: { now: () => 0 },
    setTimeout: () => 0,
    clearTimeout() {},
    addEventListener() {},
    removeEventListener() {},
    document: {
      hidden: false,
      addEventListener() {},
      removeEventListener() {},
      querySelectorAll: () => [],
      createElement: () => ({ remove() {} }),
      head: { append() {} },
    },
    captureImport(specifier) {
      imports.push(specifier);
      return new Promise(() => {}); // Stop at the first request without loading the remote module.
    },
  });
  assert.equal(imports.length, 1, "the runtime requests its authorization model");
  const modelPath = artifact(new URL(imports[0], runtimeUrl).href);
  assert.ok(modelPath, "current access model belongs to the finalized manifest");
  assert.equal(await readFile(new URL(modelPath, dist), "utf8"), await readFile(new URL("../app/computer-access-model.js", import.meta.url), "utf8"));
});

test("computer routes stay in the current tab while external links retain their target", async () => {
  const html = await readFile(new URL("../dist/computer-access/index.html", import.meta.url), "utf8");
  const anchors = html.match(/<a\b[^>]*>/g) || [];
  for (const route of ["/mcp/", "/computer-access/", "/live/"]) {
    const tags = anchors.filter(tag => tag.includes(`href="${route}"`));
    assert.ok(tags.length, route);
    for (const tag of tags) assert.ok(!tag.includes('target="_blank"'), tag);
  }
  for (const tag of anchors.filter(tag => /href="\//.test(tag))) assert.ok(!tag.includes('target="_blank"'), tag);
  for (const tag of anchors.filter(tag => /href="https?:/.test(tag))) assert.match(tag, /target="_blank"[^>]*rel="[^"]*noopener/);
});

test("hardware specifications preserve actual inventory and dynamic link evidence", () => {
  const source = (observed_at_unix) => ({ status: "ok", observed_at_unix, timestamp_basis: "sample" });
  const status = adaptStatus({ hardware: {
    memory: { type: "DDR5", data_rate_mt_s: 6200, module_count: 2, module_capacity_bytes: 32 * 1024 ** 3, manufacturer: "Synthetic", timings: null, used_bytes: 1024, sources: { type: source(10), data_rate_mt_s: source(10), manufacturer: source(10), timings: source(10), used_bytes: source(20) } },
    network: { model: "Synthetic adapter", connection_type: "ethernet", link_speed_bps: 2500000000, sources: { model: source(10), connection_type: source(20), link_speed_bps: source(20) } },
    volumes: [{ letter: "C:", filesystem: "ReFS", sources: { filesystem: source(10), used_bytes: source(20) } }],
  } });
  const memory = memorySpecification(status.hardware.memory);
  assert.equal(memory.standard, "DDR5-6200"); assert.equal(memory.modules, "2 × 32.0 GiB"); assert.equal(memory.timings, null);
  assert.equal(memorySpecification({ timings: "36-38-38-80" }).timings, "时序 36-38-38-80");
  assert.equal(status.hardware.memory.observed_at_unix, 20); assert.equal(status.hardware.memory.type.observed_at_unix, 10);
  assert.equal(networkConnection(status.hardware.network), "有线以太网 · 2.5 Gbps");
  assert.equal(networkConnection({ connection_type: "wifi", link_speed_bps: 1200000000 }), "Wi-Fi · 1.2 Gbps");
  assert.equal(networkConnection({ connection_type: "physical", link_speed_bps: null }), "物理网络 · 链路速率未读取");
  assert.equal(status.hardware.network.model.observed_at_unix, 10); assert.equal(status.hardware.network.link_speed_bps.observed_at_unix, 20);
  assert.equal(status.hardware.volumes[0].filesystem.value, "ReFS");
});

test("processor metrics accept native display fields and retain voltage measurement basis", () => {
  const source = { status: "ok", observed_at_unix: 123, timestamp_basis: "sample", source: "synthetic sensor" };
  const adapted = adaptStatus({ hardware: { cpu: { power_w: 65, temperature_c: 52, frequency_mhz: 4800, voltage_v: 1.15, voltage_basis: "VID", sources: { voltage_v: source } }, gpus: [{ power_watts: 80, temperature_celsius: 45, frequency_mhz: 2200, voltage_v: 1.02, voltage_basis: "GPU core voltage" }] } });
  assert.equal(adapted.hardware.cpu.power_w, 65); assert.equal(adapted.hardware.cpu.temperature_c, 52);
  assert.equal(adapted.hardware.cpu.voltage_v.value, 1.15); assert.equal(adapted.hardware.cpu.voltage_basis, "VID");
  assert.equal(adapted.hardware.gpus[0].power_w, 80); assert.equal(adapted.hardware.gpus[0].temperature_c, 45);
  assert.equal(adapted.hardware.gpus[0].frequency_mhz, 2200);
});

test("new telemetry groups retain units and per-field observation evidence", () => {
  const source = { status: "ok", source: "synthetic provider", observed_at_unix: 100, timestamp_basis: "provider_read", sample_time_known: false };
  const result = adaptStatus({ hardware: {
    memory: { committed_bytes: 123, commit_limit_bytes: 456, sources: { committed_bytes: source, commit_limit_bytes: source } },
    display: { model: "Synthetic monitor", width_px: 3840, height_px: 2160, refresh_hz: 144, bits_per_channel: 10, sources: { width_px: source, refresh_hz: source } },
    network: { latency_ms: 12.5, jitter_ms: 0.8, packet_loss_percent: 1, sources: { latency_ms: source, jitter_ms: source, packet_loss_percent: source } },
    health: { dpc_usage_percent: 0.3, sources: { dpc_usage_percent: source } },
  } });
  assert.equal(result.hardware.memory.committed_bytes.value, 123); assert.equal(result.hardware.memory.commit_limit_bytes.value, 456);
  assert.equal(result.hardware.display.refresh_hz.value, 144); assert.equal(result.hardware.display.refresh_hz.observed_at_unix, 100);
  assert.equal(result.hardware.network.latency_ms.value, 12.5); assert.equal(result.hardware.network.packet_loss_percent.value, 1);
  assert.equal(result.hardware.health.dpc_usage_percent.value, 0.3);
  assert.equal(result.hardware.health.sources.dpc_usage_percent.sample_time_known, false);
});

test("HTTP service failure retains status for friendly connection diagnosis without claiming a powered-off PC", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => new Response("upstream unavailable", { status: 502 });
  try { await assert.rejects(apiRequest("", "/status"), error => error.httpStatus === 502); }
  finally { globalThis.fetch = original; }
});

test("home and MCP never collect a verification code and MCP links to the authority page", async () => {
  for (const route of ["index.html", "mcp/index.html"]) {
    const html = await readFile(new URL(`../dist/${route}`, import.meta.url), "utf8");
    if (route === "mcp/index.html") assert.match(html, /<a class="pill" href="\/computer-access\/">授权与状态<\/a>/);
    assert.ok(!html.includes('id="ca-totp"'), route); assert.ok(!/<form\b|<input\b/.test(html), route);
    assert.ok(!/method:\s*["']POST/.test(html), route);
    if (route === "mcp/index.html") {
      for (const name of ["who", "pc"]) assert.match(html, new RegExp(`class="seg glass"[^>]*data-name="${name}"`));
      assert.ok(html.includes('id="sheet"'));
    }
  }

});

test("resource time summary merges shared reads without inventing one timestamp for independent sources", () => {
  const time = Date.UTC(2026, 8, 24, 0, 30) / 1000;
  assert.equal(resourceReadLabel({ cpu: { observed_at_unix: time }, memory: { observed_at_unix: time } }), "资源读取于 08:30:00 北京时间");
  assert.equal(resourceReadLabel({ cpu: { observed_at_unix: time }, memory: { observed_at_unix: time - 60 } }), "最近资源读取于 08:30:00 北京时间 · 各项时间见来源");
  assert.equal(resourceReadLabel({}), "资源读取时间待提供");
});

test("manual first read cancels unused early GET instead of consuming it", async () => {
  let cancelled = 0, fetched = 0;
  const results = [];
  const reader = createStatusReader(async (_, options) => { fetched++; assert.equal(options.refresh, true); return "fresh"; }, value => results.push(value), error => { throw error; }, { initialRead: { started: 100, promise: Promise.resolve("early"), cancel: () => cancelled++ }, now: () => 200 });
  await reader.read({ refresh: true }); assert.equal(cancelled, 1); assert.equal(fetched, 1); assert.deepEqual(results, ["fresh"]);
});

test("finished requests do not revive as unknown after reloading the same tab", () => {
  const values = new Map(), storage = { setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) }, key = "site-b2-access-request-v1";
  for (const state of ["succeeded", "failed", "expired", "cancelled"]) {
    values.set(GRANT_STAGE_KEY, JSON.stringify({request_id: "same-request", factor_submitted: true}));
    saveGrantRequest(storage, key, { request_id: "same-request", state: "unknown" });
    assert.equal(values.get(key), "same-request");
    saveGrantRequest(storage, key, { request_id: "same-request", state });
    assert.equal(values.has(key), false); assert.equal(values.has(GRANT_STAGE_KEY), false);
  }
  for (const part of ["unknown", "pending", "verifying", "succeeded"]) {
    saveGrantRequest(storage, key, { request_id: "same-request", state: "failed", personal_data: {state: part} });
    assert.equal(values.get(key), "same-request");
  }
});

test("original-request recovery is bounded, serial and stops at a definite outcome", async () => {
  let calls = 0, pending = true, timers = [], active = 0, peak = 0;
  const recovery = createGrantRecovery(async () => { active++; peak = Math.max(peak, active); calls++; active--; }, {
    canQuery: () => pending, setTimer: fn => { timers.push(fn); return fn; }, clearTimer: fn => { timers = timers.filter(x => x !== fn); }
  });
  await recovery.start();
  while (timers.length) await timers.shift()();
  assert.equal(calls, 3); assert.equal(peak, 1);
  pending = false; await recovery.start(); assert.equal(calls, 3);
  pending = true; await recovery.start(); assert.equal(calls, 4);
  recovery.stop(); assert.equal(timers.length, 0);
  const settled = createGrantRecovery(async () => { calls++; pending = false; }, {
    canQuery: () => pending, setTimer: fn => { timers.push(fn); return fn; }, clearTimer() {}
  });
  pending = true; await settled.start(); assert.equal(calls, 5); assert.equal(timers.length, 0);
});

test("returning to the page during an in-flight query resumes within one bounded budget", async () => {
  let calls = 0, release, timers = [], visible = true;
  const waiting = new Promise(resolve => { release = resolve; });
  const recovery = createGrantRecovery(async () => { calls++; if (calls === 1) await waiting; }, {
    canQuery: () => visible, setTimer: fn => { timers.push(fn); return fn; }, clearTimer: fn => { timers = timers.filter(x => x !== fn); }
  });
  const first = recovery.start();
  visible = false; recovery.stop();
  visible = true; recovery.start();
  assert.equal(calls, 1);
  release(); await first;
  while (timers.length) await timers.shift()();
  assert.equal(calls, 3);
});

test("only definite grant outcomes leave lookup mode; missing or partial responses stay query-only", () => {
  for (const value of [{ state: "unknown" }, { state: "verifying" }, { state: "pending" }, { state: "partial" }, {}, { state: "failed", personal_data: { state: "succeeded" } }, { state: "failed", unrestricted: { state: "unknown" } }]) assert.equal(grantResultNeedsQuery(value), true);
  for (const state of ["succeeded", "failed", "cancelled", "expired"]) assert.equal(grantResultNeedsQuery({ state }), false);
});

test("local stage distinguishes failed preparation from a verification that may have committed", async () => {
  for (const failAt of ["create", "verify"]) {
    const attempt = createGrantAttempt({ requestId: "stage-request", body: {}, onCreated() {}, api: async path => {
      if (path === "/requests" && failAt !== "create") return { request_id: "stage-request", state: "pending", csrf_token: "synthetic" };
      throw new Error("synthetic response loss");
    } });
    await assert.rejects(attempt.run("000000"));
    assert.equal(attempt.factorSubmitted, failAt === "verify");
  }
});

test("same-ID stages are non-secret, old or unreadable stages remain unknown, and stale false is invalidated before verify", () => {
  const values = new Map([[GRANT_STAGE_KEY, JSON.stringify({ request_id: "current", factor_submitted: false })]]);
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  assert.equal(readGrantStage(storage, "current"), false); assert.equal(readGrantStage(storage, "old"), undefined);
  assert.equal(markGrantVerificationSubmitted(storage, "current"), true); assert.equal(readGrantStage(storage, "current"), true);
  assert.deepEqual(Object.keys(JSON.parse(values.get(GRANT_STAGE_KEY))).sort(), ["factor_submitted", "request_id"]);
  values.set(GRANT_STAGE_KEY, JSON.stringify({ request_id: "current", factor_submitted: false }));
  storage.setItem = () => { throw new Error("quota"); };
  assert.equal(markGrantVerificationSubmitted(storage, "current"), true); assert.equal(readGrantStage(storage, "current"), undefined);
  values.set(GRANT_STAGE_KEY, JSON.stringify({ request_id: "current", factor_submitted: false }));
  storage.removeItem = () => { throw new Error("storage unavailable"); };
  assert.equal(markGrantVerificationSubmitted(storage, "current"), false);
  assert.equal(readGrantStage({ getItem() { throw new Error("unavailable"); } }, "current"), undefined);
});

test("if stale false cannot be replaced or removed no verify request is sent", async () => {
  const calls = [];
  const attempt = createGrantAttempt({ requestId: "guarded-request", body: {}, onCreated() {}, onVerificationStarted() { throw new Error("stage write and removal failed"); }, api: async path => { calls.push(path); return { request_id: "guarded-request", state: "pending", csrf_token: "synthetic" }; } });
  await assert.rejects(attempt.run("000000")); assert.equal(attempt.factorSubmitted, false); assert.deepEqual(calls, ["/requests"]);
});

test("request-not-found permits fresh input only when this exact request is known not to have sent a factor", () => {
  const missing = { data: { error: "public_request_not_found" } };
  assert.equal(canRestartUnsubmittedGrant({ factor_submitted: false }, null, missing), true);
  for (const flag of [true, undefined]) assert.equal(canRestartUnsubmittedGrant({ factor_submitted: flag }, null, missing), false);
  assert.equal(canRestartUnsubmittedGrant({ factor_submitted: false }, { state: "pending" }), false);
  assert.equal(canRestartUnsubmittedGrant({ factor_submitted: false }, { state: "verifying" }), false);
  assert.equal(canRestartUnsubmittedGrant({ factor_submitted: false }, { state: "pending", factor_submitted: true }), false);
  assert.equal(canRestartUnsubmittedGrant({ factor_submitted: false }, null, { httpStatus: 404 }), false);
});

test('v2 adapter reuses create/verify, queries uncertainty, cancels only the request and reads lock receipts', async () => {
  const source = await readFile(new URL('../site-v2/first-layer/connect-auth/demo/auth.js', import.meta.url), 'utf8');
  for (const outcome of ['succeeded', 'failed', 'unknown', 'busy']) {
    const calls = [], original = { state_version: 'v1', personal_data: { state: 'unlocked' } };
    const env = { local: false, base: '', state: structuredClone(original), fields: { pd: 'personal_data' }, kinds: { pd: 'personal-data', ur: 'unrestricted', win: 'windows' }, meta: { viewer: { kind: 'owner' } },
      busy: false, pending: null, actionSequence: 0, disconnected: false, openKey: null, fresh: () => true, requestId: () => 'same-request', lockIds: {}, clock: () => 100, createGrantRecovery: () => ({ start() {} }), render() {}, message() {}, begin() {}, waiting() {}, failed() {}, unsure: 'unsure', grantResultNeedsQuery, notice: { prepend() {} },
      refreshAccess() {}, cancelling: false, recheckLater() {}, localStorage: { getItem: () => 'synthetic-device' }, createGrantAttempt, canRestartUnsubmittedGrant, reductionFailureResult, errorMessages,
      grantPolicyErrors: { public_grant_page_outdated: errorMessages.public_grant_page_outdated, public_grant_policy_unavailable: errorMessages.public_grant_policy_unavailable }, ownerDeadlineGrant: () => true };
    env.remember = value => { env.pending = grantResultNeedsQuery(value) ? { ...value, key: value.key || env.pending?.key || 'pd' } : null; };
    env.receipt = value => { if (value) { env.result = value; env.remember(value); } };
    env.apiRequest = async (base, path, options) => {
      calls.push({ path, options });
      if (path === '/requests') return { request_id: 'same-request', state: 'pending', csrf_token: 'synthetic-csrf' };
      if (path.endsWith('/verify') && outcome === 'unknown') throw Error('network');
      if (outcome === 'busy') {
        if (calls.length === 2) throw { data: { error: 'public_request_rate_limited' } };
        if (path === '/requests/same-request') return { request_id: 'same-request', state: 'pending', csrf_token: 'fresh-csrf' };
        assert.equal(env.pending.factor_submitted, true);
        return { request_id: 'same-request', state: 'succeeded' };
      }
      return { request_id: 'same-request', state: outcome === 'unknown' ? 'succeeded' : outcome };
    };
    vm.runInNewContext(source.match(/  const grantKeys = [^\n]+/)[0] + '\n' + source.slice(source.indexOf('  const cancelWaiting'), source.indexOf('  cancelButton.onclick')) + '\nthis.submit=submit;this.query=query;this.lock=lock;', env);
    await env.submit('pd', '8', '012345');
    assert.equal(calls[0].options.body.state_version, 'v1'); assert.equal(calls[0].options.body.combined, false); assert.equal(calls[0].options.body.grant_policy, undefined);
    assert.equal(calls[1].options.csrf, 'synthetic-csrf'); assert.equal(calls[1].options.body.totp, '012345');
    if (outcome === 'unknown') { assert.equal(env.pending.factor_submitted, true); await env.submit('pd', '8', '123456'); assert.equal(calls.length, 2); await env.query(); assert.equal(calls[2].path, '/requests/same-request'); }
    else if (outcome === 'busy') {
      assert.equal(env.pending.request_id, 'same-request');
      assert.equal(env.pending.factor_submitted, false);
      env.pending = JSON.parse(JSON.stringify(env.pending));
      await env.query();
      assert.equal(env.pending.request_id, 'same-request');
      assert.equal(env.pending.factor_submitted, false);
      await env.submit('pd', '72', '123456');
      assert.deepEqual(calls.slice(2).map(call => call.path), ['/requests/same-request', '/requests/same-request', '/requests/same-request/verify']);
      assert.equal(calls.at(-1).options.csrf, 'fresh-csrf');
      assert.equal(calls.at(-1).options.body.totp, '123456');
      assert.equal(env.result.state, 'succeeded');
      assert.equal(env.pending, null);
    } else assert.equal(env.result.state, outcome);
    env.pending = null; env.fresh = () => false; const before = calls.length; await env.submit('pd', '8', '123456'); assert.equal(calls.length, before);
    env.fresh = () => true;
    for (const key of ['pd', 'ur', 'win']) { env.pending = null; await env.lock(key, key === 'pd' ? '123456' : undefined); assert.equal(calls.at(-1).options.device, 'synthetic-device'); assert.equal(calls.at(-1).path, '/locks/' + env.kinds[key]); }
    env.pending = { request_id: 'same-request' }; env.apiRequest = async (base, path, options) => { calls.push({ path, options }); return { request_id: 'same-request', state: options ? 'cancelled' : 'pending', csrf_token: 'new-csrf' }; };
    await env.query(true); assert.equal(calls.at(-1).path, '/requests/same-request/cancel'); assert.equal(calls.at(-1).options.csrf, 'new-csrf'); assert.deepEqual(env.state, original);
    env.local = true; let opened = 0; env.entry = () => { opened++; }; const count = calls.length;
    await env.submit('pd', '8', '123456'); await env.query(); await env.lock('win'); assert.equal(opened, 3); assert.equal(calls.length, count);
  }
});
