"""两项访客检查复用页面已经给出的本站链接。只取一例，落地后另核对应的正文。"""
from itertools import chain, islice
from urllib.parse import parse_qs, urlsplit

# 上一级、识别样本的参数、拿到正文后才有的节点
DETAILS = {
    '/live/item/': ('/live/items/', 'id', '.dossier-card[data-state]'),
    '/live/chat/': ('/live/chats/', 'id', '#rec[data-chat-full]'),
    '/live/automation/run/': ('/live/automation/', 'type run', '.ar-head .ar-title'),
    '/live/automation/work/': ('/live/automation/', 'work', '.aw-work-hero h1'),
    '/live/automation/category/': ('/live/automation/', 'type', '.ak-hero__state'),
    '/live/automation/how/': ('/live/automation/', 'type', '.ah-head h1'),
    '/live/issue/': ('/live/ledger/', 'id', '#looks:not([hidden])'),
    '/live/task/': ('/live/tasks/', 'id', '#task-body:not([hidden])'),
    '/live/backup/': ('/live/backups/', 'id', '#copies table, #verification table'),
    '/live/project/': ('/live/projects/', 'id', '#pj-hero:not([hidden])'),
    '/live/records/': ('/live/project/', 'project', '#record-body .book-row[data-key]'),
}
LISTS = {parent for parent, _, _ in DETAILS.values()}
SCOPE = ('project', 'type', 'work', 'section', 'record', 'point', 'artifact', 'run', 'cursor')
WORK, PROJECT, RECORDS = '/live/automation/work/', '/live/project/', '/live/records/'
LOCKED = '未验详情，访客版隐藏了正文'
EMPTY = '未验详情，已确认这组记录为零条'
RUN = '未验详情，对话实际落到 /live/automation/run/'
SUMMARY = '未验详情，页面只展示汇总，未展开逐项记录'
OTHER_SAMPLE = {LOCKED, EMPTY, RUN, SUMMARY}


def samples(page):
    parent = urlsplit(page.url).path
    found = {}
    for link in page.evaluate("""() => Array.from(document.links)
            .filter(u => u.origin === location.origin && u.search)
            .sort((a,b) => Number(b.matches('.pj-record-link,.chat-detail-link') && !b.textContent.includes('看对话详情'))
                         - Number(a.matches('.pj-record-link,.chat-detail-link') && !a.textContent.includes('看对话详情')))
            .map(u => u.pathname + u.search + u.hash)"""):
        u = urlsplit(link)
        query = parse_qs(u.query, keep_blank_values=True)
        path = WORK if u.path == '/live/automation/' and 'work' in query else u.path
        if path not in DETAILS or DETAILS[path][0] != parent or 'fixture' in query:
            continue
        if path == RECORDS and 'project' not in query:
            query['project'] = query.get('id', [''])
        keys = DETAILS[path][1].split()
        if all(query.get(key, [''])[0].strip() for key in keys):
            identity = tuple(query.get(key, [''])[0] for key in (*keys, *SCOPE))
            found.setdefault(path, {}).setdefault(identity, link)
    return {path: list(links.values()) for path, links in found.items()}


def listing(page, target):
    parent, actual = urlsplit(target), urlsplit(page.url)
    if (actual.path != parent.path or parse_qs(actual.query).get('view') != parse_qs(parent.query).get('view')
            or parent.path in DETAILS and detail_gap(page, parent.path, target)):
        raise RuntimeError('取样列表落点或正文不符：' + urlsplit(page.url).path)
    return samples(page)


def candidates(route, visit, cache):
    # 只存成功取到的链接。不同项目和自动任务视图各有自己的列表。
    parent = DETAILS[route][0]
    if route == RECORDS:
        parents = candidates(PROJECT, visit, cache)
    elif route == WORK:
        parents = (parent + '?view=' + mode for mode in ('done', 'problems', 'running'))
    else:
        parents = [parent]

    def from_list(target):
        key = target.split('#')[0]
        links = cache.get(key, {}).get(route)
        if not links:
            found = visit(target)
            if found:
                cache.setdefault(key, {}).update(found)
            links = found.get(route, [])
        return links

    return islice(chain.from_iterable(from_list(target) for target in parents), 3)


def detail_gap(page, route, requested):
    actual = urlsplit(page.url)
    if actual.path != route:
        if route == '/live/chat/' and actual.path == '/live/automation/run/':
            return RUN
        return '未验详情，实际落到 ' + actual.path
    before, after = parse_qs(urlsplit(requested).query), parse_qs(actual.query)
    keys, selector = DETAILS[route][1].split(), DETAILS[route][2]
    if route == RECORDS:
        keys = ['project' if 'project' in before else 'id']
    if route == WORK and 'work' not in before:
        if 'type' in before:
            keys, selector = ['type'], '.aw-type-hero h1'
        else:
            keys, selector = ['project'], '#automation-legacy #groups .lb-card__count, #automation-legacy #groups a[href]'
    if any(not before.get(k) for k in keys) or any(before.get(k) != after.get(k)
            for k in (*keys, *SCOPE)):
        return '未验详情，缺少参数或落地参数不同'
    if page.locator('#chat-veil .live-veil, #record-note .live-veil').filter(visible=True).count():
        return LOCKED
    if route == RECORDS and page.locator('#record-body[hidden]').count() and page.locator(
            '#record-note:visible').filter(has_text='现在 0 ').count():
        return EMPTY
    if not page.locator(selector).filter(visible=True).count():
        if route == RECORDS and page.locator('#summary:visible .rec-part').count() and page.locator('#record-section[hidden]').count():
            return SUMMARY
        return '未验详情，未见对应正文'
