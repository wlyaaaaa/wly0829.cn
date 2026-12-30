// 实况第三方软件与平台官方原版 LOGO 注册表（仅匹配明确明文名称，含脱敏标记或空值返回 null）。
// 注意：所有图标地址必须保持完整字面量字符串，供 site-v2/site-assembly/压图.py 与发布管线静态扫描改写。
(() => {
  'use strict';

  const ICONS = Object.freeze({
    // P0：/live/environment/ 日用与基础设施 + /live/project/?id=pcconfig
    'google-chrome': '/live/img/brands/google-chrome.png',
    claude: '/live/img/brands/claude.svg',
    openai: '/live/img/brands/openai.png',
    antigravity: '/live/img/brands/antigravity.png',
    'clash-verge': '/live/img/brands/clash-verge.svg',
    docker: '/live/img/brands/docker.svg',
    tailscale: '/live/img/brands/tailscale.svg',
    nvidia: '/live/img/brands/nvidia.svg',
    trafficmonitor: '/live/img/brands/trafficmonitor.png',
    pixpin: '/live/img/brands/pixpin.svg',
    typora: '/live/img/brands/typora.png',
    // P1：核心受管软件、命令环境与云盘
    quark: '/live/img/brands/quark.png',
    nodejs: '/live/img/brands/nodejs.png',
    powershell7: '/live/img/brands/powershell7.png',
    'windows-powershell': '/live/img/brands/windows-powershell.png',
    git: '/live/img/brands/git.svg',
    python: '/live/img/brands/python.svg',
    opencode: '/live/img/brands/opencode.svg',
    sunshine: '/live/img/brands/sunshine.png',
    keepassxc: '/live/img/brands/keepassxc.png',
    veeam: '/live/img/brands/veeam.svg',
    'windows-terminal': '/live/img/brands/windows-terminal.png',
    explorer: '/live/img/brands/explorer.png',
    // P2：全站高频桌面软件
    weixin: '/live/img/brands/weixin.svg',
    edge: '/live/img/brands/edge.png',
    vscode: '/live/img/brands/vscode.png',
    steam: '/live/img/brands/steam.png',
    todesk: '/live/img/brands/todesk.png',
    everything: '/live/img/brands/everything.png',
    stranslate: '/live/img/brands/stranslate.png',
    bilibili: '/live/img/brands/bilibili.svg',
    notion: '/live/img/brands/notion.png',
    qq: '/live/img/brands/qq.png',
    cloudmusic: '/live/img/brands/cloudmusic.svg',
    potplayer: '/live/img/brands/potplayer.png',
    discord: '/live/img/brands/discord.svg',
    obs: '/live/img/brands/obs.png',
    'wallpaper-engine': '/live/img/brands/wallpaper-engine.svg',
    wsl: '/live/img/brands/wsl.png',
    // B 类：官方仓库 / 品牌矢量 SVG
    'google-drive': '/live/img/brands/google-drive.svg',
    google: '/live/img/brands/google.svg',
    aliyun: '/live/img/brands/aliyun.svg',
    deepseek: '/live/img/brands/deepseek.svg',
    github: '/live/img/brands/github.svg',
    go: '/live/img/brands/go.svg',
    ollama: '/live/img/brands/ollama.svg',
    moonlight: '/live/img/brands/moonlight.svg',
    ubuntu: '/live/img/brands/ubuntu.svg',
    firefox: '/live/img/brands/firefox.svg',
  });

  // 精确明文映射（全部小写；入参已去掉 .exe 后缀与多余空格）
  const ALIASES = new Map(Object.entries({
    // Chrome
    'google chrome': 'google-chrome',
    chrome: 'google-chrome',
    'chrome 浏览器': 'google-chrome',
    '浏览器 (chrome)': 'google-chrome',
    'google-chrome': 'google-chrome',
    // Claude
    claude: 'claude',
    'claude 桌面版': 'claude',
    'claude 桌面端': 'claude',
    'claude desktop': 'claude',
    'claude code': 'claude',
    'claude-code': 'claude',
    // OpenAI / Codex / ChatGPT
    openai: 'openai',
    chatgpt: 'openai',
    codex: 'openai',
    'codex 桌面版': 'openai',
    'codex 桌面端': 'openai',
    'codex 命令行': 'openai',
    'codex desktop': 'openai',
    'codex cli': 'openai',
    'openai codex': 'openai',
    'openai codex cli': 'openai',
    'openai.codex': 'openai',
    // Antigravity
    antigravity: 'antigravity',
    'antigravity 桌面版': 'antigravity',
    'antigravity 桌面端': 'antigravity',
    'antigravity cli': 'antigravity',
    'antigravity-cli': 'antigravity',
    'antigravity-x64': 'antigravity',
    'antigravity（x64）': 'antigravity',
    'google antigravity': 'antigravity',
    'google antigravity cli': 'antigravity',
    // Clash Verge
    'clash verge': 'clash-verge',
    'clash verge rev': 'clash-verge',
    'clash-verge': 'clash-verge',
    clash: 'clash-verge',
    'verge-mihomo': 'clash-verge',
    mihomo: 'clash-verge',
    // Docker
    docker: 'docker',
    'docker desktop': 'docker',
    'com.docker.backend': 'docker',
    dockerd: 'docker',
    // Tailscale
    tailscale: 'tailscale',
    'tailscale-ipn': 'tailscale',
    tailscaled: 'tailscale',
    'tailscale 托盘程序': 'tailscale',
    // NVIDIA
    nvidia: 'nvidia',
    'nvidia app': 'nvidia',
    'nvidia control panel': 'nvidia',
    'nvidia container': 'nvidia',
    nvcontainer: 'nvidia',
    'nvidia overlay': 'nvidia',
    'nvidia share': 'nvidia',
    'geforce experience': 'nvidia',
    'nvidia-smi': 'nvidia',
    // TrafficMonitor
    trafficmonitor: 'trafficmonitor',
    'traffic monitor': 'trafficmonitor',
    // PixPin
    pixpin: 'pixpin',
    'pixpin 截图工具': 'pixpin',
    pixpinauxiliary: 'pixpin',
    // Typora
    typora: 'typora',
    // 夸克网盘
    quark: 'quark',
    quarkclouddrive: 'quark',
    quark_cloud_drive: 'quark',
    'quark drive': 'quark',
    'quark drive skill': 'quark',
    'quark-drive-skill': 'quark',
    夸克: 'quark',
    夸克网盘: 'quark',
    夸克云盘: 'quark',
    // Node 运行时（带点号形式由下方正则匹配，避免被静态链接检查误判为脚本文件）
    node: 'nodejs',
    nodejs: 'nodejs',
    // PowerShell 7
    pwsh: 'powershell7',
    pwsh7: 'powershell7',
    'powershell 7': 'powershell7',
    'powershell 7（命令行）': 'powershell7',
    'powershell core': 'powershell7',
    powershell_core: 'powershell7',
    // Windows PowerShell
    powershell: 'windows-powershell',
    'windows powershell': 'windows-powershell',
    'windows powershell（命令行）': 'windows-powershell',
    windows_powershell: 'windows-powershell',
    // Git
    git: 'git',
    'git for windows': 'git',
    'git bash': 'git',
    'git-bash': 'git',
    // Python
    python: 'python',
    pythonw: 'python',
    python3: 'python',
    'host python': 'python',
    'python（无控制台）': 'python',
    // opencode
    opencode: 'opencode',
    'opencode desktop': 'opencode',
    'opencode-cli': 'opencode',
    // Sunshine
    sunshine: 'sunshine',
    // KeePassXC
    keepassxc: 'keepassxc',
    'keepassxc-cli': 'keepassxc',
    'keepassxc-proxy': 'keepassxc',
    // Veeam
    veeam: 'veeam',
    'veeam agent': 'veeam',
    'veeam-agent': 'veeam',
    'veeam endpoint': 'veeam',
    'veeam.endpoint.tray': 'veeam',
    'veeam.endpoint.service': 'veeam',
    // Windows Terminal
    'windows terminal': 'windows-terminal',
    windowsterminal: 'windows-terminal',
    'windows 终端': 'windows-terminal',
    wt: 'windows-terminal',
    // File Explorer
    explorer: 'explorer',
    文件资源管理器: 'explorer',
    'windows 文件资源管理器': 'explorer',
    'file explorer': 'explorer',
    // 微信
    weixin: 'weixin',
    wechat: 'weixin',
    微信: 'weixin',
    微信电脑版: 'weixin',
    微信原始副本: 'weixin',
    微信聊天记录: 'weixin',
    // Microsoft Edge
    edge: 'edge',
    msedge: 'edge',
    'microsoft edge': 'edge',
    'microsoft edge webview2': 'edge',
    msedgewebview2: 'edge',
    'edge 网页组件': 'edge',
    // VS Code
    vscode: 'vscode',
    'vs code': 'vscode',
    'visual studio code': 'vscode',
    code: 'vscode',
    // Steam
    steam: 'steam',
    steamwebhelper: 'steam',
    steamservice: 'steam',
    // ToDesk
    todesk: 'todesk',
    todesk_service: 'todesk',
    // Everything
    everything: 'everything',
    'everything 1.5a': 'everything',
    // STranslate
    stranslate: 'stranslate',
    // Bilibili
    bilibili: 'bilibili',
    哔哩哔哩: 'bilibili',
    b站: 'bilibili',
    // Notion
    notion: 'notion',
    // QQ
    qq: 'qq',
    qqnt: 'qq',
    腾讯qq: 'qq',
    '腾讯 qq': 'qq',
    // 网易云音乐
    cloudmusic: 'cloudmusic',
    网易云音乐: 'cloudmusic',
    'netease cloudmusic': 'cloudmusic',
    // PotPlayer
    potplayer: 'potplayer',
    potplayermini: 'potplayer',
    potplayermini64: 'potplayer',
    // Discord
    discord: 'discord',
    // OBS Studio
    obs: 'obs',
    obs64: 'obs',
    'obs studio': 'obs',
    'obs-studio': 'obs',
    // Wallpaper Engine
    'wallpaper engine': 'wallpaper-engine',
    'wallpaper-engine': 'wallpaper-engine',
    wallpaper32: 'wallpaper-engine',
    wallpaper64: 'wallpaper-engine',
    wallpaperui: 'wallpaper-engine',
    动态壁纸: 'wallpaper-engine',
    动态壁纸组件: 'wallpaper-engine',
    '动态壁纸（wallpaper engine）': 'wallpaper-engine',
    '壁纸设置窗口（wallpaper engine）': 'wallpaper-engine',
    壁纸设置窗口: 'wallpaper-engine',
    // WSL
    wsl: 'wsl',
    wslhost: 'wsl',
    wslservice: 'wsl',
    'windows subsystem for linux': 'wsl',
    // Google Drive
    'google drive': 'google-drive',
    'google-drive': 'google-drive',
    googledrivefs: 'google-drive',
    'google 云盘': 'google-drive',
    谷歌云盘: 'google-drive',
    // Google
    google: 'google',
    'google 相册': 'google',
    'google photos': 'google',
    'google workspace': 'google',
    // 阿里云
    aliyun: 'aliyun',
    'aliyun oss': 'aliyun',
    'alibaba cloud': 'aliyun',
    阿里云: 'aliyun',
    阿里云对象存储: 'aliyun',
    '阿里云 oss': 'aliyun',
    // DeepSeek
    deepseek: 'deepseek',
    'deepseek harness': 'deepseek',
    'deepseek harness desktop': 'deepseek',
    // GitHub
    github: 'github',
    'github desktop': 'github',
    'github cli': 'github',
    gh: 'github',
    // Go
    go: 'go',
    golang: 'go',
    // Ollama
    ollama: 'ollama',
    'ollama app': 'ollama',
    // Moonlight
    moonlight: 'moonlight',
    'moonlight-qt': 'moonlight',
    // Ubuntu
    ubuntu: 'ubuntu',
    'ubuntu 运行环境': 'ubuntu',
    // Firefox
    firefox: 'firefox',
    'mozilla firefox': 'firefox',
  }));

  // 有序前缀/词边界匹配（仅覆盖明确的多词官方全称，具体品牌优先于泛称）
  const PATTERNS = [
    [/^google\s+chrome\b/, 'google-chrome'],
    [/^google\s+antigravity\b/, 'antigravity'],
    [/^google\s+drive\b/, 'google-drive'],
    [/^google\s+(?:photos|相册)\b/, 'google'],
    [/^claude\b/, 'claude'],
    [/^(?:openai|chatgpt|codex)\b/, 'openai'],
    [/^antigravity\b/, 'antigravity'],
    [/^clash[\s_-]*verge\b/, 'clash-verge'],
    [/^docker\b/, 'docker'],
    [/^tailscale\b/, 'tailscale'],
    [/^nvidia\b/, 'nvidia'],
    [/^traffic\s*monitor\b/, 'trafficmonitor'],
    [/^pixpin\b/, 'pixpin'],
    [/^typora\b/, 'typora'],
    [/^(?:quark|夸克网盘|夸克云盘)/, 'quark'],
    [/^node(?:\.js|js)\b/, 'nodejs'],
    [/^powershell\s*7\b/, 'powershell7'],
    [/^windows\s+powershell\b/, 'windows-powershell'],
    [/^git\s+for\s+windows\b/, 'git'],
    [/^(?:host\s+)?python(?:\s*\d|$)/, 'python'],
    [/^opencode\b/, 'opencode'],
    [/^sunshine\b/, 'sunshine'],
    [/^keepassxc\b/, 'keepassxc'],
    [/^veeam\b/, 'veeam'],
    [/^windows\s+terminal\b/, 'windows-terminal'],
    [/^microsoft\s+edge\b/, 'edge'],
    [/^(?:visual\s+studio\s+code|vs\s*code)\b/, 'vscode'],
    [/^steam\b/, 'steam'],
    [/^todesk\b/, 'todesk'],
    [/^everything\b/, 'everything'],
    [/^stranslate\b/, 'stranslate'],
    [/^(?:bilibili|哔哩哔哩)/, 'bilibili'],
    [/^notion\b/, 'notion'],
    [/^potplayer\b/, 'potplayer'],
    [/^discord\b/, 'discord'],
    [/^obs\s+studio\b/, 'obs'],
    [/^wallpaper\s*engine\b/, 'wallpaper-engine'],
    [/^wsl\b/, 'wsl'],
    [/^(?:阿里云|aliyun\b|alibaba\s+cloud\b)/, 'aliyun'],
    [/^deepseek\b/, 'deepseek'],
    [/^github\b/, 'github'],
    [/^ollama\b/, 'ollama'],
    [/^moonlight\b/, 'moonlight'],
    [/^ubuntu\b/, 'ubuntu'],
    [/^(?:mozilla\s+)?firefox\b/, 'firefox'],
  ];

  // 隐私红线：命中脱敏标记、空值或非白名单括号注释一律返回 null，绝不借图标反向泄露受限对象。
  const REDACTED = /仅本人可见|已隐藏|已脱敏|可信设备可见|不予展示|正在换说法/;
  const SAFE_PARENS = /^(?:PowerShell 7|Windows PowerShell|Python|Antigravity|动态壁纸|壁纸设置窗口)（(?:命令行|无控制台|x64|Wallpaper Engine)）$/i;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);

  function slug(name) {
    if (typeof name !== 'string') return null;
    const raw = name.trim();
    if (!raw || REDACTED.test(raw)) return null;
    if (/^[（(]/.test(raw)) return null;
    if (raw.includes('（') && !SAFE_PARENS.test(raw)) return null;

    const cleaned = raw
      .replace(/^(?:⚙️\s*)/u, '')
      .replace(/\.exe$/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (!cleaned) return null;

    const direct = ALIASES.get(cleaned);
    if (direct) return direct;

    for (const [re, key] of PATTERNS) {
      if (re.test(cleaned)) return key;
    }
    return null;
  }

  function resolveUrl(name) {
    const key = slug(name);
    return key ? ICONS[key] : null;
  }

  function img(name, opts = {}) {
    const src = resolveUrl(name);
    if (!src) return '';
    const extra = typeof opts.cls === 'string' ? opts.cls.trim() : typeof opts.className === 'string' ? opts.className.trim() : '';
    const cls = extra ? (/\bbrand-logo\b/.test(extra) ? extra : `brand-logo ${extra}`) : 'brand-logo';
    const size = Number.isFinite(opts.size) && opts.size > 0 ? ` width="${opts.size}" height="${opts.size}"` : '';
    const loading = opts.eager ? '' : ' loading="lazy"';
    return `<img class="${esc(cls)}" src="${src}" alt=""${size}${loading} decoding="async">`;
  }

  function mark(name, opts = {}) {
    const html = img(name, opts);
    if (html) {
      if (opts.bare) return html;
      const cls = typeof opts.wrapCls === 'string' && opts.wrapCls.trim() ? `brand-mark ${opts.wrapCls.trim()}` : 'brand-mark';
      return `<span class="${esc(cls)}" aria-hidden="true">${html}</span>`;
    }
    return opts.fallback ?? '';
  }

  window.LiveBrands = Object.freeze({ icons: ICONS, slug, url: resolveUrl, img, mark });
})();
