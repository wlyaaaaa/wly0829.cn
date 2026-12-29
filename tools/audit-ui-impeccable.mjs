// On-demand source checks. Never load a URL, execute page scripts or write to the site.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const read = file => readFileSync(file, 'utf8');
const local = file => statSync(file, { throwIfNoEntry: false })?.isFile();
const slash = file => file.replaceAll('\\', '/');
const markup = /\.(?:html?|css)$/i;

function select(root, pages) {
  if (pages === undefined || pages === 'all') {
    return readdirSync(root, { recursive: true }).filter(f => /\.html?$/i.test(f)).sort().map(f => path.join(root, f));
  }
  if (!pages.includes(',') && local(pages) && !markup.test(pages)) pages = read(pages);
  return [...new Set(pages.split(/[,\r\n]+/).map(s => s.trim()).filter(Boolean).map(item => {
    if (markup.test(item) && local(item)) return path.resolve(item);
    const target = path.join(root, decodeURIComponent(item.split(/[?#]/)[0]));
    return markup.test(target) ? target : path.join(target, 'index.html');
  }))];
}

// The assembled site uses fingerprinted OSS URLs. Source pages reference the same files by route.
function stylesheets(root) {
  const manifest = path.join(root, 'release-manifest.json');
  const objects = existsSync(manifest) && JSON.parse(read(manifest)).oss?.objects;
  const urls = new Map(Object.entries(objects || {}).filter(([f]) => f.endsWith('.css')).map(([f, o]) => [o.key, f]));
  const sources = path.basename(root) === 'site-v2' && {
    '/header/topbar.css': 'first-layer/header/demo/topbar.css',
    '/connect-auth/glass.css': 'first-layer/connect-auth/demo/glass.css',
    '/trust-modal/trust-modal.css': 'first-layer/trust-modal/trust-modal.css',
    '/motion/motion.css': 'trial/first-projects/网站示意/公用/motion/motion.css',
  };
  return (owner, href) => {
    const ref = decodeURIComponent(href.split(/[?#]/)[0]);
    if (/^(?:https?:)?\/\//i.test(ref)) {
      const rel = urls.get(ref.replace(/^(?:https?:)?\/\/[^/]+\//i, ''));
      return rel && path.join(root, rel);
    }
    return ref.startsWith('/') ? path.join(root, sources[ref] || ref) : path.resolve(path.dirname(owner), ref);
  };
}

function attributes(tag) {
  return Object.fromEntries([...tag.matchAll(/\s+([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)]
    .map(([, k, a, b, c]) => [k.toLowerCase(), a ?? b ?? c ?? '']));
}

function htmlChecks(html, add, rule, sheet) {
  const clean = html.replace(/<!--[\s\S]*?-->|<(script|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_, css) => { sheet(css); return ''; });
  const text = s => s.replace(/<[^>]+>|&nbsp;/gi, '').trim();
  const stack = [], inline = new Map(), labels = new Set(), ids = new Set(), controls = [];
  let badges = 0;
  for (const m of clean.matchAll(/<(\/?)([a-z][\w-]*)\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi)) {
    const [tag, end, name] = m, type = name.toLowerCase();
    if (end) {
      const i = stack.findLastIndex(n => n.type === type);
      if (i < 0) continue;
      const [node] = stack.splice(i), content = clean.slice(node.start, m.index);
      if (node.hidden) continue;
      if (node.control && (text(content) || /\balt\s*=\s*["'][^"']+["']/i.test(content))) node.named = true;
      if (type === 'label' && text(content)) labels.add(node.attr.for || node);
      if (type === 'p' && /[^。！？!?；;.\n]{180}/u.test(text(content))) add('long-paragraph', '段落连续 180 字未断句');
      if (/^h[1-6]$/.test(type)) {
        const after = clean.slice(m.index + tag.length).trimStart();
        const next = after.match(/^<h([1-6])\b/i);
        if ((!text(content) && !/<img|<svg|data-wait/i.test(content) && !node.named && !node.attr['aria-labelledby']) ||
            !after || /^<\/(?:section|article|main|body)>/i.test(after) || (next && next[1] <= type[1]))
          add('isolated-heading', node.selector + ' 为空或后面没有正文');
      }
      if (node.badge && /^(?:new|hot|pro|wow|beta|✨|🔥|★|新品|热门|推荐|全新|爆款|酷|\s)*$/iu.test(text(content))) badges++;
      continue;
    }
    const attr = attributes(tag), classes = (attr.class || '').split(/\s+/);
    if (attr.id) ids.add(attr.id);
    const paired = !/^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(type) && !tag.endsWith('/>');
    // A hidden dialog or data placeholder has no visible heading or button until populated.
    if ('hidden' in attr || (type === 'dialog' && !('open' in attr)) || stack.at(-1)?.hidden) {
      if (paired) stack.push({ type, hidden: true });
      continue;
    }
    if (type === 'link' && attr.rel?.toLowerCase().split(/\s+/).includes('stylesheet') && attr.href) sheet(null, attr.href);
    const selector = type + (attr.id ? '#' + attr.id : '') + classes.filter(Boolean).map(c => '.' + c).join('');
    if (attr.style) {
      rule(selector, attr.style);
      for (const value of new Set(attr.style.toLowerCase().match(/#[\da-f]{3,8}\b|rgba?\([^)]+\)/g)))
        inline.set(value, (inline.get(value) || 0) + 1);
    }
    const node = { type, attr, selector, start: m.index + tag.length, card: classes.includes('card'),
      badge: classes.some(c => /^(?:badge|pill|chip)$/.test(c)) };
    if (node.card && stack.filter(n => n.card).length >= 2) add('nested-cards', '卡片嵌套达到三层');
    node.named = !!(attr['aria-label']?.trim() || attr.title?.trim());
    if (/^(button|select|textarea|input)$/.test(type) || (type === 'a' && 'href' in attr) || /^(button|link|switch)$/.test(attr.role)) {
      node.control = !/^(input|select|textarea)$/.test(type);
      node.label = stack.findLast(n => n.type === 'label');
      if (attr.type !== 'hidden' && attr['aria-hidden'] !== 'true' &&
          !(type === 'input' && (/^(submit|reset)$/.test(attr.type) || attr.alt || (attr.type === 'button' && attr.value))))
        controls.push(node);
    }
    if (paired) stack.push(node);
  }
  for (const n of controls) {
    const referenced = n.attr['aria-labelledby']?.split(/\s+/).some(id => ids.has(id));
    if (!n.named && !referenced && !labels.has(n.attr.id) && !labels.has(n.label))
      add('control-label', n.selector + ' 未找到可读名称或关联标签');
  }
  if (badges >= 3) add('decorative-badges', badges + ' 个空白或宣传性徽章');
  for (const [color, count] of inline) if (count >= 4) add('inline-color', color + ' 重复写入 ' + count + ' 个行内样式');
}

const named = { white: '#fff', black: '#000', purple: '#800080', blue: '#00f', red: '#f00', green: '#008000' };
function rgb(color) {
  const value = named[color] || color;
  if (!value.startsWith('#')) {
    const channels = value.match(/[\d.]+%?/g) || [];
    if (channels.length < 3 || (channels[3] && parseFloat(channels[3]) < (channels[3].endsWith('%') ? 85 : 0.85))) return null;
    if (value.startsWith('rgb')) return channels.slice(0, 3).map(c => Math.round(parseFloat(c) * (c.endsWith('%') ? 2.55 : 1)));
    const [h, s, l] = channels.map(parseFloat), light = l / 100;
    const amplitude = s / 100 * Math.min(light, 1 - light);
    return [0, 8, 4].map(n => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (light - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    });
  }
  const hex = value.length <= 5 ? [...value.slice(1)].map(c => c + c).join('') : value.slice(1);
  if (hex.length === 8 && parseInt(hex.slice(6), 16) < 217) return null;
  return hex.slice(0, 6).match(/../g).map(c => parseInt(c, 16));
}
const colors = /#(?:[\da-f]{6}(?:[\da-f]{2})?|[\da-f]{3,4})\b|(?:rgb|hsl)a?\([\d.,%\s/]+\)|\b(?:black|white|purple|red|green|blue)\b/g;
const semantic = /(?:^|[.#\s_-])(?:status|success|danger|warning|error|alert|info|chart|graph|illustration|artwork|privacy|visitor|lamp|heat|viz|vz|series|logo|icon|swatch|legend|veil|progress|meter|bar|terminal)(?:$|[^\w]|_)/i;
const accent = /(?:^|[.#\s_-])(?:accent|primary|highlight|cta|brand|btn-primary)(?:$|[.:\s,#_-])/i;
const reset = /\boutline(?:-width|-style)?\s*:\s*(?:none|0(?:px)?)\b/i;
function cssChecks(rules, add, complete) {
  const vars = new Map(), focus = [], dark = new Map(), light = new Set();
  let stack = false;
  for (const { selector, body } of rules) {
    if (/^(?:html|:root|body)$/.test(selector))
      for (const [, key, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) vars.set(key, value);
    // Leave the browser's native focus ring alone. Replacements can live on a parent or pseudo-element.
    if (!selector.includes(':focus')) continue;
    const visible = body.replace(/!important/gi, '').split(';').some(declaration =>
      /^\s*(?:outline(?:-color)?|border(?:-top|-right|-bottom|-left)?(?:-color)?|box-shadow|background(?:-color)?|color|text-decoration|translate|transform)\s*:/i.test(declaration)
      && !/:\s*(?:none|transparent|0(?:px)?)\s*$/i.test(declaration));
    if (visible) focus.push(selector);
  }
  for (const { file, selector, body } of rules) {
    const report = (id, message, hard) => add(id, selector.slice(0, 90) + ' ' + message, hard, file);
    if (reset.test(body) && /(?:\b(?:button|input|select|textarea|a|btn|link)\b|:focus|\*)/.test(selector) && !selector.includes(':not(:focus')) {
      const target = selector.split(/:focus|:is\(/)[0].trim();
      if (!focus.some(s => s.includes(target + ':focus') || s.includes(target + ':is(') ||
          (/:focus-within|:has\(/.test(s) && target.startsWith(s.split(/:focus-within|:has\(/)[0] + ' '))))
        report('focus-visible', '移除了轮廓，未找到替代焦点样式');
    }
    const declarations = [...body.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)];
    const own = new Map(declarations.filter(([, k]) => k.startsWith('--')).map(([, k, v]) => [k, v]));
    for (const [, prop, raw] of declarations) {
      const value = raw.replace(/var\((--[\w-]+)(?:,\s*([^)]+))?\)/g, (_, k, fallback) => own.get(k) || vars.get(k) || fallback || '').toLowerCase();
      if (/^font(?:-family)?$/.test(prop) && value.includes(',')) stack = true;
      if (semantic.test(selector) || !/^(?:color|color-scheme|accent-color|background(?:-color|-image)?|border(?:-color)?|--[\w-]+)$/.test(prop)) continue;
      const palette = (value.replace(/url\([^)]*\)/g, '').match(colors) || []).map(rgb).filter(Boolean);
      const buttonFill = /^background/.test(prop) && /^(?:button|\.btn|mark)(?:[.#]|$)/.test(selector)
        && !/:(?:hover|focus|active|disabled)|\[data-(?:state|kind)/.test(selector);
      const primary = prop === 'accent-color' || (prop.startsWith('--')
        ? /^--(?:color-)?(?:accent|primary|brand|highlight)(?:-color)?$/.test(prop)
        : accent.test(selector) || buttonFill);
      const neon = palette.filter(([r,g,b]) => b >= 128 && b - g > 55 && b >= r);
      const offBrand = palette.some(([r,g,b]) => {
        if (Math.min(r,g,b) > 200 || Math.max(r,g,b) - Math.min(r,g,b) <= 32 || (r === 0 && g === 166 && b === 80)) return false;
        return !(g > r && g > b && g < 166 && (prop === 'color' || /:hover|:active/.test(selector)));
      });
      if (/gradient\(/.test(value) && (neon.length >= 2 || (neon.length && primary)))
        report('neon-gradient', '使用高饱和蓝紫渐变', primary);
      else if (primary && offBrand)
        report('accent-color', prop + ' 使用 ' + value.trim().slice(0, 60) + '，主强调色应为 #00A650', true);
      else if (!primary && /#(?:6366f1|7c3aed)\b/.test(value)) report('template-color', '复查蓝紫模板色的用途');
      const darkScheme = prop === 'color-scheme' && /\bdark\b/.test(value) && !/\blight\b/.test(value);
      if (!darkScheme && (!/^background/.test(prop) || !palette.length || /url\(/.test(value))) continue;
      for (const s of selector.split(',').map(t => t.trim())) {
        const page = /^(?:html|body|:root)(?:[.#][\w-]+)*$/.test(s);
        if (!page && !darkScheme && !/(?:^|[.#\s_-])(?:dark|night|hero|section|main|panel|page|card)\b|data-theme=["']?dark/i.test(s.split(/\s+/).at(-1))) continue;
        if (darkScheme || palette.every(c => Math.max(...c) < 100)) dark.set(s, { file, page: page && !darkScheme });
        if (palette.some(c => Math.min(...c) > 180)) light.add(s);
      }
    }
  }
  for (const [s, { file, page }] of dark) if (!light.has(s))
    add(page ? 'dark-page' : 'dark-block', s + ' 使用暗底，未找到同选择器的浅色底', page, file);
  if (!stack && complete) add('font-stack', '未找到含备选字体的字体栈');
}

function audit(root, pages) {
  const resolveSheet = stylesheets(root), files = select(root, pages);
  if (!files.length) throw new Error('没有可检查的页面');
  const errors = [], advisories = [], skipped = new Set();
  const relative = file => slash(path.relative(root, file));
  for (const page of files) {
    const rules = [], seen = new Set(), emitted = new Set();
    let complete = true;
    function add(rule, message, hard = false, file = page) {
      const finding = { page: relative(page), file: relative(file), rule, message };
      const key = JSON.stringify(finding);
      if (!emitted.has(key)) (hard ? errors : advisories).push(finding);
      emitted.add(key);
    }
    function sheet(css, href, file = page) {
      if (href) {
        file = resolveSheet(file, href);
        if (!file || !local(file)) { skipped.add(href); complete = false; return; }
        if (seen.has(file)) return;
        seen.add(file);
        css = read(file);
      }
      css = css.replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, ref] of css.matchAll(/@import\s+(?:url\(\s*)?["']?([^"'\s;)]+)/gi)) sheet(null, ref, file);
      const selectors = [];
      for (const [, chunk, brace] of css.matchAll(/([^{}]*)([{}])/g)) {
        if (brace === '{') selectors.push(chunk.split(';').at(-1).trim());
        else {
          const selector = selectors.pop();
          if (selector && !selector.startsWith('@')) rules.push({ file, selector, body: chunk });
        }
      }
    }
    if (/\.css$/i.test(page)) sheet(read(page));
    else htmlChecks(read(page), add, (selector, body) => rules.push({ file: page, selector, body }), sheet);
    cssChecks(rules, add, complete && !/\.css$/i.test(page));
  }
  return { pages: files.map(relative), errors, advisories, skippedStylesheets: [...skipped].sort() };
}

try {
  const { values } = parseArgs({ options: { dist: { type: 'string', default: 'dist' }, pages: { type: 'string' }, json: { type: 'boolean' } } });
  const result = audit(path.resolve(values.dist), values.pages);
  if (values.json) console.log(JSON.stringify(result, null, 2));
  else {
    const { pages, errors, advisories, skippedStylesheets } = result;
    console.log('检查 %d 个文件，%d 个错误，%d 条建议，%d 份样式未读取', pages.length, errors.length, advisories.length, skippedStylesheets.length);
    for (const [level, items] of [['错误', errors], ['建议', advisories]])
      for (const item of items) console.log(level, item.page, item.file, item.rule, item.message);
    for (const href of skippedStylesheets) console.log('未读取', href);
  }
  if (result.errors.length) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
