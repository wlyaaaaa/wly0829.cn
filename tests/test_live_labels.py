"""Local rendering only: run the actual page renderers against synthetic label packets."""
from pathlib import Path
from playwright.sync_api import sync_playwright

LIVE = Path(__file__).resolve().parents[1] / 'site-v2/live'


def source(page):
    return (LIVE / (page if page.endswith('.js') else page + '/page.js')).read_text('utf8')


def part(page, start, end='\n'):
    js = source(page)
    i = js.index(start)
    return js[i:js.index(end, i + len(start))] + '\n'


def expression(page, start):
    js = source(page)
    i = js.index(start)
    level = 0
    for j in range(js.index('(', i), len(js)):
        level += (js[j] == '(') - (js[j] == ')')
        if not level:
            return js[i:j + 1]
    raise AssertionError(start)


def renderers():
    # Only unrelated formatting, clocks and navigation are stubbed; labels and visibility are real.
    yield 'home', 'text $', part('l1.js', 'function shortRow(', 'function paintBatchCards') + part('l1.js', 'const changeName ='), \
        "shortRow({...r,name:changeName(r)},[], '/live/project/?id=p').html"
    yield 'projects', 'text $', part('projects', 'function shortText(', 'function renderFrozen') + part('projects', 'const changeRow =', '// 全部变化'), 'changeRow(r).html'
    yield 'project', 'text $', part('project', 'function changeRow(', 'async function loadChanges'), 'changeRow(r,0).html'
    for arg in ['ch', 'changed']:
        yield 'project/' + arg, 'text $', '', expression('project', 'U.changeHtml(' + arg + ',')
    for page in ['companion', 'copilot']:
        yield 'project/' + page, 'text $', '', expression('project/' + page + '.js', 'U.changeHtml(')
    yield 'project/manual', 'title $', part('project/manual.js', "const tag = U.visitorLabel(it,"), 'tag'
    yield 'project/manual-groups', 'details $', '', expression('project/manual.js', "U.visitorLabel(g,")
    yield 'project/career', 'title recent_title $', part('project/career.js', 'const tag = U.visitorHiddenMark(it,'), 'tag'
    yield 'project/health', 'value text $', part('project/health.js', 'const tag = (m, name)'), "tag(r,'数据种类和条数')"
    yield 'project/precise', 'value text $', part('project/precise-projects.js', 'const metricText =', 'const rows ='), "metricText({sample:r},'sample',viewer)"
    yield 'project/docs', 'title $', '', expression('project/formal-docs.js', "U.visitorLabel(row, ['$'")
    yield 'project/heading', 'label $', '', expression('project', "U.labeledHtml(section, ['$'")
    yield 'project/about', 'about', '', expression('project', 'U.labeledHtml(d, d.about')
    yield 'automation/work', 'text label $', part('automation/work.js', 'const facts = rows', 'function roundOutcome'), 'facts([r])'
    yield 'automation/run', 'text $', part('automation/run/run.js', 'const stopTag ='), 'stopText + stopTag'
    yield 'automation', 'summary', part('automation/presentation.js', 'function resultTag(', '// 备用型号'), "r.summary + resultTag(r,'summary',viewer,r.summary)"
    yield 'automation/category', 'activity title conversation $', part('automation/runs.js', 'function roundTag(', '// 文档后面'), 'r.activity + roundTag(r,viewer,true)'
    yield 'ledger', 'plain_title $', part('ledger/board.js', 'const vtag =', 'const titleMark =') + part('ledger/board.js', 'const titleMark ='), 'titleOf(r)+titleMark(r)'
    for page, obj in [('items', 'it'), ('item', 'd')]:
        yield page, 'text title $', '', 'r.text + ' + expression(page, 'U.itemTitleMark(' + obj + ',')
    yield 'items/history', 'text $', '', expression('items', "U.labeledHtml(h, ['$'")
    yield 'item/question', 'text $', '', expression('item', 'U.labeledHtml(q,')
    yield 'item/history', 'text', '', expression('item', "U.labeledHtml(e, 'text'")
    yield 'chats/thinking', 'thinking', '', expression('chats', "U.visitorLabel(c, 'thinking'")
    yield 'chat/project', 'project_name', '', expression('_lib/live-chat-view.js', "U.visitorLabel(d, 'project_name'")
    yield 'automation/work-title', 'title $', '', expression('automation/work.js', "U.visitorLabel(row, ['$'")
    yield 'tasks/changes', 'name display_name $', '', expression('tasks', "U.visitorLabel(c, ['$'")
    yield 'issue', 'title $', '', 'r.title + ' + expression('issue', "U.visitorLabel(d, ['$'")
    for page, obj in [('chat', 'chat'), ('chats', 'c')]:
        yield page, 'title $', '', 'r.title + ' + expression(page, 'U.visitorHiddenMark(' + obj + ',')
    yield 'usage', 'title app $', part('usage', 'const titleTag =') + part('usage', 'const appTag ='), 'r.title+titleTag(r)+r.app+appTag(r)'
    yield 'computer/restart', 'title $', part('_lib/live-restart.js', 'function jobLine', 'let panel'), "jobLine({...r,kind:'chat'},viewer,route)"
    yield 'apps', 'name $', '', expression('apps/tasks.js', "U.visitorLabel(row, ['$'")
    yield 'power', 'label $', part('power', "const keys = ['$'", 'return { duration'), "name.includes('live-mark') ? name : name + " + expression('power', 'U.visitorLabel(state,')
    yield 'nested-field', 'text value $', '', "U.fieldHtml(r,{kind:viewer,name:'这项读数的正文'})"
    yield 'phone', 'name $', part('phone', 'const listName =', 'const paragraph ='), 'listName(r)'
    yield 'phone/apps', 'name $', part('phone/apps', 'function appRow(', '// 使用时长'), 'appRow(r)'
    yield 'backups', 'path $', part('backups', 'const entry = p =>'), 'entry(r)'
    yield 'backup', 'name $', part('backup', 'const fileTag ='), 'r.name+fileTag(r)'
    yield 'records', 'title text detail $', part('records', 'function knowledgeCells(', 'return parts;') + 'return parts;}', "knowledgeCells(r).join('')"
    yield 'notifications', 'title text body $', part('notifications', 'function shown(', '// 邮件决定'), 'titleOf(r)'
    yield 'agents', 'text $', part('agents', 'const WORK_KINDS =', 'function measureCardSeparators'), "feed({feed:[{...r,kind:'work_start'}]})[0].mark"
    yield 'agents/opening', 'text $', part('agents/opening', 'function file(', '// 项目那几份'), 'file(r).textMark'
    yield 'task', 'name $', part('task', 'const marked = (html,'), "marked(r.name,r,['$', 'display_name','name'],'计划任务名称')"
    yield 'tasks', 'name $', '', expression('tasks', "U.labeledHtml(t, ['$'")


CHECK = r"""([page, keys, declarations, result]) => {
  const U = window.LiveUI, esc = U.esc, identity = v => v, empty = () => '', no = () => false;
  const dateHtml = identity, dateWords = identity, display = identity, keepRosterUnits = identity, secretName = no;
  const wrapPhrases = parts => parts.join(' '), lamp = empty, route = identity, projectName = () => '示例项目', projectTag = empty;
  const historyStamp = empty, restricted = no, keepWords = identity, P = {keepWords}, list = x => x || [];
  const note = empty, marked = no, hiddenName = no, isPrivate = no, publicCategory = empty;
  const column = no, blank = empty, data = {}, path = identity, taskTitle = identity, detail = '', uncite = identity;
  const markdown = identity, quietRows = no, MARKDOWN = /NEVER/, plain = identity, characters = empty, num = identity, blocks = empty;
  const samples = keys.split(' '), checks = [];
  for (const viewer of ['owner', 'public']) {
    const changeViewer = viewer, projectViewer = viewer, recordViewer = viewer, audience = viewer;
    const fh = (x, name, place) => U.fieldHtml(x, {name, place, kind:viewer});
    const mixed = {usage:{title:'rewritten', app:'hidden'},records:{title:'hidden',text:'rewritten',detail:'hidden'},
      'automation/work':{label:'hidden',text:'rewritten'},
      'automation/category':{conversation:'hidden','$':'rewritten',activity:'hidden',title:'rewritten'}};
    const inputs = samples.flatMap(k => [null, 'rewritten', 'hidden'].map(v => [k,v]));
    if (mixed[page]) inputs.push(['multi','mixed']);
    if (['home','projects','project'].includes(page)) inputs.push(['text','nested']);
    for (const [key,mode] of inputs) {
      const r = {id:'1', project:'p', title:'标题', name:'名字', label:'判断', text:'一段文字。第二句。', path:'目录',
        app:'程序名', activity:'运行中', summary:'处理完了', plain_title:'事项', detail:'详细记录', body:'提醒正文'};
      if (page === 'notifications' && ['body','text'].includes(key)) {
        delete r.title;
        if (key === 'body') delete r.text;
      }
      if (key === 'title' && ['items','item'].includes(page)) delete r.text;
      if (mode) r.visitor_labels = {[key]:mode};
      if (mode === 'mixed') r.visitor_labels = mixed[page];
      if (mode === 'nested') {
        r.visitor_labels = {text:'rewritten'};
        r.text = {text:r.text, visibility:'rewritten', visitor_labels:{text:'rewritten'}};
      }
      if (page === 'usage') {
        r.visitor_rewrite_why = {title:'窗口标题对外只显示站点名'};
        r.visitor_hidden_why = {app:'只在本人设备显示程序名'};
      }
      const c = r, chat = r, ch = r, changed = r, it = r, row = r, d = r, t = r, title = r.name;
      const field = fh, stopText = r.text, section = r, g = r, label = r.label, state = r, gameViewer = viewer;
      const view = viewer, viewing = viewer, hiddenTitle = false, safe = esc, fmt = String, h = r, e = r, q = r;
      const body = r.text, runOut = esc, say = page === 'item/question' ? obj => obj.text : r.about = '示例项目说明';
      if (key === 'value') r.value = 123;
      if (page === 'automation/run') r.stop = {...r};
      let html;
      try { html = eval(declarations + '\n' + result); }
      catch (e) { throw Error(page + ' ' + key + ': ' + e.stack); }
      const host = document.createElement(page === 'phone/apps' ? 'tbody' : 'section');
      document.querySelector('main').replaceChildren(host);
      host.innerHTML = html;
      const tags = [...host.querySelectorAll('.live-mark')];
      const expected = Object.entries(r.visitor_labels || {}).filter(([,v]) => v);
      if (tags.length !== expected.length) throw Error([page,viewer,key,mode,html].join(' '));
      for (const [i,tag] of tags.entries()) {
        const [fieldKey, type] = expected[i];
        const {trustContext:subject,trustExplanation:why} = tag.dataset;
        const visible = tag.checkVisibility({opacityProperty:true,visibilityProperty:true}) && tag.offsetWidth && tag.offsetHeight;
        const word = type === 'rewritten' ? /改写|换了说法/ : /看不到|仅本人可见/;
        if (!visible || !word.test(tag.textContent) || !subject || /^(内容|这项内容|这一项|说明)$/.test(subject) ||
            !why?.includes(subject) || tag.closest('a') ||
            (page === 'usage' && fieldKey === 'title' && type === 'rewritten' && !why.includes('只显示站点名')) ||
            (page === 'usage' && fieldKey === 'app' && type === 'hidden' && viewer === 'owner' && !why.includes('只在本人设备')) ||
            (['home','projects','project'].includes(page) && !why.includes('项目变化')))
          throw Error([page,viewer,key,mode,html].join(' '));
        tag.click();
        const dialog = document.querySelector('.tm-layer.is-open .tm-body');
        if (dialog?.textContent !== why) throw Error('dialog: ' + [page,fieldKey,why].join(' '));
        window.TrustModal.hide();
      }
      checks.push(mode);
    }
  }
  return checks.length;
}"""


def test_live_labels():
    cases = list(renderers())
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', headless=True)
        context = browser.new_context(offline=True, viewport={'width':1920, 'height':1080})
        tab = context.new_page()
        try:
            tab.set_content('<!doctype html><body><main></main></body>')
            modal = 'http://localhost/trust-modal.js'
            tab.route(modal, lambda route: route.fulfill(path=LIVE.parent / 'first-layer/trust-modal/trust-modal.js'))
            tab.add_script_tag(url=modal)
            tab.add_style_tag(path=LIVE / '_lib/live.css')
            for script in ['live-wait.js', 'live-ui.js']:
                tab.add_script_tag(path=LIVE / '_lib' / script)
            total = 0
            for case in cases:
                count = tab.evaluate(CHECK, case)
                total += count
                print(case[0], case[1], count, 'OK')
            print(f'{len(cases)} renderers, {total} DOM checks passed')
        finally:
            tab.close()
            assert not context.pages
            browser.close()


if __name__ == '__main__':
    test_live_labels()
