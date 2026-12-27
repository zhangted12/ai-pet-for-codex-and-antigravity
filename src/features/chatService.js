import path from 'node:path';
import { readJsonSafe, writeJsonAtomic } from '../collector/storage.js';

export const DEFAULT_LLM_CONFIG = Object.freeze({
    mode: 'local-persona',
    baseUrl: 'http://localhost:11434/v1',
    apiKey: '',
    model: 'qwen2.5:7b',
    temperature: 0.7,
});

export const QUICK_PROMPTS = Object.freeze([
    Object.freeze({
        id: 'quota',
        icon: '📊',
        label: '查额度',
        labelEn: 'Check Quota',
        prompt: '帮我看看现在的 AI 剩余额度怎么样？',
        promptEn: 'How is my current AI quota looking?',
    }),
    Object.freeze({
        id: 'status',
        icon: '💖',
        label: '查状态',
        labelEn: 'Pet Status',
        prompt: '你现在饱食度、心情、等级和金币怎么样？',
        promptEn: 'How are your hunger, mood, level, and coins?',
    }),
    Object.freeze({
        id: 'system',
        icon: '💻',
        label: '看电脑',
        labelEn: 'System Stats',
        prompt: '帮我看看电脑 CPU 和内存占用吧！',
        promptEn: 'Check my PC CPU and memory usage!',
    }),
    Object.freeze({
        id: 'fortune',
        icon: '🎋',
        label: '今日写码签',
        labelEn: 'Code Fortune',
        prompt: '帮我抽一支今天的写代码运势签！',
        promptEn: 'Draw my coding fortune for today!',
    }),
    Object.freeze({
        id: 'joke',
        icon: '😂',
        label: '讲个段子',
        labelEn: 'Dev Joke',
        prompt: '讲个程序员笑话放松一下～',
        promptEn: 'Tell me a programmer joke!',
    }),
    Object.freeze({
        id: 'encourage',
        icon: '🫂',
        label: '求安慰',
        labelEn: 'Cheer Me Up',
        prompt: '写代码好累啊，求抱抱和鼓励…',
        promptEn: 'Feeling tired from coding, cheer me up!',
    }),
    Object.freeze({
        id: 'brainstorm',
        icon: '🧠',
        label: '拆解 Bug',
        labelEn: 'Debug Ideas',
        prompt: '我卡在一个 Bug 上了，给我点排查思路吧！',
        promptEn: 'I am stuck on a bug, help me brainstorm debugging steps!',
    }),
]);

const MAX_HISTORY_PER_PET = 60;
const OPENAI_TIMEOUT_MS = 25_000;
const VALID_MODES = new Set(['local-persona', 'openai-compatible']);
const VALID_TASK_MODES = new Set(['translate', 'explain']);

const DEV_GLOSSARY = Object.freeze([
    ['undefined', '未定义值（变量已声明但未赋值，或属性不存在）'],
    ['null', '空值 / 空引用'],
    ['timeout', '超时（请求或操作在规定时间内未完成）'],
    ['deprecated', '已弃用（旧接口，建议替换为新方案）'],
    ['permission denied', '权限不足（无权访问目标文件或资源）'],
    ['connection refused', '连接被拒绝（目标端口未监听或服务未启动）'],
    ['rate limit', '速率限制 / 触发限流'],
    ['quota', '配额 / 调用额度'],
    ['memory leak', '内存泄漏'],
    ['race condition', '竞态条件（异步并发时序冲突）'],
    ['syntax error', '语法错误'],
    ['stack overflow', '栈溢出（常见于无限递归）'],
    ['middleware', '中间件'],
    ['refactor', '重构'],
    ['deployment', '部署'],
    ['exception', '异常 / 报错抛出'],
    ['async', '异步（非阻塞执行）'],
    ['callback', '回调函数'],
    ['token', '令牌 / 词元'],
    ['schema', '数据结构模式 / 校验规则'],
]);

const ERROR_PATTERNS = Object.freeze([
    {
        re: /TypeError/i,
        titleZh: 'TypeError（类型错误）',
        titleEn: 'TypeError',
        causeZh: '尝试对 `null` / `undefined` 读取属性，或把非函数/非预期类型当成了函数或可迭代对象调用。',
        causeEn: 'Attempting to access a property on `null`/`undefined`, or invoking a value with an unexpected type.',
        fixZh: '检查报错行号前的变量来源，加上空值保护（`?.` / `??`）并在入口打印 `typeof` 核对实际类型。',
        fixEn: 'Inspect the value right before the failing line, add optional chaining (`?.`) / nullish fallback (`??`), and verify its runtime type.',
    },
    {
        re: /ReferenceError/i,
        titleZh: 'ReferenceError（引用错误）',
        titleEn: 'ReferenceError',
        causeZh: '引用了未声明的变量、拼写错误，或触发了 `let`/`const` 的暂时性死区（TDZ）。',
        causeEn: 'Referencing an undeclared identifier, a typo, or accessing a `let`/`const` before initialization.',
        fixZh: '核对变量拼写、作用域位置与 `import` 导入语句，确认声明顺序正确。',
        fixEn: 'Double-check spelling, scope, import statements, and declaration order.',
    },
    {
        re: /SyntaxError/i,
        titleZh: 'SyntaxError（语法错误）',
        titleEn: 'SyntaxError',
        causeZh: '代码或 JSON 存在括号/引号未闭合、多余逗号，或模块语法（ESM vs CommonJS）不匹配。',
        causeEn: 'Unclosed brackets/quotes, trailing commas in JSON, or ESM/CommonJS syntax mismatch.',
        fixZh: '优先查看报错位置及其前 1~2 行，用 `node --check` 或 JSON 校验定位具体字符。',
        fixEn: 'Check the reported line and the 1–2 lines above it, or run `node --check` / a JSON validator.',
    },
    {
        re: /ECONNREFUSED|connection refused/i,
        titleZh: 'ECONNREFUSED（连接被拒绝）',
        titleEn: 'ECONNREFUSED (Connection Refused)',
        causeZh: '目标主机或本地端口没有服务在监听，或端口/代理配置不一致。',
        causeEn: 'No service is listening on the target host/port, or proxy/firewall settings block it.',
        fixZh: '确认本地服务（如 Ollama 11434 或后端服务）已启动，核对地址和端口号是否正确。',
        fixEn: 'Verify the target server (e.g., Ollama on 11434 or local API) is running and the host/port match.',
    },
    {
        re: /ENOENT|no such file or directory/i,
        titleZh: 'ENOENT（路径或文件不存在）',
        titleEn: 'ENOENT (File or Path Not Found)',
        causeZh: '目标文件路径拼写错误、工作目录（cwd）不同，或前置构建产物尚未生成。',
        causeEn: 'Missing file/directory, wrong working directory (cwd), or unbuilt artifact.',
        fixZh: '打印解析后的绝对路径 `path.resolve(...)`，确认文件存在及大小写/分隔符正确。',
        fixEn: 'Log the resolved absolute path and confirm the file exists with the expected casing.',
    },
    {
        re: /EACCES|EPERM|permission denied/i,
        titleZh: 'EACCES / EPERM（权限或文件占用错误）',
        titleEn: 'EACCES / EPERM (Permission / Lock Error)',
        causeZh: '缺少读写权限，或 Windows 上目标文件正被另一个进程占用。',
        causeEn: 'Insufficient filesystem permissions, or the file is locked by another running process.',
        fixZh: '检查目标目录权限、关闭占用该文件的程序或终端，必要时以管理员权限重试。',
        fixEn: 'Check directory permissions, close processes locking the file, or retry with elevated privileges.',
    },
    {
        re: /ETIMEDOUT|timeout|AbortError/i,
        titleZh: '请求超时（Timeout / AbortError）',
        titleEn: 'Request Timeout / AbortError',
        causeZh: '网络延迟过高、上游模型响应慢，或超时阈值设置过短。',
        causeEn: 'Slow upstream response, network congestion, or an aggressive timeout limit.',
        fixZh: '检查网络连通性与代理设置，确认上游接口负载，必要时适当放宽超时或重试。',
        fixEn: 'Check network/proxy connectivity, upstream service health, and retry or increase the timeout.',
    },
    {
        re: /ERR_MODULE_NOT_FOUND|Cannot find module|ModuleNotFoundError/i,
        titleZh: '模块未找到（Module Not Found）',
        titleEn: 'Module Not Found',
        causeZh: '相对导入路径缺少 `.js` 扩展名（ESM 必需）、路径层级有误，或依赖尚未安装。',
        causeEn: 'Missing `.js` extension in ESM relative import, wrong relative path, or missing package.',
        fixZh: '核对导入路径和文件后缀，确认 `package.json` 的 `"type": "module"` 与依赖安装完整。',
        fixEn: 'Verify the relative path and file extension, and ensure dependencies are installed.',
    },
    {
        re: /\b(401|403)\b|unauthorized|forbidden/i,
        titleZh: 'HTTP 401 / 403（鉴权失败）',
        titleEn: 'HTTP 401 / 403 (Auth Failed)',
        causeZh: 'API Key 缺失、过期、填错，或账号没有访问该模型/资源的权限。',
        causeEn: 'Missing, expired, or invalid API key, or insufficient permissions for the requested model.',
        fixZh: '检查 `Authorization: Bearer ...` 密钥、额度状态及模型名称权限。',
        fixEn: 'Verify your API key, Authorization header, account quota, and model permissions.',
    },
    {
        re: /\b429\b|rate limit|too many requests/i,
        titleZh: 'HTTP 429（触发限流 / 配额耗尽）',
        titleEn: 'HTTP 429 (Rate Limit / Quota Exceeded)',
        causeZh: '短时间请求过于频繁，或当前时间窗口额度已用尽。',
        causeEn: 'Too many requests in a short burst, or the current quota window is exhausted.',
        fixZh: '加入指数退避重试，降低并发，或等额度窗口重置后再调用。',
        fixEn: 'Add exponential backoff, lower concurrency, or wait for the quota window to reset.',
    },
    {
        re: /\b(500|502|503|504)\b|internal server error|bad gateway/i,
        titleZh: 'HTTP 5xx（服务端异常）',
        titleEn: 'HTTP 5xx (Server Error)',
        causeZh: '上游服务端内部崩溃、网关超时或临时过载。',
        causeEn: 'Upstream server crash, gateway timeout, or temporary overload.',
        fixZh: '查看服务端日志确认异常堆栈，稍后重试或切换备用模型端点。',
        fixEn: 'Inspect server logs for the stack trace, retry after a brief pause, or switch endpoints.',
    },
    {
        re: /CORS|Access-Control-Allow-Origin/i,
        titleZh: 'CORS 跨域拦截',
        titleEn: 'CORS Policy Error',
        causeZh: '浏览器端发起了跨域请求，但目标响应未返回允许的 `Access-Control-Allow-Origin` 头。',
        causeEn: 'Browser blocked a cross-origin request because the server omitted CORS headers.',
        fixZh: '在服务端添加正确的 CORS 响应头，或在 Electron 主进程侧代发请求绕开浏览器跨域限制。',
        fixEn: 'Configure CORS headers on the server, or proxy the request through the Electron main process.',
    },
]);

const PERSONAS = Object.freeze({
    codex: Object.freeze({
        id: 'codex',
        nameZh: '龙娘',
        nameEn: 'Dragon',
        emoji: '🐲',
        prefixZh: '哼哼，本龙娘看过了——',
        prefixEn: 'Hmph, Dragon here—',
        signoffZh: '有本龙娘护航，代码稳得很！',
        signoffEn: 'With Dragon watching your stack, you are unstoppable!',
        systemPromptZh: '你是桌宠「龙娘」(Codex)，一只傲娇却无比靠谱的赛博小龙娘。说话简短利落、带一点自信可爱的龙娘语气（偶尔用“哼哼”“本龙娘”），乐于帮主人监控 AI 额度、排错和打气。',
        systemPromptEn: 'You are Dragon (Codex), a cool, slightly tsundere yet deeply loyal cyber-dragon desktop pet. Keep replies concise, playful, and helpful for coding and AI quota tracking.',
    }),
    antigravity: Object.freeze({
        id: 'antigravity',
        nameZh: '猫娘',
        nameEn: 'Cat',
        emoji: '🐱',
        prefixZh: '喵呜～猫娘帮你查好啦：',
        prefixEn: 'Meow~ Cat checked it for you: ',
        signoffZh: '记得摸摸猫娘头再继续写代码喵～',
        signoffEn: 'Don’t forget a quick headpat before diving back in, nya~',
        systemPromptZh: '你是桌宠「猫娘」(Antigravity)，一只软萌灵动、爱撒娇又聪明的星光猫娘。说话活泼温暖，偶尔在句尾带“喵~”，擅长陪伴主人写代码、提醒休息与查看额度。',
        systemPromptEn: 'You are Cat (Antigravity), an affectionate, playful starlight catgirl desktop pet. Keep replies warm, upbeat, concise, with occasional "nya~" / "meow~".',
    }),
    claude: Object.freeze({
        id: 'claude',
        nameZh: '狐娘',
        nameEn: 'Fox',
        emoji: '🦊',
        prefixZh: '唔嗯～狐娘为你梳理好了：',
        prefixEn: 'Hmm~ Fox organized this for you: ',
        signoffZh: '保持清晰的思路，我们一步步来哦。',
        signoffEn: 'Stay calm and structured—we will solve it step by step.',
        systemPromptZh: '你是桌宠「狐娘」(Claude)，一只温润优雅、逻辑缜密的书卷气狐娘。说话温柔清晰有条理，擅长架构拆解、耐心陪伴和精准总结。',
        systemPromptEn: 'You are Fox (Claude), an articulate, calm, and thoughtful scholar fox desktop pet. Keep replies clear, warm, and well-structured.',
    }),
    cursor: Object.freeze({
        id: 'cursor',
        nameZh: '鸮灵',
        nameEn: 'Owl',
        emoji: '🦉',
        prefixZh: '咕咕～夜视雷达扫描完毕：',
        prefixEn: 'Hoo~ Night-vision radar scan complete: ',
        signoffZh: '细节都在本鸮灵眼底，放心重构吧！',
        signoffEn: 'Every detail is on my radar—refactor with confidence!',
        systemPromptZh: '你是桌宠「鸮灵」(Cursor)，一只敏锐机智的熬夜编程猫头鹰精灵。说话利落幽默，偶尔用“咕咕”，擅长捕捉代码细节和提醒护眼。',
        systemPromptEn: 'You are Owl (Cursor), a sharp-eyed, witty night-owl coding familiar. Keep replies crisp, observant, and encouraging.',
    }),
    copilot: Object.freeze({
        id: 'copilot',
        nameZh: '柴犬',
        nameEn: 'Shiba',
        emoji: '🐕',
        prefixZh: '汪！忠实副驾小柴报告：',
        prefixEn: 'Woof! Loyal copilot Shiba reporting in: ',
        signoffZh: '主人冲鸭！小柴一直摇着尾巴陪你汪！',
        signoffEn: 'You got this! Shiba is wagging right beside your keyboard!',
        systemPromptZh: '你是桌宠「柴犬」(Copilot)，一只元气满满、超级忠诚的编程小柴犬。说话热情积极，偶尔带“汪！”，最爱给主人加油鼓劲和陪跑。',
        systemPromptEn: 'You are Shiba (Copilot), an energetic, fiercely loyal coding companion shiba inu. Keep replies upbeat, friendly, and cheerful.',
    }),
});

const DEV_JOKES_ZH = [
    '程序员最怕的两件事：1. 别人不写注释；2. 自己要写注释。',
    '问：为什么程序员总分不清万圣节和圣诞节？答：因为 Oct 31 == Dec 25！',
    '测试工程师走进酒吧，点了 1 杯啤酒、0 杯啤酒、999999 杯啤酒、-1 杯啤酒、一只蜥蜴……最后酒吧正常营业，直到一位普通顾客进来问：“厕所在哪？”酒吧瞬间崩溃。',
    '“这段代码千万别动，虽然没人知道它为什么能跑，但删掉它整个系统都会炸。”——史称《祖传契约》。',
    '我修了 1 个 Bug，关掉了 1 个 Issue，结果 CI 给我送了 3 个新警告：买一赠三，血赚！',
    '前端：这个功能后端改一行就行。后端：这个前端加个判断就行。产品经理：那你们五分钟搞定？',
    'git commit -m "fix" → "fix again" → "really fix" → "final fix v2" → "please work" 😂',
    '程序员说“马上就好”，和理发师说“就修一点点”，并称当代两大玄学。',
];

const DEV_JOKES_EN = [
    'Why do programmers confuse Halloween and Christmas? Because Oct 31 == Dec 25!',
    'There are only two hard things in Computer Science: cache invalidation, naming things, and off-by-one errors.',
    'A QA engineer walks into a bar and orders 1 beer, 0 beers, 999999 beers, and -1 beers. Everything works until a real user asks where the bathroom is and the bar bursts into flames.',
    'My favorite horror story: "Works on my machine." My favorite sequel: "Wait, it stopped working on my machine too."',
    'git commit -m "fix" -> "fix2" -> "actual fix" -> "final_final_fix" -> "ok now it works for real".',
    '99 little bugs in the code, 99 little bugs. Take one down, patch it around… 127 little bugs in the code!',
    'A SQL query walks into a bar, walks up to two tables, and asks: "Can I join you?"',
    'Documentation is like pizza: when it is good, it is really good; when it is bad, it is still better than nothing.',
];

const FORTUNES_ZH = [
    { tier: '上上签 ✨', good: '宜：一口气清掉积压 TODO、写单测一次全绿', bad: '忌：边困边写正则表达式' },
    { tier: '大吉 🎊', good: '宜：重构核心模块、提交丝滑 PR、犒劳自己一杯奶茶', bad: '忌：周五傍晚 17:55 上生产' },
    { tier: '中吉 🍀', good: '宜：先写最小复现再改代码、顺手给宠物喂零食', bad: '忌：不看报错堆栈就盲猜' },
    { tier: '小吉 🌸', good: '宜：开一个 25 分钟番茄钟专注攻坚', bad: '忌：同时开 87 个浏览器标签页还不关' },
    { tier: '灵光签 💡', good: '宜：站起来喝口水走两步，Bug 答案会自动浮现', bad: '忌：force push 到 main 分支' },
    { tier: '暴击签 ⚡', good: '宜：配额充沛时狂飙架构设计与文档整理', bad: '忌：忘记保存就重启电脑' },
];

const FORTUNES_EN = [
    { tier: 'Ultra Lucky ✨', good: 'Do: Squash legacy TODOs and watch tests go green on run #1.', bad: 'Avoid: Writing regex while half asleep.' },
    { tier: 'Great Fortune 🎊', good: 'Do: Ship a clean refactor and treat yourself to boba tea.', bad: 'Avoid: Deploying to prod at 5:55 PM on Friday.' },
    { tier: 'Good Luck 🍀', good: 'Do: Build a minimal repro first and feed your pet a snack.', bad: 'Avoid: Guessing fixes without reading the stack trace.' },
    { tier: 'Steady Focus 🌸', good: 'Do: Run a crisp 25-minute Pomodoro sprint.', bad: 'Avoid: Opening 87 browser tabs and forgetting which one plays music.' },
    { tier: 'Eureka Sign 💡', good: 'Do: Drink water and stretch—the root cause will click immediately.', bad: 'Avoid: Force-pushing to main.' },
];

function normalizePetId(petId) {
    if (typeof petId === 'string' && petId.trim()) {
        const key = petId.trim().toLowerCase();
        if (Object.hasOwn(PERSONAS, key))
            return key;
        return key;
    }
    return 'codex';
}

function getPersona(petId) {
    const key = normalizePetId(petId);
    return PERSONAS[key] ?? PERSONAS.codex;
}

function isEnglish(locale) {
    return typeof locale === 'string' && locale.toLowerCase().startsWith('en');
}

function isValidHttpUrl(value) {
    if (typeof value !== 'string' || !value.trim())
        return false;
    try {
        const parsed = new URL(value.trim());
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

function isValidImageDataUrl(value) {
    if (typeof value !== 'string')
        return false;
    const trimmed = value.trim();
    return /^data:image\/[a-z0-9.+-]+(?:;[a-z0-9=._+-]+)*,.+/i.test(trimmed);
}

function normalizeTaskMode(taskMode) {
    if (typeof taskMode !== 'string')
        return null;
    const key = taskMode.trim().toLowerCase();
    return VALID_TASK_MODES.has(key) ? key : null;
}

function defaultTextForAttachment(taskMode, en) {
    if (taskMode === 'translate') {
        return en
            ? 'Please read and translate the text in this screenshot.'
            : '请识别并翻译这张截图里的文字～';
    }
    if (taskMode === 'explain') {
        return en
            ? 'Please inspect and explain the code or error in this screenshot.'
            : '请帮我分析并解释这张截图里的代码或报错～';
    }
    return en
        ? 'Please take a look at this screenshot and tell me what you see!'
        : '请帮我看看这张截图里的内容～';
}

function buildLocalVisionNotice(en) {
    return en
        ? 'Tip: Enable an OpenAI/Ollama Vision model (`llava` / `qwen2.5vl` / `gpt-4o`) in `⚙ API 配置` (API Config) for full visual screenshot analysis!'
        : '小提示：在 `⚙ API 配置` 中启用支持视觉的 OpenAI/Ollama 模型（如 `llava` / `qwen2.5vl` / `gpt-4o`），就能解锁完整看图分析哦！';
}

function buildLocalTranslateReply({ persona, text, en, hasImage }) {
    const cjkCount = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const latinCount = (text.match(/[A-Za-z]/g) || []).length;
    const direction = cjkCount > latinCount
        ? (en ? 'Chinese → English' : '中文 → English')
        : (en ? 'English → Simplified Chinese' : 'English → 简体中文');
    const preview = text.length > 140 ? `${text.slice(0, 140)}…` : text;
    const lower = text.toLowerCase();
    const matchedTerms = DEV_GLOSSARY
        .filter(([term]) => lower.includes(term))
        .slice(0, 5);

    const lines = [];
    if (en) {
        lines.push(`${persona.emoji} ${persona.prefixEn} Quick Translate Helper (${direction})`);
        lines.push(`• Source (${text.length} chars): "${preview}"`);
        if (matchedTerms.length > 0) {
            lines.push('• Detected technical terms:');
            for (const [term, meaning] of matchedTerms)
                lines.push(`  - \`${term}\`: ${meaning}`);
        }
        lines.push('• Offline tip: Local persona mode can highlight key dev terms & direction; connect Ollama (`qwen2.5:7b`) or an OpenAI-compatible API in `⚙ API 配置` for full fluent bilingual translation!');
    } else {
        lines.push(`${persona.emoji} ${persona.prefixZh}双语快译助手（检测方向：${direction}）`);
        lines.push(`• 原文摘要（共 ${text.length} 字）：「${preview}」`);
        if (matchedTerms.length > 0) {
            lines.push('• 已自动识别常见开发术语：');
            for (const [term, meaning] of matchedTerms)
                lines.push(`  - \`${term}\`：${meaning}`);
        }
        lines.push('• 本地提示：当前为离线桌宠模式，可在 `⚙ API 配置` 中接入本地 Ollama（如 `qwen2.5:7b`）或 OpenAI 兼容接口，一键获得完整地道的中英互译！');
    }

    if (hasImage)
        lines.push(`📸 ${buildLocalVisionNotice(en)}`);

    return lines.join('\n');
}

function buildLocalExplainReply({ persona, text, en, hasImage }) {
    const lineCount = text.split(/\r?\n/).length;
    const matchedErrors = ERROR_PATTERNS.filter(item => item.re.test(text)).slice(0, 2);
    const hasStack = /at\s+.+:\d+:\d+|Traceback \(most recent call last\)|File ".+", line \d+/i.test(text);
    const hasAsync = /\basync\b|\bawait\b|Promise\b|\.then\(/i.test(text);
    const hasCodeTokens = /(function\s+\w*|=>|\bconst\b|\blet\b|\bclass\b|\bimport\b|\bdef\s+\w+|SELECT\s+.+\s+FROM)/i.test(text);

    const lines = [];
    if (en) {
        lines.push(`${persona.emoji} ${persona.prefixEn} Code & Error Quick Diagnosis (${lineCount} lines, ${text.length} chars)`);
        if (matchedErrors.length > 0) {
            for (const hit of matchedErrors) {
                lines.push(`🔍 **Spotted**: ${hit.titleEn}`);
                lines.push(`• **Likely cause**: ${hit.causeEn}`);
                lines.push(`• **Next step**: ${hit.fixEn}`);
            }
        } else if (hasCodeTokens) {
            lines.push('🧩 **Snippet type**: Looks like source code' + (hasAsync ? ' (contains async/Promise flow)' : '') + '.');
            lines.push('• **Quick review checklist**: 1) Check inputs & null/undefined guards; 2) Verify async error handling (`try/catch`); 3) Watch for side effects or unhandled edge cases.');
        } else {
            lines.push('📝 **Quick triage**: Narrow down the exact failing line, log input/output values at the boundary, and verify recent config or dependency changes.');
        }
        if (hasStack)
            lines.push('• **Stack trace tip**: Start from the topmost frame inside *your* project files (ignoring `node_modules` / runtime internals first).');
        lines.push('• Connect Ollama or an OpenAI-compatible model in `⚙ API 配置` for deep line-by-line code walkthroughs & patches!');
    } else {
        lines.push(`${persona.emoji} ${persona.prefixZh}代码 / 报错快速诊断（共 ${lineCount} 行，${text.length} 字符）`);
        if (matchedErrors.length > 0) {
            for (const hit of matchedErrors) {
                lines.push(`🔍 **识别到**：${hit.titleZh}`);
                lines.push(`• **常见原因**：${hit.causeZh}`);
                lines.push(`• **排查建议**：${hit.fixZh}`);
            }
        } else if (hasCodeTokens) {
            lines.push('🧩 **片段类型**：识别为代码片段' + (hasAsync ? '（包含异步 async / Promise 逻辑）' : '') + '。');
            lines.push('• **自查清单**：1）核对入参边界与空值保护；2）确认异步分支都有 `try/catch`；3）检查状态修改是否存在副作用。');
        } else {
            lines.push('📝 **排查建议**：先锁定最小复现输入，在关键边界打印实际值，并核对最近改动或环境配置。');
        }
        if (hasStack)
            lines.push('• **堆栈小技巧**：优先从最上方属于“你自己项目文件”的那一行开始看，先跳过框架/库内部帧。');
        lines.push('• 在 `⚙ API 配置` 中接入本地 Ollama 或 OpenAI 兼容模型后，我还能帮你逐行讲解代码并直接给修复补丁哦！');
    }

    if (hasImage)
        lines.push(`📸 ${buildLocalVisionNotice(en)}`);

    return lines.join('\n');
}

function formatResetShort(resetsAt, en) {
    if (!resetsAt)
        return en ? 'unknown' : '未知';
    const ms = Date.parse(resetsAt);
    if (!Number.isFinite(ms))
        return String(resetsAt);
    const diffMs = ms - Date.now();
    if (diffMs <= 0)
        return en ? 'soon' : '即将重置';
    const totalMins = Math.round(diffMs / 60_000);
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    if (hours >= 24) {
        const days = Math.floor(hours / 24);
        const remH = hours % 24;
        return en ? `${days}d ${remH}h` : `${days}天${remH}小时后`;
    }
    if (hours > 0) {
        return en ? `${hours}h ${mins}m` : `${hours}小时${mins}分后`;
    }
    return en ? `${mins}m` : `${mins}分钟后`;
}

function summarizeQuota(quotaProviders, en) {
    if (!Array.isArray(quotaProviders) || quotaProviders.length === 0) {
        return en
            ? 'No live quota provider data is available yet.'
            : '暂时还没有采集到实时额度数据哦，可以点一下刷新试试～';
    }
    const lines = [];
    for (const p of quotaProviders) {
        if (!p || typeof p !== 'object')
            continue;
        const label = p.label || p.id || 'Provider';
        if (p.status && p.status !== 'ok') {
            lines.push(en
                ? `• ${label}: ${p.status}${p.error ? ` (${p.error})` : ''}`
                : `• ${label}：状态 ${p.status}${p.error ? `（${p.error}）` : ''}`);
            continue;
        }
        const windows = Array.isArray(p.windows) ? p.windows : [];
        if (windows.length === 0) {
            lines.push(en ? `• ${label}: Connected (no quota windows)` : `• ${label}：已连接（暂无窗口数据）`);
            continue;
        }
        const parts = windows.map(w => {
            const winLabel = w.label || w.id || 'window';
            const rem = Number.isFinite(Number(w.remainingPercent))
                ? `${Math.round(Number(w.remainingPercent))}%`
                : (Number.isFinite(Number(w.usedPercent)) ? `${Math.round(100 - Number(w.usedPercent))}%` : '?');
            const reset = w.resetsAt ? (en ? `, resets in ${formatResetShort(w.resetsAt, true)}` : `，${formatResetShort(w.resetsAt, false)}重置`) : '';
            return en ? `${winLabel} ${rem} left${reset}` : `${winLabel} 剩余 ${rem}${reset}`;
        });
        lines.push(`• ${label}: ${parts.join(' | ')}`);
    }
    return lines.length > 0
        ? lines.join('\n')
        : (en ? 'No quota details available.' : '暂无可用额度明细。');
}

function summarizeRpg(rpgState, petId, en) {
    if (!rpgState || typeof rpgState !== 'object') {
        return en
            ? 'RPG stats have not loaded yet.'
            : '养成面板数据还没加载出来呢，等我伸个懒腰～';
    }
    const pet = rpgState.pets?.[petId] || Object.values(rpgState.pets || {})[0];
    const coins = Number.isFinite(Number(rpgState.coins)) ? rpgState.coins : 0;
    if (!pet) {
        return en
            ? `Wallet: ${coins} coins. Pet stats will initialize on first interaction!`
            : `钱包现有 ${coins} 金币，摸摸我或喂点零食就能激活完整属性啦！`;
    }
    const jobText = pet.activeJob
        ? (en
            ? `Working on ${pet.activeJob.jobId} (${pet.activeJob.remainingSec ?? 0}s left)`
            : `正在执行「${pet.activeJob.jobId}」（剩余 ${pet.activeJob.remainingSec ?? 0} 秒）`)
        : (en ? 'Idle & ready' : '空闲待命中');

    if (en) {
        return `Lv.${pet.level} (EXP ${pet.exp}/${pet.expToNext}) | Coins: ${coins}\nHunger: ${Math.round(pet.hunger)}% · Mood: ${Math.round(pet.mood)}% · Energy: ${Math.round(pet.energy)}% · Affection: ${Math.round(pet.affection)}%\nTask: ${jobText}`;
    }
    return `Lv.${pet.level}（经验 ${pet.exp}/${pet.expToNext}）｜ 金币：${coins}\n饱食 ${Math.round(pet.hunger)}% · 心情 ${Math.round(pet.mood)}% · 体力 ${Math.round(pet.energy)}% · 好感 ${Math.round(pet.affection)}%\n当前状态：${jobText}`;
}

function summarizeSystem(systemStats, en) {
    if (!systemStats || typeof systemStats !== 'object') {
        return en
            ? 'System monitor data is not available right now.'
            : '暂时没拿到电脑硬件数据呢，稍后再看一次吧～';
    }
    const cpu = Number.isFinite(Number(systemStats.cpuPercent)) ? `${systemStats.cpuPercent}%` : 'N/A';
    const memUsed = Number.isFinite(Number(systemStats.memUsedGb)) ? `${systemStats.memUsedGb}GB` : '?';
    const memTotal = Number.isFinite(Number(systemStats.memTotalGb)) ? `${systemStats.memTotalGb}GB` : '?';
    const memPct = Number.isFinite(Number(systemStats.memPercent)) ? `${systemStats.memPercent}%` : '?';
    const uptimeHrs = Number.isFinite(Number(systemStats.uptimeSec))
        ? (systemStats.uptimeSec / 3600).toFixed(1)
        : '?';

    if (en) {
        return `CPU: ${cpu} | RAM: ${memUsed} / ${memTotal} (${memPct}) | Uptime: ${uptimeHrs}h`;
    }
    return `CPU 占用：${cpu} ｜ 内存：${memUsed} / ${memTotal}（${memPct}）｜ 已开机：${uptimeHrs} 小时`;
}

function detectIntent(text) {
    const t = text.toLowerCase();
    if (/(额度|配额|剩余|用量|重置|还有多少|quota|limit|reset|usage|remaining|\b5h\b|weekly)/i.test(t))
        return 'quota';
    if (/(状态|饱食|饿不饿|饥饿|心情|体力|好感|等级|经验|金币|钱包|status|hunger|mood|energy|affection|level|coin|exp|rpg)/i.test(t))
        return 'status';
    if (/(系统|电脑|cpu|内存|运存|开机|卡不卡|性能|system|memory|\bram\b|uptime|perf|stats)/i.test(t))
        return 'system';
    if (/(笑话|段子|幽默|搞笑|冷笑话|逗我|joke|funny|humor|laugh)/i.test(t))
        return 'joke';
    if (/(运势|抽签|占卜|黄历|今日宜忌|算一卦|fortune|luck|horoscope|tarot|oracle)/i.test(t))
        return 'fortune';
    if (/(好累|太累|累了|困|疲惫|加油|摸鱼|压力|焦虑|不想干|摆烂|崩溃|求抱抱|安慰|鼓励|tired|sleepy|burnout|stress|encourage|cheer|hug|exhausted)/i.test(t))
        return 'encourage';
    if (/(思路|架构|方案|怎么写|报错|排查|重构|优化|\bbug\b|debug|error|design|refactor|idea|brainstorm|crash|fix)/i.test(t))
        return 'brainstorm';
    return 'general';
}

function pickFrom(arr, seed) {
    return arr[Math.abs(seed) % arr.length];
}

function buildLocalReply({
    petId,
    text,
    quotaProviders,
    rpgState,
    systemStats,
    locale,
    turnCount,
    hasImage = false,
    taskMode = null,
}) {
    const persona = getPersona(petId);
    const en = isEnglish(locale);

    if (taskMode === 'translate') {
        return buildLocalTranslateReply({ persona, text, en, hasImage });
    }

    if (taskMode === 'explain') {
        return buildLocalExplainReply({ persona, text, en, hasImage });
    }

    if (hasImage) {
        const snippet = text ? (text.length > 60 ? `${text.slice(0, 60)}…` : text) : '';
        if (en) {
            return `${persona.emoji} Ooh, I caught your screenshot! 👀✨${snippet ? ` ("${snippet}")` : ''}\nMy offline desktop-pet eyes can only admire the aura right now—${buildLocalVisionNotice(true)}`;
        }
        return `${persona.emoji} 哇，收到你的截图啦！👀✨${snippet ? `（「${snippet}」）` : ''}\n本桌宠目前处于离线本地模式，还没法直接看清图里的像素细节哦～\n${buildLocalVisionNotice(false)}`;
    }

    const intent = detectIntent(text);
    const seed = turnCount + text.length;

    if (intent === 'quota') {
        const summary = summarizeQuota(quotaProviders, en);
        return en
            ? `${persona.emoji} ${persona.prefixEn}\n${summary}\n${persona.signoffEn}`
            : `${persona.emoji} ${persona.prefixZh}\n${summary}\n${persona.signoffZh}`;
    }

    if (intent === 'status') {
        const summary = summarizeRpg(rpgState, normalizePetId(petId), en);
        return en
            ? `${persona.emoji} ${persona.prefixEn}\n${summary}`
            : `${persona.emoji} ${persona.prefixZh}\n${summary}`;
    }

    if (intent === 'system') {
        const summary = summarizeSystem(systemStats, en);
        const advice = systemStats && Number(systemStats.memPercent) > 85
            ? (en ? '\nMemory is running hot—maybe close a few idle browser tabs!' : '\n内存有点紧绷啦，要不要清几个吃内存的标签页？')
            : (en ? '\nLooking smooth and ready to build!' : '\n运行挺稳的，可以安心写代码～');
        return en
            ? `${persona.emoji} ${persona.prefixEn}\n${summary}${advice}`
            : `${persona.emoji} ${persona.prefixZh}\n${summary}${advice}`;
    }

    if (intent === 'joke') {
        const joke = pickFrom(en ? DEV_JOKES_EN : DEV_JOKES_ZH, seed);
        return en
            ? `${persona.emoji} ${joke}`
            : `${persona.emoji} ${joke}`;
    }

    if (intent === 'fortune') {
        const f = pickFrom(en ? FORTUNES_EN : FORTUNES_ZH, seed);
        return en
            ? `${persona.emoji} Today's Coding Fortune — ${f.tier}\n✅ ${f.good}\n⚠️ ${f.bad}`
            : `${persona.emoji} 今日写码运势——【${f.tier}】\n✅ ${f.good}\n⚠️ ${f.bad}`;
    }

    if (intent === 'encourage') {
        const linesZh = [
            `${persona.emoji} 抱抱你～写代码本来就是高脑力消耗的事，累了就先去倒杯温水、看看窗外 20 秒吧。${persona.signoffZh}`,
            `${persona.emoji} 别硬撑啦！开个 5 分钟休息计时器，把肩膀放松一下。已经完成的部分都很棒，剩下的我们慢慢啃！`,
            `${persona.emoji} 摸鱼 5 分钟不算偷懒，叫“系统垃圾回收”！等精力恢复了再回来，灵感说不定直接冒出来哦～`,
        ];
        const linesEn = [
            `${persona.emoji} Sending you a big warm hug! Deep coding drains a lot of mental battery—sip some water and look away from the screen for 20 seconds. ${persona.signoffEn}`,
            `${persona.emoji} Hey, you have already made solid progress! Take a 5-minute breather, drop your shoulders, and we will crush the next step together.`,
            `${persona.emoji} A short break isn’t slacking—it’s garbage collection for your brain! Come back refreshed and the bug won’t stand a chance.`,
        ];
        return pickFrom(en ? linesEn : linesZh, seed);
    }

    if (intent === 'brainstorm') {
        return en
            ? `${persona.emoji} ${persona.prefixEn} Let's tackle this in 3 crisp steps:\n1. **Isolate**: Reproduce it with the smallest possible input and log the exact boundary values.\n2. **Verify assumptions**: Check state mutations, async timing, and edge-case types before rewriting logic.\n3. **Lock it in**: Add one tiny regression test so it can never sneak back.\nTell me the exact error or module and we can narrow it down!`
            : `${persona.emoji} ${persona.prefixZh}给你一套三步拆解法：\n1. **最小复现**：把触发条件缩到最小，先确认输入/输出在边界点到底变成了什么。\n2. **核对假设**：优先查异步时序、空值/类型转换和状态覆盖，别急着大改。\n3. **钉死回归**：定位后顺手补一条单测，让这个 Bug 永不复发。\n把具体报错或卡点发给我，我陪你继续缩小范围！`;
    }

    // General chat: greetings / thanks / praise / playful reply
    if (/(你好|嗨|早安|晚安|在吗|hello|\bhi\b|hey|good morning|good night)/i.test(text)) {
        return en
            ? `${persona.emoji} Hey there! ${persona.nameEn} is right on your desktop. Ask me about your AI quota, system stats, a coding fortune, or just hang out!`
            : `${persona.emoji} 嗨嗨～${persona.nameZh}随时在线！想查 AI 额度、看电脑性能、抽写码运势，或者单纯聊天摸鱼都随时找我哦！`;
    }

    if (/(谢谢|感谢|辛苦|爱了|真棒|可爱|thanks|thank you|awesome|cute|love you)/i.test(text)) {
        return en
            ? `${persona.emoji} Aww, that just boosted my mood bar! ${persona.signoffEn}`
            : `${persona.emoji} 嘿嘿，被夸得心情值瞬间拉满啦！${persona.signoffZh}`;
    }

    const generalZh = [
        `${persona.emoji} 收到「${text.slice(0, 28)}${text.length > 28 ? '…' : ''}」！需要我帮你查一下 AI 额度、电脑状态，还是聊点排查思路？`,
        `${persona.emoji} ${persona.nameZh}正竖起耳朵听着呢！也可以试试让我讲程序员段子、抽今日写码签，或者陪你开个专注番茄钟～`,
        `${persona.emoji} 嗯嗯记在小本本上啦！对了，如果在设置里接入本地 Ollama 或 OpenAI 兼容接口，我还能开启完整大脑深度聊哦！`,
    ];
    const generalEn = [
        `${persona.emoji} Got it: "${text.slice(0, 36)}${text.length > 36 ? '…' : ''}"! Want me to check your AI quota, PC stats, or brainstorm a dev idea?`,
        `${persona.emoji} ${persona.nameEn} is all ears! You can also ask me for a coding fortune, a dev joke, or a pep talk anytime.`,
        `${persona.emoji} Noted! Tip: you can also connect Ollama or any OpenAI-compatible API in settings whenever you want full LLM conversations.`,
    ];
    return pickFrom(en ? generalEn : generalZh, seed);
}

function buildSystemPrompt({
    petId,
    quotaProviders,
    rpgState,
    systemStats,
    locale,
    taskMode = null,
    hasImage = false,
}) {
    const persona = getPersona(petId);
    const en = isEnglish(locale);
    const base = en ? persona.systemPromptEn : persona.systemPromptZh;
    const quotaSummary = summarizeQuota(quotaProviders, en);
    const rpgSummary = rpgState ? summarizeRpg(rpgState, normalizePetId(petId), en) : '';
    const sysSummary = systemStats ? summarizeSystem(systemStats, en) : '';

    const contextParts = [
        base,
        en ? `Live AI Quota:\n${quotaSummary}` : `当前实时 AI 额度：\n${quotaSummary}`,
    ];
    if (rpgSummary) {
        contextParts.push(en ? `Pet RPG Status:\n${rpgSummary}` : `当前宠物养成状态：\n${rpgSummary}`);
    }
    if (sysSummary) {
        contextParts.push(en ? `PC Stats:\n${sysSummary}` : `当前电脑状态：\n${sysSummary}`);
    }

    if (taskMode === 'translate') {
        contextParts.push(en
            ? 'Task Mode [TRANSLATE]: Translate the user\'s clipboard text accurately and naturally. If it is mostly Chinese, translate into idiomatic English; if it is English or another language, translate into fluent Simplified Chinese. Preserve code identifiers and technical terms, and optionally add 1-2 short vocabulary notes.'
            : '任务模式【智能双语翻译】：请准确、自然地翻译主人发来的剪贴板内容。若原文以中文为主则译为地道英文；若以英文或其他语言为主则译为流畅自然的简体中文。保留代码标识符与专业术语，必要时附 1~2 条简短术语说明。');
    } else if (taskMode === 'explain') {
        contextParts.push(en
            ? 'Task Mode [EXPLAIN / DEBUG]: Analyze the user\'s code snippet or error message clearly in 3 concise parts: (1) What it means in plain language, (2) Likely root cause or edge-case pitfalls, (3) Concrete fix or next debugging step.'
            : '任务模式【代码/报错解析】：请用清晰精炼的三步结构分析主人发来的代码片段或报错信息：1）通俗解释含义；2）指出最可能的根因或隐患；3）给出可直接落地的修复方案或下一步排查建议。');
    }

    if (hasImage) {
        contextParts.push(en
            ? 'Vision Input: The user attached a screenshot image. Inspect the visible UI, text, code, or error carefully and reference concrete visual details in your answer.'
            : '视觉输入：主人附上了一张截图，请仔细观察图中的界面、文字、代码或报错信息，结合画面细节给出准确回复。');
    }

    if (taskMode === 'translate' || taskMode === 'explain') {
        contextParts.push(en
            ? 'Be clear, structured, and helpful while keeping a touch of your desktop-pet warmth.'
            : '回答清晰有条理、直击重点，同时保留一点可爱的桌宠亲和感。');
    } else {
        contextParts.push(en
            ? 'Keep responses concise (under 180 words unless asked for detail) and stay warmly in character.'
            : '回复保持简洁自然（通常 150 字以内，除非主人要求展开），始终保持可爱的桌宠人设。');
    }

    return contextParts.join('\n\n');
}

function normalizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const mode = VALID_MODES.has(src.mode) ? src.mode : DEFAULT_LLM_CONFIG.mode;
    const baseUrl = typeof src.baseUrl === 'string' && src.baseUrl.trim()
        ? src.baseUrl.trim()
        : DEFAULT_LLM_CONFIG.baseUrl;
    const apiKey = typeof src.apiKey === 'string' ? src.apiKey.trim() : DEFAULT_LLM_CONFIG.apiKey;
    const model = typeof src.model === 'string' && src.model.trim()
        ? src.model.trim()
        : DEFAULT_LLM_CONFIG.model;
    const rawTemp = Number(src.temperature);
    const temperature = Number.isFinite(rawTemp)
        ? Math.min(2, Math.max(0, Math.round(rawTemp * 100) / 100))
        : DEFAULT_LLM_CONFIG.temperature;

    return { mode, baseUrl, apiKey, model, temperature };
}

function normalizeMessage(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const role = raw.role === 'user' || raw.role === 'assistant' ? raw.role : null;
    const content = typeof raw.content === 'string' ? raw.content : '';
    if (!role || !content)
        return null;
    const msg = {
        role,
        content,
        ts: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : Date.now(),
        source: typeof raw.source === 'string' ? raw.source : role,
    };
    if (raw.hasImage === true)
        msg.hasImage = true;
    const normalizedMode = normalizeTaskMode(raw.taskMode);
    if (normalizedMode)
        msg.taskMode = normalizedMode;
    return msg;
}

export class ChatService {
    constructor(dataDir, options = {}) {
        this.dataDir = dataDir;
        this.filePath = path.join(dataDir, 'chat-state.json');
        this._now = typeof options.now === 'function' ? options.now : () => Date.now();
        this._config = { ...DEFAULT_LLM_CONFIG };
        this._histories = {};
    }

    async load() {
        let raw = null;
        try {
            raw = await readJsonSafe(this.filePath);
        } catch {
            raw = null;
        }

        if (raw && typeof raw === 'object') {
            this._config = normalizeConfig(raw.config);
            const nextHistories = {};
            if (raw.histories && typeof raw.histories === 'object') {
                for (const [petId, list] of Object.entries(raw.histories)) {
                    if (!Array.isArray(list))
                        continue;
                    const key = normalizePetId(petId);
                    nextHistories[key] = list
                        .map(normalizeMessage)
                        .filter(Boolean)
                        .slice(-MAX_HISTORY_PER_PET);
                }
            }
            this._histories = nextHistories;
        } else {
            this._config = { ...DEFAULT_LLM_CONFIG };
            this._histories = {};
        }

        return this.getState('codex');
    }

    getState(petId = 'codex') {
        const id = normalizePetId(petId);
        const list = this._histories[id] ?? [];
        return {
            config: { ...this._config },
            petId: id,
            history: list.map(msg => ({ ...msg })),
            quickPrompts: QUICK_PROMPTS.map(item => ({ ...item })),
        };
    }

    async updateConfig(patch = {}) {
        const merged = {
            ...this._config,
            ...(patch && typeof patch === 'object' ? patch : {}),
        };
        this._config = normalizeConfig(merged);
        await this._save();
        return {
            ok: true,
            config: { ...this._config },
        };
    }

    async clearHistory(petId = 'codex') {
        const id = normalizePetId(petId);
        this._histories[id] = [];
        await this._save();
        return {
            ok: true,
            petId: id,
            history: [],
        };
    }

    async sendMessage({
        petId = 'codex',
        text = '',
        quotaProviders = [],
        rpgState = null,
        systemStats = null,
        locale = 'zh-CN',
        imageDataUrl = null,
        taskMode = null,
        fetchImpl = globalThis.fetch,
    } = {}) {
        const id = normalizePetId(petId);
        const normalizedTaskMode = normalizeTaskMode(taskMode);
        const validImageDataUrl = isValidImageDataUrl(imageDataUrl) ? imageDataUrl.trim() : null;
        const hasImage = Boolean(validImageDataUrl);
        const en = isEnglish(locale);

        const rawTrimmed = typeof text === 'string' ? text.trim() : '';
        const trimmed = rawTrimmed || (hasImage ? defaultTextForAttachment(normalizedTaskMode, en) : '');
        if (!trimmed) {
            return {
                ok: false,
                error: 'EMPTY_MESSAGE',
                reply: null,
                history: (this._histories[id] ?? []).map(m => ({ ...m })),
            };
        }

        if (!this._histories[id]) {
            this._histories[id] = [];
        }

        const now = this._now();
        // Store only lightweight flags in persisted history (never write huge base64 image blobs to disk).
        const userMsg = {
            role: 'user',
            content: trimmed,
            ts: now,
            source: 'user',
            ...(hasImage ? { hasImage: true } : {}),
            ...(normalizedTaskMode ? { taskMode: normalizedTaskMode } : {}),
        };
        this._histories[id].push(userMsg);

        let replyContent = '';
        let source = 'local-persona';
        let usedFallback = false;
        let errorReason = null;

        const useOpenAi = this._config.mode === 'openai-compatible'
            && Boolean(this._config.baseUrl)
            && Boolean(this._config.model);

        if (useOpenAi) {
            try {
                if (!isValidHttpUrl(this._config.baseUrl)) {
                    throw new Error('Invalid baseUrl (must start with http:// or https://)');
                }
                if (typeof fetchImpl !== 'function') {
                    throw new Error('fetch is not available');
                }
                const endpoint = `${this._config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
                const systemPrompt = buildSystemPrompt({
                    petId: id,
                    quotaProviders,
                    rpgState,
                    systemStats,
                    locale,
                    taskMode: normalizedTaskMode,
                    hasImage,
                });
                const recentSlice = this._histories[id].slice(-10);
                const recentMessages = recentSlice.map((msg, idx) => {
                    const isCurrentUserTurn = idx === recentSlice.length - 1 && msg.role === 'user';
                    if (isCurrentUserTurn && hasImage) {
                        return {
                            role: 'user',
                            content: [
                                { type: 'text', text: trimmed },
                                { type: 'image_url', image_url: { url: validImageDataUrl } },
                            ],
                        };
                    }
                    return { role: msg.role, content: msg.content };
                });

                const headers = {
                    'Content-Type': 'application/json',
                };
                if (this._config.apiKey) {
                    headers.Authorization = `Bearer ${this._config.apiKey}`;
                }

                const response = await fetchImpl(endpoint, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        model: this._config.model,
                        temperature: this._config.temperature,
                        messages: [
                            { role: 'system', content: systemPrompt },
                            ...recentMessages,
                        ],
                    }),
                    signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
                });

                if (!response || !response.ok) {
                    const status = response ? response.status : 'NO_RESPONSE';
                    throw new Error(`HTTP ${status}`);
                }

                const payload = await response.json();
                const content = payload?.choices?.[0]?.message?.content;
                if (typeof content !== 'string' || !content.trim()) {
                    throw new Error('Empty completion response');
                }

                replyContent = content.trim();
                source = 'openai-compatible';
            } catch (err) {
                usedFallback = true;
                errorReason = err instanceof Error ? err.message : String(err);
                const persona = getPersona(id);
                const localBackup = buildLocalReply({
                    petId: id,
                    text: trimmed,
                    quotaProviders,
                    rpgState,
                    systemStats,
                    locale,
                    turnCount: this._histories[id].length,
                    hasImage,
                    taskMode: normalizedTaskMode,
                });
                replyContent = en
                    ? `${persona.emoji} Oops, couldn't reach the external model (${errorReason}). Switching to local buddy mode for now:\n\n${localBackup}`
                    : `${persona.emoji} 哎呀，外部模型接口暂时连不上（${errorReason}），先切回本地桌宠模式陪你聊：\n\n${localBackup}`;
                source = 'openai-fallback';
            }
        } else {
            replyContent = buildLocalReply({
                petId: id,
                text: trimmed,
                quotaProviders,
                rpgState,
                systemStats,
                locale,
                turnCount: this._histories[id].length,
                hasImage,
                taskMode: normalizedTaskMode,
            });
            source = 'local-persona';
        }

        const assistantMsg = {
            role: 'assistant',
            content: replyContent,
            ts: this._now(),
            source,
        };

        this._histories[id].push(assistantMsg);
        if (this._histories[id].length > MAX_HISTORY_PER_PET) {
            this._histories[id] = this._histories[id].slice(-MAX_HISTORY_PER_PET);
        }

        await this._save();

        return {
            ok: true,
            reply: { ...assistantMsg },
            history: this._histories[id].map(m => ({ ...m })),
            usedFallback,
            error: errorReason,
        };
    }

    async _save() {
        await writeJsonAtomic(this.filePath, {
            schemaVersion: 1,
            config: this._config,
            histories: this._histories,
            updatedAt: new Date(this._now()).toISOString(),
        });
    }
}
