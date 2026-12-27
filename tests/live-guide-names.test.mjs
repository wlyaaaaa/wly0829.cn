import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = file => readFileSync(new URL('../site-v2/live/' + file + '.js', import.meta.url), 'utf8');
function boot(titles, pathname = '/') {
  const row = { insertAdjacentHTML(_, html) { this.link = html; } };
  const document = { documentElement: { childNodes: [] }, addEventListener() {}, getElementById: () => null,
    querySelector: sel => sel.includes('#hero') ? { after() {} } : null, createElement: () => row };
  const window = { ProjectGuideTitles: titles };
  const sandbox = { window, document, location: { pathname }, Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 },
    matchMedia: () => ({}), MutationObserver: class { observe() {} },
    fetch: async () => ({ ok: true, json: async () => ({ guide: 'pcconfig' }) }) };
  for (const file of ['_lib/live-wait', '_lib/live-ui']) vm.runInNewContext(read(file), sandbox);
  return { window, row };
}

const placeholders = ['技能名称仅本人可见', '这个技能名仅本人可见', '仅本人可见', '可信设备可见', '正在换说法',
  '私密技能', '私密项目', '已隐去', ' 已隐藏 '];
const masks = [{ content_locked: true }, { private: true }, { public: 'owner' }, { public: 'rewrite' },
  { visibility: 'owner' }, { visibility: 'pending' }, { visibility: 'rewritten' }, { secret: true }];
const forbidden = { get a() { assert.fail('受限技能不应查讲解表'); } };

test('技能原名和提示保留，仅异名补讲解名，访客改写或遮盖后不带讲解信息', () => {
  const { window } = boot();
  window.LiveTape = { HOSTS: [{ id: 'a', name: 'A' }], list: v => v || [], int: String,
    known: Number.isFinite, path: v => v, link: () => '', when: String, clock: String };
  vm.runInNewContext(read('agents/moved'), { window });
  function skill(title, fields = {}, viewer = 'public', guides = { a: ['/guide.html', '这是一句提示', title] }) {
    window.AgentSkillGuides = guides;
    const all = { count: 1, skills: [{ label: 'Name', skill_id: 'a', count: 1, ...fields }] };
    return window.AgentsMoved.html({ skill_stats: { providers: [{ host: 'a', windows: { all } }] } }, viewer);
  }
  for (const title of [' nAmE ', undefined]) assert.match(skill(title), /data-guide-tip="这是一句提示">Name<\/a>/);
  for (const guides of [null, {}, { a: {} }, { a: null }])
    assert.match(skill(null, {}, 'public', guides), /<summary class="ag-hrow__name">Name<\/summary>/);
  assert.doesNotMatch(skill(' AI 发射台 ', { label: 'AI发射台' }), /讲解：/);
  assert.match(skill(' <目标> '), /Name<span[^>]*>讲解：&lt;目标&gt; ›/);
  for (const mask of masks) {
    const fields = { label: { text: '中性名', ...mask } };
    assert.doesNotMatch(skill('原名', fields, 'public', forbidden), /ag-skill-guide/);
  }
  for (const fields of [{ visitor_labels: { label: 'rewritten' } }, { visitor_labels: { $: 'hidden' } },
    ...masks, ...placeholders.map(label => ({ label }))]) {
    assert.doesNotMatch(skill('原名', fields, 'public', forbidden), /原名|guide\.html|这是一句提示/);
    assert.match(skill('原名', fields, 'owner'), /讲解：原名/);
  }
});

const page = read('project/page');
const section = (from, to) => page.slice(page.indexOf(from), page.indexOf(to, page.indexOf(from)));
function detail(window, d, projectViewer = 'public', coverLinks = { guide: 'p' }) {
  return vm.runInNewContext(section('const titleText =', 'const marker =') +
    section('function namedProject(', 'function renderHeroActs(') + 'heroActs(namedProject(d))',
    { U: window.LiveUI, id: 'p', coverLinks, projectViewer, d });
}

test('项目介绍和系统归属链接比较实际显示名，缺讲解名仍可跳转', async () => {
  for (const titles of [undefined, {}, { guide: ' 电脑大本营 ' }, { guide: '目的地&说明' }]) {
    const { window, row } = boot(titles, '/live/storage/');
    await new Promise(resolve => setImmediate(resolve));
    const suffix = titles?.guide?.includes('&') ? ' · 目的地&amp;说明' : '';
    const hero = detail(window, { name: '电脑大本营' });
    for (const [html, label] of [[hero, '项目介绍'], [row.link, '讲解']]) {
      assert.ok(html.includes(`href="/guide/project.html">${label}${suffix} <span`), html);
    }
  }
});

test('项目详情沿用访客中性名，不能由讲解名带回原文', () => {
  const { window } = boot({ guide: 'Original' });
  assert.equal(window.LiveUI.guideNameMasked(null, 'name'), true);
  assert.equal(window.LiveUI.guideNameMasked('text', 'name'), true);
  assert.equal(window.LiveUI.guideAlias(' AI发射台', 'ai 发射台 '), '');
  assert.doesNotMatch(detail(window, { name: ' original ' }), /Original/);
  assert.match(detail(window, { label: '中性名', visitor_labels: { title: 'hidden' } }), /项目介绍 · Original/);
  assert.match(detail(window, { name: '本机名', visitor_labels: { name: 'hidden' } }, 'owner'), /项目介绍 · Original/);
  window.ProjectGuideTitles = { get guide() { assert.fail('受限项目不应查讲解名'); } };
  const links = { get guide() { assert.fail('受限项目不应反查封面'); } };
  for (const d of [...masks, ...placeholders.map(name => ({ name })), ...masks.map(m => ({ name: { text: '中性名', ...m } })),
    { name: '项目名称仅本人可见' }, { name: { hidden: true } }, { name: { rewrite: 'pending', text: '中性名' } },
    { visitor_labels: { name: 'rewritten' } }, { id: 'project-' + 'a'.repeat(32) },
    { label: '中性名', visitor_labels: { label: 'hidden' } }, { title: '中性名', visitor_labels: { title: 'rewritten' } }]) {
    assert.equal(detail(window, d, 'public', links), '');
  }
});
