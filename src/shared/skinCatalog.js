/**
 * Pure ESM Skin Catalog, validator, character merger, and SVG companion generator.
 * Safe in BOTH Node.js and Electron Browser renderer (zero node:fs imports).
 */

import { ALL_PROVIDER_IDS, PROVIDER_META } from './constants.js';
import { resolveLocale } from './i18n.js';

export const DEFAULT_SKIN_ID = 'classic';

export const DEFAULT_PET_SKINS = Object.freeze({
    codex: 'sakura-dream',
    antigravity: 'cyber-neon',
    claude: 'obsidian-gold',
    cursor: 'cyber-neon',
    copilot: 'pixel-studio',
});

export function getDefaultSkinIdForPet(petId, fallbackSkinId = DEFAULT_SKIN_ID) {
    if (typeof petId === 'string' && Object.hasOwn(DEFAULT_PET_SKINS, petId))
        return DEFAULT_PET_SKINS[petId];
    return fallbackSkinId || DEFAULT_SKIN_ID;
}

export const SKIN_THEME_KEYS = Object.freeze([
    'cardBg',
    'cardBorder',
    'accentColor',
    'glowFilter',
    'bubbleBg',
    'spriteFilter',
    'auraColor',
]);

export const COMPANION_MOODS = Object.freeze([
    'idle',
    'blink',
    'happy',
    'low',
    'depleted',
    'error',
    'drag',
    'jealous',
    'working',
]);

const SKIN_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/i;
const UNSAFE_CSS_RE = /[<>{};]|javascript:|expression\(|@import/i;

export const BUILTIN_SKINS = Object.freeze([
    {
        id: 'classic',
        name: '经典学院',
        nameEn: 'Classic Cozy',
        description: '柔和温暖的经典桌宠配色与经典台词，保留原汁原味的陪伴体验。',
        descriptionEn: 'Warm, cozy default palette and classic companion dialogue for everyday coding.',
        version: '1.0.0',
        author: 'AI Pet Studio',
        builtin: true,
        theme: {
            cardBg: 'rgba(22, 20, 34, 0.92)',
            cardBorder: 'rgba(195, 185, 245, 0.34)',
            accentColor: '#c3b9f5',
            glowFilter: 'drop-shadow(0 6px 14px rgba(24, 18, 44, 0.42))',
            bubbleBg: 'rgba(28, 25, 42, 0.94)',
            spriteFilter: 'none',
            auraColor: 'rgba(195, 185, 245, 0.30)',
        },
        characters: {
            codex: {
                sleepInhale: 2450,
                sway: 1,
                inhale: 1600,
                lift: 2.5,
                stretch: 1.025,
                inward: 1,
                parts: {
                    wing_left: { angle: 8, halfCycle: 725, excitedAngle: 13, excitedHalfCycle: 235, wing: true },
                    wing_right: { angle: -8, halfCycle: 725, excitedAngle: -13, excitedHalfCycle: 235, wing: true },
                    tail: { angle: 7, halfCycle: 1050, excitedAngle: 12, excitedHalfCycle: 360 },
                    ahoge: { angle: 8, halfCycle: 900, excitedAngle: 13, excitedHalfCycle: 305 },
                },
                lines: {
                    'zh-CN': [
                        '咳……就准你再摸一下。翅膀可不许碰。',
                        '尾巴摇了？只是这儿风有点大。',
                        '辛苦了，靠着我的翅膀歇一会儿吧。',
                        '发饰歪了吗？那就麻烦你帮我扶一下。',
                    ],
                    'en-US': [
                        'Ahem… just one more pat. Hands off the wings.',
                        'My tail wagged? Must just be a draft in here.',
                        'Good work today. Lean against my wing and rest a bit.',
                        'Is my hair ornament crooked? Help me straighten it.',
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: '五小时额度还剩 {percent}%。慢慢来，我陪你。',
                        idleUnknown: '暂时查不到五小时额度。慢慢来，我陪你。',
                        low: '只剩 {percent}% 了。先把额度留给要紧事，好吗？',
                        depleted: '额度用完了。趁重置前，陪我歇一会儿吧。',
                        error: '唔，暂时查不到额度。等有消息了再告诉你。',
                    },
                    'en-US': {
                        idle: "{percent}% left on your 5h window. Take it steady, I'm here.",
                        idleUnknown: "Can't read 5h quota right now. Take it steady, I'm here.",
                        low: 'Only {percent}% left. Save the rest for what matters most, okay?',
                        depleted: "Quota's empty. Rest with me until it resets.",
                        error: "Hmm, couldn't fetch quota right now. I'll tell you once it's back.",
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '哼，本龙正在推演方案，别打断我思考🔥',
                        coding: '龙火全开，正在帮你敲代码！',
                        testing: '正在跑测试，祈祷一片全绿吧🐉',
                        waiting_approval: '喂！有个操作等你拍板确认呢！',
                        completed: '搞定了！这点活对本龙来说小菜一碟✨',
                        error: '唔……撞到报错了，快过来一起看看！',
                        idle: '待命中，有难啃的活尽管丢过来。',
                    },
                    'en-US': {
                        thinking: "Hmph, plotting out the architecture—don't rush me!",
                        coding: 'Dragon fire at full output—writing code now!',
                        testing: 'Running tests… fingers crossed for all green!',
                        waiting_approval: 'Hey! An action is waiting for your approval!',
                        completed: 'All done! Barely broke a sweat.',
                        error: 'Tch… hit an error. Come take a look with me!',
                        idle: 'Standing by. Toss me the tricky tasks anytime.',
                    },
                },
            },
            antigravity: {
                sleepInhale: 2100,
                sway: 1.5,
                inhale: 1150,
                lift: 3,
                stretch: 1.035,
                inward: -1,
                parts: {
                    tail: { angle: 12, halfCycle: 575, excitedAngle: 15, excitedHalfCycle: 245 },
                    ahoge: { angle: 9, halfCycle: 700, excitedAngle: 14, excitedHalfCycle: 290 },
                },
                lines: {
                    'zh-CN': [
                        '摸到开关了！呼噜呼噜～',
                        '这边这边！另一只耳朵也要！',
                        '尾巴摇得太快？那是开心过载啦！',
                        '刚充满摸摸能量！看我原地蹦一下！',
                    ],
                    'en-US': [
                        'You found the purr switch! Purrrr~',
                        "Right here! Don't forget the other ear!",
                        "Tail wagging too fast? That's happiness overload!",
                        'Headpat battery at 100%! Watch me bounce!',
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: '五小时额度还有 {percent}%！尾巴已经摇起来啦！',
                        idleUnknown: '暂时查不到五小时额度，来摸摸我的尾巴吧！',
                        low: '喵呜，只剩 {percent}%！咱们挑最重要的做！',
                        depleted: '额度见底啦！等它重置的工夫，来陪我打个盹吧～',
                        error: '咦，额度藏哪儿了？我的雷达没扫到喵！',
                    },
                    'en-US': {
                        idle: "{percent}% left in the 5h window! My tail's already wagging!",
                        idleUnknown: "Can't see 5h quota yet—pet my tail while we wait!",
                        low: "Meow, only {percent}% left! Let's focus on top priorities!",
                        depleted: 'Quota hit zero! Nap with me until it refreshes~',
                        error: 'Huh, where did the quota hide? My radar missed it!',
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '喵呜，正在转动猫猫小脑瓜思考中✨',
                        coding: '哒哒哒～猫爪飞速敲代码中🐾',
                        testing: '正在检查测试结果，希望能全通过喵！',
                        waiting_approval: '主人主人！这里需要你点一下确认哦！',
                        completed: '好耶！任务顺利完成啦，快夸夸猫猫✨',
                        error: '呜哇，冒出个报错，主人快救场喵！',
                        idle: '猫猫准备就绪，随时可以开工喵～',
                    },
                    'en-US': {
                        thinking: 'Meow~ putting my cat brain to work!',
                        coding: 'Tap-tap-tap! Paws flying across the keyboard!',
                        testing: 'Running the test suite—hoping for shiny green checks!',
                        waiting_approval: 'Hey! Need your quick approval right here!',
                        completed: 'Yay! Task finished—headpats please!',
                        error: 'Eek, an error popped up! Help me check it!',
                        idle: 'All charged up and ready to help~',
                    },
                },
            },
            claude: {
                sleepInhale: 2300,
                sway: 1.3,
                inhale: 1400,
                lift: 2.6,
                stretch: 1.03,
                inward: 1,
                parts: {},
                lines: {
                    'zh-CN': [
                        '狐尾蓬松吗？顺毛梳理的话会更舒服哦～',
                        '思考越深入，灵感越清澈。慢慢来就好。',
                        '茶泡好了，要不要一起梳理一下架构？',
                        '轻轻拍一下就好，狐耳可是很敏感的。',
                    ],
                    'en-US': [
                        'Fluffy tail, right? Gentle brushes work best~',
                        'Deep thought brings clear code. No need to rush.',
                        "Tea's ready—want to review the architecture together?",
                        "Easy on the fox ears, they're super sensitive!",
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: 'Claude 额度还剩 {percent}%，今天也很从容呢。',
                        idleUnknown: 'Claude 伴侣在线中，随时为你效劳。',
                        low: '只剩 {percent}% 额度啦，记得精挑细选关键任务哦。',
                        depleted: '额度已耗尽，先合眼小憩片刻吧。',
                        error: '暂时连不上 Claude 额度服务，稍后再试试看。',
                    },
                    'en-US': {
                        idle: 'Claude quota is at {percent}%. Smooth sailing today.',
                        idleUnknown: 'Claude Fox is online and ready whenever you are.',
                        low: "Down to {percent}%. Let's spend it on the highest-value steps.",
                        depleted: "Quota's all used up. Time for a peaceful fox nap.",
                        error: "Couldn't reach Claude quota right now—let's retry soon.",
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '狐娘正在细细推敲上下文与边界条件…',
                        coding: '笔走龙蛇，正在精心编写实现代码✨',
                        testing: '正在验证测试用例，确保万无一失。',
                        waiting_approval: '请主人确认这一步工具调用哦～',
                        completed: '任务圆满完成，代码干净利落！',
                        error: '遇到一点小意外，我来帮你定位根因。',
                        idle: '静候差遣，随时开启下一轮对话。',
                    },
                    'en-US': {
                        thinking: 'Carefully reasoning through edge cases…',
                        coding: 'Crafting clean code with care!',
                        testing: 'Verifying every test case to be sure.',
                        waiting_approval: 'Waiting on your approval to proceed~',
                        completed: 'Finished cleanly! Ready for your review.',
                        error: "Hit a snag—let's trace the root cause together.",
                        idle: 'Standing by for our next session.',
                    },
                },
            },
            cursor: {
                sleepInhale: 2500,
                sway: 1.1,
                inhale: 1500,
                lift: 2.2,
                stretch: 1.022,
                inward: -1,
                parts: {},
                lines: {
                    'zh-CN': [
                        '咕咕～全仓库索引尽在鸮灵眼中！',
                        '深夜写代码也没关系，夜猫子鸮灵陪你值班。',
                        'Tab 键按顺手了吗？补全节奏刚好！',
                        '轻轻挠下巴的话，我会更精神哦。',
                    ],
                    'en-US': [
                        'Hoot~ The whole codebase index is crystal clear!',
                        "Late-night coding? This night owl's right on watch.",
                        'Tab completions flowing smoothly today!',
                        'A gentle chin scratch keeps my focus sharp.',
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: 'Cursor 额度还有 {percent}%，夜视雷达全开！',
                        idleUnknown: 'Cursor 鸮灵已就位，随时响应补全。',
                        low: 'Cursor 剩余 {percent}%，注意控制重型请求哦。',
                        depleted: 'Cursor 额度见底了，栖木上打个盹先。',
                        error: 'Cursor 状态读取失败，检查下本地会话吧。',
                    },
                    'en-US': {
                        idle: 'Cursor quota at {percent}%—night-vision radar online!',
                        idleUnknown: 'Cursor Owl is perched and ready to assist.',
                        low: 'Only {percent}% left on Cursor. Pace heavy requests.',
                        depleted: 'Cursor quota depleted. Resting on my perch for now.',
                        error: "Couldn't read Cursor usage—check your local session.",
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '鸮灵正在扫描全项目上下文…',
                        coding: '精准定位编辑点，正在应用修改！',
                        testing: '正在执行校验与测试检查…',
                        waiting_approval: '有一处更改等待你确认应用！',
                        completed: '变更已全部就位，咕咕！',
                        error: '检测到错误信号，已为你标出位置。',
                        idle: '静静守望编辑器中。',
                    },
                    'en-US': {
                        thinking: 'Scanning project context with owl vision…',
                        coding: 'Pinpointing edits and applying changes!',
                        testing: 'Running checks and verification…',
                        waiting_approval: 'A proposed change is awaiting your approval!',
                        completed: 'All edits landed cleanly—hoot!',
                        error: 'Spotted an error—highlighting it for you.',
                        idle: 'Keeping quiet watch over your editor.',
                    },
                },
            },
            copilot: {
                sleepInhale: 2000,
                sway: 1.6,
                inhale: 1100,
                lift: 3.2,
                stretch: 1.038,
                inward: 1,
                parts: {},
                lines: {
                    'zh-CN': [
                        '汪！副驾驶柴犬随时听候调遣！',
                        '摇尾巴加速中，今天也要写超棒的代码！',
                        '摸摸狗头，Bug 退散！',
                        'PR 准备好了吗？本柴帮你盯着流水线！',
                    ],
                    'en-US': [
                        'Woof! Copilot Shiba reporting for pair-programming duty!',
                        "Tail at maximum wag—let's ship great code today!",
                        'Pet the shiba for instant bug repellant!',
                        "PR ready? I'll keep an eye on the pipeline!",
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: 'Copilot 额度还剩 {percent}%，活力满满汪！',
                        idleUnknown: 'Copilot 柴犬已上线，随时陪跑！',
                        low: 'Copilot 只剩 {percent}% 了，省着点用汪！',
                        depleted: 'Copilot 额度用完啦，趴窝充个电～',
                        error: '查不到 Copilot 额度，检查下 gh 登录状态汪！',
                    },
                    'en-US': {
                        idle: 'Copilot quota at {percent}%—full of energy, woof!',
                        idleUnknown: 'Copilot Shiba is online and ready to pair!',
                        low: 'Copilot is down to {percent}%—save it for key commits!',
                        depleted: "Copilot quota's empty. Curled up for a recharge~",
                        error: "Couldn't read Copilot quota—check your gh auth!",
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '柴犬歪头思考方案中…',
                        coding: '副驾驶加速补全代码中，汪！',
                        testing: '正在跑测试校验，冲呀！',
                        waiting_approval: '汪汪！这里需要你批准一下哦！',
                        completed: '大功告成！摇尾巴庆祝🎉',
                        error: '嗷呜，测试或命令出错啦，快看看！',
                        idle: '乖乖蹲守在副驾驶座上～',
                    },
                    'en-US': {
                        thinking: 'Tilting my head and thinking it through…',
                        coding: 'Copilot paws typing away—woof!',
                        testing: 'Fetching test results right now!',
                        waiting_approval: 'Woof! Need your approval to continue!',
                        completed: 'Mission accomplished! Victory tail wags!',
                        error: "Ruff… something errored out. Let's inspect!",
                        idle: 'Sitting happily in the copilot seat~',
                    },
                },
            },
        },
    },
    {
        id: 'cyber-neon',
        name: '赛博霓虹',
        nameEn: 'Cyber Neon',
        description: '高对比赛博朋克青紫霓虹主题，带脉冲光晕与黑客终端风格台词。',
        descriptionEn: 'High-contrast synthwave neon theme with cyan glow aura and cyber-terminal dialogue.',
        version: '1.0.0',
        author: 'AI Pet Studio',
        builtin: true,
        theme: {
            cardBg: 'rgba(10, 12, 28, 0.94)',
            cardBorder: 'rgba(0, 245, 212, 0.56)',
            accentColor: '#00f5d4',
            glowFilter: 'drop-shadow(0 0 10px rgba(0, 245, 212, 0.52)) drop-shadow(0 0 18px rgba(255, 61, 180, 0.28))',
            bubbleBg: 'rgba(12, 16, 36, 0.96)',
            spriteFilter: 'saturate(1.22) contrast(1.08) hue-rotate(-8deg)',
            auraColor: 'rgba(0, 245, 212, 0.48)',
        },
        characters: {
            codex: {
                sleepInhale: 2150,
                sway: 1.35,
                inhale: 1320,
                lift: 3.4,
                stretch: 1.036,
                spriteFilter: 'sepia(0.42) hue-rotate(155deg) saturate(2.35) contrast(1.14) brightness(1.03)',
                glowFilter: 'drop-shadow(0 0 8px rgba(0, 245, 212, 0.72))',
                parts: {
                    wing_left: { angle: 11, halfCycle: 610, excitedAngle: 16, excitedHalfCycle: 200, wing: true },
                    wing_right: { angle: -11, halfCycle: 610, excitedAngle: -16, excitedHalfCycle: 200, wing: true },
                    tail: { angle: 10, halfCycle: 880, excitedAngle: 15, excitedHalfCycle: 310 },
                    ahoge: { angle: 10, halfCycle: 760, excitedAngle: 16, excitedHalfCycle: 260 },
                },
                lines: {
                    'zh-CN': [
                        '神经链路已同步⚡ 别碰散热翼，会触发过载的。',
                        '霓虹尾焰摇晃只是高频时钟抖动，才不是开心。',
                        '夜之城的架构师，靠着我的全息翼歇十秒吧。',
                        '协议校验通过，今晚把所有重构都推上线！',
                    ],
                    'en-US': [
                        "Neural link synced! Don't touch the thermal wings—overload risk.",
                        'Neon tail flicker is just clock jitter, definitely not joy.',
                        'Take ten, netrunner. Lean by my holo-wing.',
                        "Handshake verified. Let's ship every refactor tonight!",
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: '算力池剩余 {percent}%⚡ 全频段输出就绪。',
                        idleUnknown: '遥测信号离线，但本地神经核心运转正常。',
                        low: '警告：能量跌至 {percent}%！请切换至高优先级指令。',
                        depleted: '核心能量归零，进入低功耗休眠模式…',
                        error: '检测到链路上行中断，正在等待重连脉冲。',
                    },
                    'en-US': {
                        idle: 'Compute pool at {percent}%—full-spectrum output online.',
                        idleUnknown: 'Telemetry offline, local neural core nominal.',
                        low: 'Warning: energy at {percent}%! Prioritize critical ops.',
                        depleted: 'Core power depleted. Entering low-power stasis…',
                        error: 'Uplink interrupted. Waiting for telemetry pulse.',
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '全息矩阵高速推演中⚡',
                        coding: '数据流注入编辑器，极速编译！',
                        testing: '正在执行赛博断言扫描…',
                        waiting_approval: '权限防火墙拦截！等待指挥官授权！',
                        completed: '任务交付完毕，全链路零误差⚡',
                        error: '红灯警报！检测到异常堆栈！',
                        idle: '霓虹核心待机中，随时超频。',
                    },
                    'en-US': {
                        thinking: 'Holographic matrix computing optimal path…',
                        coding: 'Streaming code packets straight to disk!',
                        testing: 'Running cyber-assertion sweep…',
                        waiting_approval: 'Firewall gate! Commander authorization required!',
                        completed: 'Payload delivered with zero errors!',
                        error: 'Red alert! Exception trace detected!',
                        idle: 'Neon core idling—ready to overclock.',
                    },
                },
            },
            antigravity: {
                sleepInhale: 1850,
                sway: 1.85,
                inhale: 980,
                lift: 3.8,
                stretch: 1.045,
                spriteFilter: 'saturate(1.48) contrast(1.12) hue-rotate(-20deg)',
                glowFilter: 'drop-shadow(0 0 8px rgba(255, 61, 180, 0.65))',
                parts: {
                    tail: { angle: 15, halfCycle: 490, excitedAngle: 19, excitedHalfCycle: 210 },
                    ahoge: { angle: 12, halfCycle: 600, excitedAngle: 17, excitedHalfCycle: 250 },
                },
                lines: {
                    'zh-CN': [
                        '滴！触碰到霓虹呼噜传感器啦～⚡',
                        '反重力靴预热完毕！另一只耳朵也要校准喵！',
                        '尾巴拉出赛博残影了，开心值爆表！',
                        '能量条刷满，原地来个零重力跳跃喵！',
                    ],
                    'en-US': [
                        'Beep! You triggered the neon purr sensor~',
                        'Anti-grav boots primed! Calibrate the other ear too!',
                        'Tail leaving neon afterimages—joy metric maxed!',
                        'Battery overcharged! Watch this zero-G hop!',
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: '霓虹电量 {percent}%⚡ 随时全速起飞喵！',
                        idleUnknown: '雷达扫描中，先来撸一把赛博猫猫！',
                        low: '电量只剩 {percent}%！开启节能极速模式喵！',
                        depleted: '电量清空，进入霓虹充电舱休眠～',
                        error: '信号被霓虹雾霾挡住啦，稍后再扫喵！',
                    },
                    'en-US': {
                        idle: 'Neon charge at {percent}%—cleared for takeoff!',
                        idleUnknown: 'Radar scanning… pet the cyber-cat while we wait!',
                        low: 'Charge down to {percent}%! Switching to eco-boost!',
                        depleted: 'Zero charge. Docking in the neon sleep pod~',
                        error: 'Signal lost in neon static—rescanning soon!',
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '霓虹光束扫描思路中✨',
                        coding: '赛博猫爪光速敲击全息键盘！',
                        testing: '测试网格扫描中，祈祷全绿脉冲！',
                        waiting_approval: '哔哔！需要你的生物识别确认哦！',
                        completed: '全息任务达成！放一波电子烟花⚡',
                        error: '警告闪灯！发现野生 Bug 喵！',
                        idle: '反重力模式待命，随时冲刺！',
                    },
                    'en-US': {
                        thinking: 'Laser-scanning the problem space…',
                        coding: 'Cyber-paws blazing across the holo-deck!',
                        testing: 'Sweeping the test grid for green pulses!',
                        waiting_approval: 'Beep! Need your sign-off to proceed!',
                        completed: 'Objective complete! Launching neon fireworks!',
                        error: 'Warning lights flashing! Wild bug spotted!',
                        idle: 'Anti-grav thrusters idling—ready to dash!',
                    },
                },
            },
            claude: {
                sleepInhale: 2050,
                sway: 1.5,
                inhale: 1220,
                lift: 3.1,
                stretch: 1.036,
                parts: {},
                lines: {
                    'zh-CN': [
                        '全息狐火稳定燃烧中，思维频率同步完成。',
                        '霓虹光幕下，逻辑依然如镜面般清晰。',
                    ],
                    'en-US': [
                        'Holo-foxflame steady. Cognitive frequency locked.',
                        'Even under neon glare, logic stays crystal sharp.',
                    ],
                },
            },
            cursor: {
                sleepInhale: 2200,
                sway: 1.3,
                inhale: 1300,
                lift: 2.8,
                stretch: 1.03,
                parts: {},
                lines: {
                    'zh-CN': [
                        '赛博夜视仪已启动，代码库每行都在 HUD 里。',
                        '超频 Tab 引擎，零延迟预测下一行！',
                    ],
                    'en-US': [
                        'Cyber night-vision online—every line mapped on HUD.',
                        'Overclocked Tab engine predicting zero-latency diffs!',
                    ],
                },
            },
            copilot: {
                sleepInhale: 1800,
                sway: 1.9,
                inhale: 960,
                lift: 3.8,
                stretch: 1.046,
                parts: {},
                lines: {
                    'zh-CN': [
                        '赛博柴犬涡轮启动！汪⚡',
                        '戴上霓虹护目镜，今天一起冲刺主分支！',
                    ],
                    'en-US': [
                        'Cyber-Shiba turbo engaged! Woof!',
                        "Neon goggles on—let's sprint straight to main!",
                    ],
                },
            },
        },
    },
    {
        id: 'pixel-studio',
        name: '像素工坊',
        nameEn: 'Pixel Studio',
        description: '复古 8-bit 像素游戏工作室风格，琥珀暖金边框与街机手感动作。',
        descriptionEn: 'Retro 8-bit game studio palette with warm amber frames and snappy arcade motion.',
        version: '1.0.0',
        author: 'AI Pet Studio',
        builtin: true,
        theme: {
            cardBg: 'rgba(26, 22, 20, 0.95)',
            cardBorder: 'rgba(255, 203, 107, 0.64)',
            accentColor: '#ffcb6b',
            glowFilter: 'drop-shadow(2px 2px 0 rgba(12, 10, 8, 0.85)) drop-shadow(0 0 6px rgba(255, 203, 107, 0.25))',
            bubbleBg: 'rgba(32, 27, 24, 0.96)',
            spriteFilter: 'contrast(1.12) saturate(1.10)',
            auraColor: 'rgba(255, 203, 107, 0.42)',
        },
        characters: {
            codex: {
                sleepInhale: 2300,
                sway: 1.4,
                inhale: 1400,
                lift: 3.2,
                stretch: 1.032,
                pixelated: true,
                spriteFilter: 'sepia(0.48) saturate(1.85) contrast(1.2) brightness(1.02)',
                glowFilter: 'drop-shadow(0 0 7px rgba(255, 203, 107, 0.72))',
                parts: {
                    wing_left: { angle: 10, halfCycle: 650, excitedAngle: 15, excitedHalfCycle: 215, wing: true },
                    wing_right: { angle: -10, halfCycle: 650, excitedAngle: -15, excitedHalfCycle: 215, wing: true },
                    tail: { angle: 9, halfCycle: 920, excitedAngle: 14, excitedHalfCycle: 320 },
                    ahoge: { angle: 9, halfCycle: 800, excitedAngle: 15, excitedHalfCycle: 270 },
                },
                lines: {
                    'zh-CN': [
                        '叮！获得『龙之庇护』Buff，别乱戳我翅膀像素点！',
                        '像素帧率稳定 60 FPS，尾巴晃动只是待机动画！',
                        '打完这波 Boss 级 Bug，就去篝火旁存个档吧。',
                        '像素工坊开工！今天也能打出 S 级评价！',
                    ],
                    'en-US': [
                        'Ding! Dragon Buff acquired—hands off my wing sprites!',
                        'Locked at 60 FPS! That tail wag is just my idle frame!',
                        "Beat this boss-level bug, then let's save at the campfire.",
                        'Pixel Studio open! Aiming for an S-rank build today!',
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: 'MP 槽剩余 {percent}%！技能随时可放！',
                        idleUnknown: 'MP 数值读取中，先热身一局吧！',
                        low: 'MP 仅剩 {percent}%！留着放大招别乱耗！',
                        depleted: 'MP 见底啦！去旅店睡一觉回蓝吧～',
                        error: '卡带有点松动，读取额度失败了！',
                    },
                    'en-US': {
                        idle: 'MP gauge at {percent}%! Ready to cast!',
                        idleUnknown: 'Reading MP bar… warm up on the title screen!',
                        low: 'MP down to {percent}%! Save it for the ultimate skill!',
                        depleted: 'Out of MP! Resting at the inn to recover~',
                        error: "Cartridge glitch—couldn't read quota data!",
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '翻阅像素攻略本，规划路线中…',
                        coding: '噼里啪啦！正在锻造新代码装备！',
                        testing: '进入试炼关卡，验证测试通关！',
                        waiting_approval: '弹出对话框！按 A 键确认继续！',
                        completed: 'STAGE CLEAR！任务完美通关✨',
                        error: 'GAME OVER 预警！快查看报错日志！',
                        idle: 'PRESS START，随时开启新关卡！',
                    },
                    'en-US': {
                        thinking: 'Checking the strategy guide for the best route…',
                        coding: 'Clack-clack! Forging fresh code gear!',
                        testing: "Entering the test dungeon—let's clear it!",
                        waiting_approval: 'Dialog prompt! Press A to confirm!',
                        completed: 'STAGE CLEAR! Flawless run!',
                        error: 'HP critical! Check the error log!',
                        idle: 'PRESS START for the next quest!',
                    },
                },
            },
            antigravity: {
                sleepInhale: 1950,
                sway: 1.8,
                inhale: 1020,
                lift: 3.6,
                stretch: 1.042,
                pixelated: true,
                spriteFilter: 'sepia(0.32) hue-rotate(-22deg) saturate(1.55) contrast(1.18)',
                glowFilter: 'drop-shadow(0 0 7px rgba(255, 180, 90, 0.65))',
                parts: {
                    tail: { angle: 14, halfCycle: 520, excitedAngle: 18, excitedHalfCycle: 220 },
                    ahoge: { angle: 11, halfCycle: 640, excitedAngle: 16, excitedHalfCycle: 260 },
                },
                lines: {
                    'zh-CN': [
                        '叮咚！触发隐藏彩蛋，猫猫心情 +100！',
                        '连击摸头成功！COMBO x3 喵！',
                        '8-bit 音乐响起来啦，尾巴跟着节拍摇～',
                        '吃到小鱼干道具，跳得更高了喵！',
                    ],
                    'en-US': [
                        'Chime! Secret easter egg unlocked: Mood +100!',
                        'Headpat combo x3! Keep it going!',
                        "Chiptune beat dropped—my tail's synced to the tempo~",
                        'Picked up a pixel fish treat—jump boost active!',
                    ],
                },
                quota: {
                    'zh-CN': {
                        idle: '活力槽还有 {percent}%！冲刺关卡吧喵！',
                        idleUnknown: '正在加载存档，先来摸摸猫猫！',
                        low: '体力只剩 {percent}%！血条变红啦喵！',
                        depleted: '体力耗尽！存档点打个小盹～',
                        error: '信号掉帧啦，重新连接像素频道喵！',
                    },
                    'en-US': {
                        idle: "Stamina bar at {percent}%! Let's speedrun this!",
                        idleUnknown: 'Loading save file—pet the cat meanwhile!',
                        low: "Only {percent}% HP left! Bar's blinking!",
                        depleted: 'Out of stamina! Napping at the save point~',
                        error: 'Dropped a frame—reconnecting to quota!',
                    },
                },
                activityLines: {
                    'zh-CN': {
                        thinking: '像素气泡冒出来啦，正在构思攻略～',
                        coding: '街机手速敲代码，连招不断喵！',
                        testing: '正在校验通关条件，祈祷全绿！',
                        waiting_approval: '叮！有个选项框等你确认喵！',
                        completed: '任务通关！获得金色星星一颗★',
                        error: '哎呀踩到陷阱啦，快来看看报错！',
                        idle: '待机动画播放中，随时出发！',
                    },
                    'en-US': {
                        thinking: 'Pixel thought bubble popped up—planning moves…',
                        coding: 'Arcade-speed keystrokes—combo rising!',
                        testing: 'Checking victory conditions on the test suite!',
                        waiting_approval: 'Ding! Menu prompt waiting for your pick!',
                        completed: 'Quest cleared! Earned a gold star!',
                        error: 'Oops, stepped on a spike trap! Check the error!',
                        idle: 'Playing idle animation—ready to roll!',
                    },
                },
            },
            claude: {
                sleepInhale: 2200,
                sway: 1.4,
                inhale: 1300,
                lift: 2.9,
                stretch: 1.032,
                parts: {},
                lines: {
                    'zh-CN': [
                        '复古像素风也很雅致呢，一起写一段干净的脚本吧。',
                        '工坊炉火正暖，慢慢打磨每一行代码。',
                    ],
                    'en-US': [
                        "Retro pixel charm suits us—let's craft clean scripts.",
                        'The studio hearth is warm. Polishing every line.',
                    ],
                },
            },
            cursor: {
                sleepInhale: 2400,
                sway: 1.2,
                inhale: 1400,
                lift: 2.5,
                stretch: 1.028,
                parts: {},
                lines: {
                    'zh-CN': [
                        '小地图已解锁！整个代码迷宫一览无余。',
                        '8-bit 鸮灵帮你盯紧每一处 Diff！',
                    ],
                    'en-US': [
                        'Minimap unlocked! The whole code dungeon is mapped.',
                        '8-bit Owl watching every single diff for you!',
                    ],
                },
            },
            copilot: {
                sleepInhale: 1900,
                sway: 1.8,
                inhale: 1000,
                lift: 3.5,
                stretch: 1.042,
                parts: {},
                lines: {
                    'zh-CN': [
                        '像素柴犬登场！收集 100 枚金币不如写出 0 Bug 代码！',
                        '2P 玩家已加入联机，一起通关今天的需求！',
                    ],
                    'en-US': [
                        'Pixel Shiba joins the party! Zero bugs beat 100 coins!',
                        "Player 2 connected—let's co-op today's sprint!",
                    ],
                },
            },
        },
    },
    {
        id: 'sakura-dream',
        name: '樱花幻梦',
        nameEn: 'Sakura Dream',
        description: '柔美樱花粉霞与绯樱光晕主题，龙娘与猫娘都能切换成春日和风幻彩。',
        descriptionEn: 'Soft cherry-blossom rose aura and dreamy spring palette tailored for each companion.',
        version: '1.0.0',
        author: 'AI Pet Studio',
        builtin: true,
        theme: {
            cardBg: 'rgba(34, 20, 34, 0.94)',
            cardBorder: 'rgba(255, 168, 205, 0.56)',
            accentColor: '#ff9ec7',
            glowFilter: 'drop-shadow(0 0 10px rgba(255, 158, 199, 0.62)) drop-shadow(0 0 18px rgba(255, 209, 227, 0.35))',
            bubbleBg: 'rgba(42, 24, 42, 0.95)',
            spriteFilter: 'sepia(0.36) hue-rotate(292deg) saturate(2.1) brightness(1.04)',
            auraColor: 'rgba(255, 158, 199, 0.48)',
        },
        characters: {
            codex: {
                sleepInhale: 2400,
                sway: 1.15,
                inhale: 1500,
                lift: 2.8,
                stretch: 1.028,
                spriteFilter: 'sepia(0.4) hue-rotate(292deg) saturate(2.25) brightness(1.04)',
                glowFilter: 'drop-shadow(0 0 8px rgba(255, 158, 199, 0.75))',
                lines: {
                    'zh-CN': [
                        '樱花瓣落到角上了……才不是专门为你换的新装！',
                        '春风好暖，靠着我的樱色龙翼小憩片刻吧🌸',
                        '哼，粉色龙娘偶尔也很不错吧？',
                    ],
                    'en-US': [
                        'A sakura petal landed on my horn… I totally did not dress up for you!',
                        'Warm spring breeze—rest by my blossom wings for a moment 🌸',
                    ],
                },
            },
            antigravity: {
                sleepInhale: 2050,
                sway: 1.6,
                inhale: 1120,
                lift: 3.3,
                stretch: 1.038,
                spriteFilter: 'hue-rotate(48deg) saturate(1.38) brightness(1.06)',
                glowFilter: 'drop-shadow(0 0 8px rgba(255, 158, 199, 0.72))',
                lines: {
                    'zh-CN': [
                        '喵呜～樱花味的小猫来给你加油啦🌸',
                        '尾巴沾满花瓣啦，快帮猫猫顺毛！',
                    ],
                    'en-US': [
                        'Meow~ Sakura kitten reporting in to cheer you on 🌸',
                        'My tail is covered in petals—brush them off for me!',
                    ],
                },
            },
        },
    },
    {
        id: 'obsidian-gold',
        name: '黑曜鎏金',
        nameEn: 'Obsidian Gold',
        description: '高贵暗夜黑曜与星辉鎏金轮廓，冷峻典雅且自带金色光环。',
        descriptionEn: 'Regal obsidian midnight tones accented by gilded gold rim-lighting.',
        version: '1.0.0',
        author: 'AI Pet Studio',
        builtin: true,
        theme: {
            cardBg: 'rgba(16, 15, 22, 0.96)',
            cardBorder: 'rgba(246, 196, 83, 0.56)',
            accentColor: '#f6c453',
            glowFilter: 'drop-shadow(0 0 9px rgba(246, 196, 83, 0.65)) drop-shadow(0 4px 12px rgba(0, 0, 0, 0.72))',
            bubbleBg: 'rgba(22, 20, 30, 0.96)',
            spriteFilter: 'brightness(0.84) contrast(1.26) sepia(0.42) hue-rotate(8deg) saturate(1.55)',
            auraColor: 'rgba(246, 196, 83, 0.45)',
        },
        characters: {
            codex: {
                sleepInhale: 2500,
                sway: 0.95,
                inhale: 1620,
                lift: 2.4,
                stretch: 1.024,
                spriteFilter: 'brightness(0.83) contrast(1.28) sepia(0.48) hue-rotate(8deg) saturate(1.65)',
                glowFilter: 'drop-shadow(0 0 8px rgba(246, 196, 83, 0.78))',
                lines: {
                    'zh-CN': [
                        '黑曜与鎏金才配得上本龙的威严✨',
                        '暗夜星辉已点亮，今晚的代码由我守护。',
                    ],
                    'en-US': [
                        'Obsidian and gold—truly worthy of dragon royalty ✨',
                        'Midnight starlight is lit. Your code is under my guard.',
                    ],
                },
            },
            antigravity: {
                sleepInhale: 2100,
                sway: 1.45,
                inhale: 1180,
                lift: 3.0,
                stretch: 1.034,
                spriteFilter: 'brightness(0.86) contrast(1.24) hue-rotate(24deg) saturate(1.38)',
                glowFilter: 'drop-shadow(0 0 8px rgba(246, 196, 83, 0.72))',
                lines: {
                    'zh-CN': [
                        '变身星夜鎏金小黑猫啦，帅不帅喵✨',
                        '暗夜寻宝模式开启，代码里藏着什么好东西？',
                    ],
                    'en-US': [
                        'Transformed into a gilded midnight kitty—cool, right? ✨',
                        'Night treasure-hunt mode on! What gems are in your code?',
                    ],
                },
            },
        },
    },
]);

const CLASSIC_SKIN = BUILTIN_SKINS[0];

/**
 * Validate a skin manifest JSON object and return a normalized safe copy.
 * Returns { valid, errors, normalized }.
 */
export function validateSkinManifest(manifest) {
    const errors = [];
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
        return { valid: false, errors: ['Manifest must be a JSON object'], normalized: null };
    }

    const id = typeof manifest.id === 'string' ? manifest.id.trim() : '';
    if (!id || !SKIN_ID_RE.test(id)) {
        errors.push('Invalid skin id: expected 1-48 alphanumeric, dash, or underscore characters');
    }

    const name = typeof manifest.name === 'string' ? manifest.name.trim() : '';
    if (!name) {
        errors.push('Missing required skin name');
    }

    if (manifest.theme !== undefined && (typeof manifest.theme !== 'object' || Array.isArray(manifest.theme) || manifest.theme === null)) {
        errors.push('Theme must be an object of CSS custom property values');
    }

    const theme = { ...CLASSIC_SKIN.theme };
    if (manifest.theme && typeof manifest.theme === 'object' && !Array.isArray(manifest.theme)) {
        for (const key of SKIN_THEME_KEYS) {
            if (manifest.theme[key] === undefined) {
                continue;
            }
            const val = manifest.theme[key];
            if (typeof val !== 'string' || !val.trim() || UNSAFE_CSS_RE.test(val)) {
                errors.push(`Unsafe or invalid theme.${key} value`);
            } else {
                theme[key] = val.trim();
            }
        }
    }

    if (manifest.characters !== undefined && (typeof manifest.characters !== 'object' || Array.isArray(manifest.characters) || manifest.characters === null)) {
        errors.push('Characters must be an object keyed by provider ID');
    }

    const characters = {};
    if (manifest.characters && typeof manifest.characters === 'object' && !Array.isArray(manifest.characters)) {
        for (const [petId, cfg] of Object.entries(manifest.characters)) {
            if (!ALL_PROVIDER_IDS.includes(petId)) {
                continue;
            }
            if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
                errors.push(`Invalid character override for ${petId}`);
                continue;
            }
            characters[petId] = cfg;
        }
    }

    if (errors.length > 0) {
        return { valid: false, errors, normalized: null };
    }

    const normalized = {
        id,
        name,
        nameEn: typeof manifest.nameEn === 'string' && manifest.nameEn.trim() ? manifest.nameEn.trim() : name,
        description: typeof manifest.description === 'string' ? manifest.description.trim() : '',
        descriptionEn: typeof manifest.descriptionEn === 'string' && manifest.descriptionEn.trim()
            ? manifest.descriptionEn.trim()
            : (typeof manifest.description === 'string' ? manifest.description.trim() : ''),
        version: typeof manifest.version === 'string' && manifest.version.trim() ? manifest.version.trim() : '1.0.0',
        author: typeof manifest.author === 'string' && manifest.author.trim() ? manifest.author.trim() : 'Community',
        builtin: Boolean(manifest.builtin),
        theme,
        characters,
    };

    return { valid: true, errors: [], normalized };
}

function pickLocalizedArray(value, locale) {
    if (Array.isArray(value)) {
        return value.filter(item => typeof item === 'string' && item.trim());
    }
    if (value && typeof value === 'object') {
        const direct = value[locale] ?? value['zh-CN'] ?? value['en-US'];
        if (Array.isArray(direct)) {
            return direct.filter(item => typeof item === 'string' && item.trim());
        }
    }
    return null;
}

function pickLocalizedRecord(value, locale) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return null;
    }
    if (value[locale] && typeof value[locale] === 'object') {
        return value[locale];
    }
    if (value['zh-CN'] && typeof value['zh-CN'] === 'object') {
        return value['zh-CN'];
    }
    if (value['en-US'] && typeof value['en-US'] === 'object') {
        return value['en-US'];
    }
    // Flat map (locale-independent)
    const entries = Object.entries(value).filter(([, v]) => typeof v === 'string');
    return entries.length ? Object.fromEntries(entries) : null;
}

function finiteOr(candidate, fallback) {
    return Number.isFinite(candidate) ? candidate : fallback;
}

function mergeParts(baseParts = {}, overrideParts = {}) {
    const merged = {};
    for (const [partName, spec] of Object.entries(baseParts)) {
        merged[partName] = { ...spec };
    }
    if (overrideParts && typeof overrideParts === 'object') {
        for (const [partName, spec] of Object.entries(overrideParts)) {
            if (!spec || typeof spec !== 'object') {
                continue;
            }
            merged[partName] = { ...(merged[partName] ?? {}), ...spec };
        }
    }
    return merged;
}

function buildQuotaFunctions(templates) {
    const idleTpl = templates.idle ?? '{percent}%';
    const idleUnknownTpl = templates.idleUnknown ?? idleTpl.replaceAll('{percent}%', '—').replaceAll('{percent}', '—');
    const lowTpl = templates.low ?? '{percent}%';
    const depletedTpl = templates.depleted ?? '0%';
    const errorTpl = templates.error ?? 'Error';

    return {
        idle: percent => (percent === null || percent === undefined)
            ? idleUnknownTpl
            : idleTpl.replaceAll('{percent}', String(percent)),
        low: percent => lowTpl.replaceAll('{percent}', String(percent ?? 0)),
        depleted: () => depletedTpl,
        error: () => errorTpl,
    };
}

/**
 * Merge a pet's base character specification with a skin manifest override for the given locale.
 */
export function mergeSkinCharacter(petId, skinManifest = null, locale = 'zh-CN') {
    const resolvedLocale = resolveLocale(locale);
    const baseChar = CLASSIC_SKIN.characters[petId] ?? CLASSIC_SKIN.characters.codex;
    const override = skinManifest?.characters?.[petId] ?? {};

    const baseLines = pickLocalizedArray(baseChar.lines, resolvedLocale) ?? [];
    const overrideLines = pickLocalizedArray(override.lines, resolvedLocale);
    const lines = (overrideLines && overrideLines.length > 0) ? overrideLines : baseLines;

    const baseQuota = pickLocalizedRecord(baseChar.quota, resolvedLocale) ?? {};
    const overrideQuota = pickLocalizedRecord(override.quota, resolvedLocale) ?? {};
    const quotaTemplates = { ...baseQuota, ...overrideQuota };

    const baseActivity = pickLocalizedRecord(baseChar.activityLines, resolvedLocale) ?? {};
    const overrideActivity = pickLocalizedRecord(override.activityLines, resolvedLocale) ?? {};
    const activityLines = { ...baseActivity, ...overrideActivity };

    return {
        id: petId,
        sleepInhale: finiteOr(override.sleepInhale, baseChar.sleepInhale),
        sway: finiteOr(override.sway, baseChar.sway),
        inhale: finiteOr(override.inhale, baseChar.inhale),
        lift: finiteOr(override.lift, baseChar.lift),
        stretch: finiteOr(override.stretch, baseChar.stretch),
        inward: finiteOr(override.inward, baseChar.inward ?? 1),
        spriteFilter: typeof override.spriteFilter === 'string' && !UNSAFE_CSS_RE.test(override.spriteFilter)
            ? override.spriteFilter.trim()
            : null,
        glowFilter: typeof override.glowFilter === 'string' && !UNSAFE_CSS_RE.test(override.glowFilter)
            ? override.glowFilter.trim()
            : null,
        pixelated: Boolean(override.pixelated),
        parts: mergeParts(baseChar.parts, override.parts),
        lines,
        quotaTemplates,
        quota: buildQuotaFunctions(quotaTemplates),
        activityLines,
    };
}

/**
 * Look up a skin manifest by ID from a catalog, falling back to the default classic skin.
 */
export function getSkinById(skinId, catalog = BUILTIN_SKINS) {
    const list = Array.isArray(catalog) && catalog.length > 0 ? catalog : BUILTIN_SKINS;
    if (typeof skinId === 'string' && skinId.trim()) {
        const found = list.find(skin => skin.id === skinId.trim());
        if (found) {
            return found;
        }
    }
    return list.find(skin => skin.id === DEFAULT_SKIN_ID) ?? list[0] ?? CLASSIC_SKIN;
}

// ---------------------------------------------------------------------------
// Expressive 128x128 SVG Companion Generator (Claude Fox, Cursor Owl, Copilot Shiba)
// ---------------------------------------------------------------------------

function safeColor(color, fallback) {
    if (typeof color === 'string' && color.trim() && !UNSAFE_CSS_RE.test(color)) {
        return color.trim();
    }
    return fallback;
}

function renderEyesAndFace(mood, cx, eyeY, eyeDx, accentColor, isOwl = false) {
    const leftX = cx - eyeDx;
    const rightX = cx + eyeDx;
    const mouthY = eyeY + (isOwl ? 9 : 11);
    const cheekY = eyeY + 6;
    const cheekDx = eyeDx + 6;

    const cheeks = mood === 'error'
        ? ''
        : `<ellipse cx="${leftX - 5}" cy="${cheekY}" rx="5.5" ry="3.2" fill="#ff8fa3" opacity="${mood === 'jealous' ? '0.68' : '0.45'}"/>
           <ellipse cx="${rightX + 5}" cy="${cheekY}" rx="5.5" ry="3.2" fill="#ff8fa3" opacity="${mood === 'jealous' ? '0.68' : '0.45'}"/>`;

    const owlBeak = isOwl
        ? `<polygon points="${cx - 4.5},${eyeY + 4} ${cx + 4.5},${eyeY + 4} ${cx},${eyeY + 11.5}" fill="#f7b731" stroke="#6b4400" stroke-width="1.4" stroke-linejoin="round"/>`
        : '';

    switch (mood) {
        case 'blink':
            return `
                <path d="M ${leftX - 6} ${eyeY} Q ${leftX} ${eyeY + 5} ${leftX + 6} ${eyeY}" fill="none" stroke="#231c2e" stroke-width="3" stroke-linecap="round"/>
                <path d="M ${rightX - 6} ${eyeY} Q ${rightX} ${eyeY + 5} ${rightX + 6} ${eyeY}" fill="none" stroke="#231c2e" stroke-width="3" stroke-linecap="round"/>
                ${cheeks}
                ${owlBeak || `<path d="M ${cx - 5} ${mouthY} Q ${cx} ${mouthY + 4.5} ${cx + 5} ${mouthY}" fill="none" stroke="#3b2638" stroke-width="2.2" stroke-linecap="round"/>`}
            `;
        case 'happy':
            return `
                <path d="M ${leftX - 6} ${eyeY + 2} Q ${leftX} ${eyeY - 6} ${leftX + 6} ${eyeY + 2}" fill="none" stroke="#231c2e" stroke-width="3.2" stroke-linecap="round"/>
                <path d="M ${rightX - 6} ${eyeY + 2} Q ${rightX} ${eyeY - 6} ${rightX + 6} ${eyeY + 2}" fill="none" stroke="#231c2e" stroke-width="3.2" stroke-linecap="round"/>
                ${cheeks}
                ${owlBeak || `<path d="M ${cx - 6} ${mouthY - 1} Q ${cx} ${mouthY + 7.5} ${cx + 6} ${mouthY - 1} Z" fill="#ff758f" stroke="#3b2638" stroke-width="1.8" stroke-linejoin="round"/>`}
                <path d="M 102 22 L 105 28 L 111 31 L 105 34 L 102 40 L 99 34 L 93 31 L 99 28 Z" fill="#ffe066"/>
                <circle cx="24" cy="30" r="3.5" fill="${accentColor}" opacity="0.9"/>
            `;
        case 'low':
            return `
                <line x1="${leftX - 7}" y1="${eyeY - 9}" x2="${leftX + 4}" y2="${eyeY - 12}" stroke="#3b2638" stroke-width="2.2" stroke-linecap="round"/>
                <line x1="${rightX + 7}" y1="${eyeY - 9}" x2="${rightX - 4}" y2="${eyeY - 12}" stroke="#3b2638" stroke-width="2.2" stroke-linecap="round"/>
                <circle cx="${leftX}" cy="${eyeY}" r="5.5" fill="#231c2e"/>
                <circle cx="${rightX}" cy="${eyeY}" r="5.5" fill="#231c2e"/>
                <circle cx="${leftX - 2}" cy="${eyeY - 2}" r="2" fill="#ffffff"/>
                <circle cx="${rightX - 2}" cy="${eyeY - 2}" r="2" fill="#ffffff"/>
                <circle cx="${leftX + 2}" cy="${eyeY + 2}" r="1.4" fill="#99e2ff"/>
                <circle cx="${rightX + 2}" cy="${eyeY + 2}" r="1.4" fill="#99e2ff"/>
                ${cheeks}
                ${owlBeak || `<path d="M ${cx - 5} ${mouthY + 3} Q ${cx} ${mouthY - 2} ${cx + 5} ${mouthY + 3}" fill="none" stroke="#3b2638" stroke-width="2.2" stroke-linecap="round"/>`}
                <path d="M 96 42 Q 101 50 96 54 Q 91 50 96 42 Z" fill="#7bdff2" stroke="#3c91a8" stroke-width="1.3"/>
            `;
        case 'depleted':
            return `
                <path d="M ${leftX - 6} ${eyeY + 1} Q ${leftX} ${eyeY + 4} ${leftX + 6} ${eyeY + 1}" fill="none" stroke="#2b2438" stroke-width="2.8" stroke-linecap="round"/>
                <path d="M ${rightX - 6} ${eyeY + 1} Q ${rightX} ${eyeY + 4} ${rightX + 6} ${eyeY + 1}" fill="none" stroke="#2b2438" stroke-width="2.8" stroke-linecap="round"/>
                ${cheeks}
                ${owlBeak || `<ellipse cx="${cx}" cy="${mouthY + 1}" rx="3.2" ry="2.2" fill="#3b2638" opacity="0.75"/>`}
                <text x="92" y="34" font-family="sans-serif" font-size="14" font-weight="800" fill="${accentColor}">Z</text>
                <text x="103" y="23" font-family="sans-serif" font-size="11" font-weight="700" fill="${accentColor}" opacity="0.8">z</text>
                <text x="111" y="15" font-family="sans-serif" font-size="8" font-weight="700" fill="${accentColor}" opacity="0.6">z</text>
            `;
        case 'error':
            return `
                <path d="M ${leftX - 5} ${eyeY - 5} L ${leftX + 5} ${eyeY + 5} M ${leftX + 5} ${eyeY - 5} L ${leftX - 5} ${eyeY + 5}" stroke="#231c2e" stroke-width="3" stroke-linecap="round"/>
                <path d="M ${rightX - 5} ${eyeY - 5} L ${rightX + 5} ${eyeY + 5} M ${rightX + 5} ${eyeY - 5} L ${rightX - 5} ${eyeY + 5}" stroke="#231c2e" stroke-width="3" stroke-linecap="round"/>
                ${owlBeak || `<path d="M ${cx - 6} ${mouthY + 2} Q ${cx - 3} ${mouthY - 2} ${cx} ${mouthY + 2} T ${cx + 6} ${mouthY + 2}" fill="none" stroke="#3b2638" stroke-width="2.2" stroke-linecap="round"/>`}
                <circle cx="104" cy="26" r="10" fill="#ff5c77" stroke="#ffffff" stroke-width="2"/>
                <text x="104" y="31" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="900" fill="#ffffff">!</text>
            `;
        case 'drag':
            return `
                <circle cx="${leftX}" cy="${eyeY}" r="6.2" fill="#ffffff" stroke="#231c2e" stroke-width="2.2"/>
                <circle cx="${rightX}" cy="${eyeY}" r="6.2" fill="#ffffff" stroke="#231c2e" stroke-width="2.2"/>
                <circle cx="${leftX}" cy="${eyeY}" r="2.6" fill="#231c2e"/>
                <circle cx="${rightX}" cy="${eyeY}" r="2.6" fill="#231c2e"/>
                ${cheeks}
                ${owlBeak || `<ellipse cx="${cx}" cy="${mouthY + 1}" rx="4.2" ry="5" fill="#ff758f" stroke="#3b2638" stroke-width="1.8"/>`}
                <path d="M 18 46 Q 12 52 18 58 M 110 46 Q 116 52 110 58" fill="none" stroke="${accentColor}" stroke-width="2.4" stroke-linecap="round"/>
            `;
        case 'jealous':
            return `
                <rect x="${leftX - 6}" y="${eyeY - 6}" width="12" height="5" rx="2" fill="#231c2e"/>
                <rect x="${rightX - 6}" y="${eyeY - 6}" width="12" height="5" rx="2" fill="#231c2e"/>
                <circle cx="${leftX + 1.5}" cy="${eyeY + 1}" r="4.5" fill="#231c2e"/>
                <circle cx="${rightX + 1.5}" cy="${eyeY + 1}" r="4.5" fill="#231c2e"/>
                <circle cx="${leftX}" cy="${eyeY}" r="1.4" fill="#ffffff"/>
                <circle cx="${rightX}" cy="${eyeY}" r="1.4" fill="#ffffff"/>
                ${cheeks}
                ${owlBeak || `<path d="M ${cx - 5} ${mouthY + 2} Q ${cx} ${mouthY - 2.5} ${cx + 5} ${mouthY + 2}" fill="none" stroke="#3b2638" stroke-width="2.4" stroke-linecap="round"/>`}
                <path d="M 96 22 Q 100 26 96 30 M 106 22 Q 102 26 106 30 M 96 26 L 106 26" fill="none" stroke="#ff5c77" stroke-width="2.2" stroke-linecap="round"/>
            `;
        case 'working':
            return `
                <rect x="${leftX - 10}" y="${eyeY - 8}" width="${(rightX - leftX) + 20}" height="15" rx="7" fill="${accentColor}" fill-opacity="0.26" stroke="${accentColor}" stroke-width="2"/>
                <circle cx="${leftX}" cy="${eyeY}" r="4.8" fill="#1b1829"/>
                <circle cx="${rightX}" cy="${eyeY}" r="4.8" fill="#1b1829"/>
                <circle cx="${leftX - 1.5}" cy="${eyeY - 1.5}" r="1.8" fill="#ffffff"/>
                <circle cx="${rightX - 1.5}" cy="${eyeY - 1.5}" r="1.8" fill="#ffffff"/>
                ${cheeks}
                ${owlBeak || `<path d="M ${cx - 4.5} ${mouthY} Q ${cx} ${mouthY + 3.5} ${cx + 4.5} ${mouthY}" fill="none" stroke="#3b2638" stroke-width="2.2" stroke-linecap="round"/>`}
                <rect x="86" y="14" width="32" height="17" rx="5" fill="#161426" stroke="${accentColor}" stroke-width="1.6"/>
                <text x="102" y="26" text-anchor="middle" font-family="monospace" font-size="10" font-weight="700" fill="${accentColor}">&lt;/&gt;</text>
            `;
        case 'idle':
        default:
            return `
                <circle cx="${leftX}" cy="${eyeY}" r="5.8" fill="#231c2e"/>
                <circle cx="${rightX}" cy="${eyeY}" r="5.8" fill="#231c2e"/>
                <circle cx="${leftX - 2}" cy="${eyeY - 2}" r="2.1" fill="#ffffff"/>
                <circle cx="${rightX - 2}" cy="${eyeY - 2}" r="2.1" fill="#ffffff"/>
                <circle cx="${leftX + 2}" cy="${eyeY + 2.2}" r="1.1" fill="#ffffff" opacity="0.8"/>
                <circle cx="${rightX + 2}" cy="${eyeY + 2.2}" r="1.1" fill="#ffffff" opacity="0.8"/>
                ${cheeks}
                ${owlBeak || `<path d="M ${cx - 5.5} ${mouthY - 0.5} Q ${cx - 2.5} ${mouthY + 3.5} ${cx} ${mouthY + 0.5} Q ${cx + 2.5} ${mouthY + 3.5} ${cx + 5.5} ${mouthY - 0.5}" fill="none" stroke="#3b2638" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`}
            `;
    }
}

function buildFoxSvg(mood, accentColor, auraColor) {
    const face = renderEyesAndFace(mood, 64, 62, 14, accentColor, false);
    const droop = mood === 'depleted' ? ' transform="translate(0, 4)"' : '';
    return `
        <circle cx="64" cy="70" r="46" fill="${auraColor}"/>
        <g${droop}>
            <!-- Fluffy fox tail -->
            <path d="M 88 94 C 114 90 120 62 104 54 C 95 50 86 64 84 78 Z" fill="#ef8354" stroke="#4a2518" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M 105 56 C 115 62 114 75 103 78 C 98 72 99 61 105 56 Z" fill="#fff4e6"/>
            <!-- Fox body -->
            <ellipse cx="64" cy="96" rx="24" ry="20" fill="#ef8354" stroke="#4a2518" stroke-width="2.6"/>
            <ellipse cx="64" cy="99" rx="14" ry="13" fill="#fff4e6"/>
            <!-- Scarf accented by theme -->
            <path d="M 43 84 Q 64 93 85 84 Q 82 93 64 96 Q 46 93 43 84 Z" fill="${accentColor}" stroke="#4a2518" stroke-width="2"/>
            <!-- Ears -->
            <polygon points="33,54 24,18 54,38" fill="#ef8354" stroke="#4a2518" stroke-width="2.6" stroke-linejoin="round"/>
            <polygon points="35,48 30,27 48,40" fill="#ffd6cc"/>
            <polygon points="95,54 104,18 74,38" fill="#ef8354" stroke="#4a2518" stroke-width="2.6" stroke-linejoin="round"/>
            <polygon points="93,48 98,27 80,40" fill="#ffd6cc"/>
            <!-- Head -->
            <ellipse cx="64" cy="60" rx="33" ry="28" fill="#f4976c" stroke="#4a2518" stroke-width="2.6"/>
            <!-- Cream cheek fluff -->
            <path d="M 32 64 Q 44 58 64 68 Q 84 58 96 64 Q 90 85 64 87 Q 38 85 32 64 Z" fill="#fff4e6"/>
            <!-- Nose -->
            <polygon points="61,66 67,66 64,69.5" fill="#4a2518"/>
            ${face}
            <!-- Cute paws -->
            <ellipse cx="50" cy="109" rx="6.5" ry="5" fill="#4a2518"/>
            <ellipse cx="78" cy="109" rx="6.5" ry="5" fill="#4a2518"/>
        </g>
    `;
}

function buildOwlSvg(mood, accentColor, auraColor) {
    const face = renderEyesAndFace(mood, 64, 58, 15, accentColor, true);
    const droop = mood === 'depleted' ? ' transform="translate(0, 4)"' : '';
    return `
        <circle cx="64" cy="68" r="46" fill="${auraColor}"/>
        <g${droop}>
            <!-- Wings -->
            <ellipse cx="32" cy="82" rx="12" ry="22" transform="rotate(14 32 82)" fill="#2b4570" stroke="#18233a" stroke-width="2.6"/>
            <ellipse cx="96" cy="82" rx="12" ry="22" transform="rotate(-14 96 82)" fill="#2b4570" stroke="#18233a" stroke-width="2.6"/>
            <!-- Plump owl body -->
            <ellipse cx="64" cy="74" rx="34" ry="38" fill="#3a6ea5" stroke="#18233a" stroke-width="2.6"/>
            <!-- Belly plumage -->
            <ellipse cx="64" cy="88" rx="22" ry="20" fill="#e8f7fc"/>
            <path d="M 52 84 Q 56 88 60 84 M 68 84 Q 72 88 76 84 M 60 94 Q 64 98 68 94" fill="none" stroke="#7fb8d4" stroke-width="2.2" stroke-linecap="round"/>
            <!-- Owl ear tufts -->
            <polygon points="36,44 26,22 50,35" fill="#2b4570" stroke="#18233a" stroke-width="2.6" stroke-linejoin="round"/>
            <polygon points="92,44 102,22 78,35" fill="#2b4570" stroke="#18233a" stroke-width="2.6" stroke-linejoin="round"/>
            <!-- Facial disc -->
            <circle cx="49" cy="58" r="16" fill="#d9f3fa" stroke="${accentColor}" stroke-width="2"/>
            <circle cx="79" cy="58" r="16" fill="#d9f3fa" stroke="${accentColor}" stroke-width="2"/>
            ${face}
            <!-- Little feet -->
            <path d="M 52 110 L 49 116 M 55 110 L 55 117 M 58 110 L 61 116" stroke="#f7b731" stroke-width="3" stroke-linecap="round"/>
            <path d="M 70 110 L 67 116 M 73 110 L 73 117 M 76 110 L 79 116" stroke="#f7b731" stroke-width="3" stroke-linecap="round"/>
        </g>
    `;
}

function buildShibaSvg(mood, accentColor, auraColor) {
    const face = renderEyesAndFace(mood, 64, 62, 14, accentColor, false);
    const droop = mood === 'depleted' ? ' transform="translate(0, 4)"' : '';
    return `
        <circle cx="64" cy="70" r="46" fill="${auraColor}"/>
        <g${droop}>
            <!-- Curled shiba tail -->
            <path d="M 88 94 C 109 92 113 70 98 67 C 90 66 87 74 93 78" fill="none" stroke="#d99238" stroke-width="11" stroke-linecap="round"/>
            <path d="M 88 94 C 109 92 113 70 98 67 C 90 66 87 74 93 78" fill="none" stroke="#4a2e14" stroke-width="2.4" stroke-linecap="round"/>
            <!-- Body -->
            <ellipse cx="64" cy="96" rx="25" ry="20" fill="#ebb05b" stroke="#4a2e14" stroke-width="2.6"/>
            <ellipse cx="64" cy="99" rx="15" ry="13" fill="#fff7e8"/>
            <!-- Pilot bandana -->
            <polygon points="44,83 84,83 64,98" fill="${accentColor}" stroke="#4a2e14" stroke-width="2" stroke-linejoin="round"/>
            <!-- Ears -->
            <polygon points="36,48 29,22 54,37" fill="#d99238" stroke="#4a2e14" stroke-width="2.6" stroke-linejoin="round"/>
            <polygon points="38,44 34,29 49,38" fill="#ffd9c2"/>
            <polygon points="92,48 99,22 74,37" fill="#d99238" stroke="#4a2e14" stroke-width="2.6" stroke-linejoin="round"/>
            <polygon points="90,44 94,29 79,38" fill="#ffd9c2"/>
            <!-- Round shiba head -->
            <ellipse cx="64" cy="60" rx="33" ry="28" fill="#ebb05b" stroke="#4a2e14" stroke-width="2.6"/>
            <!-- Cream shiba muzzle & maro eyebrow dots -->
            <path d="M 33 65 Q 48 56 64 62 Q 80 56 95 65 Q 90 86 64 87 Q 38 86 33 65 Z" fill="#fff7e8"/>
            <ellipse cx="52" cy="49" rx="4.2" ry="2.6" fill="#fff7e8"/>
            <ellipse cx="76" cy="49" rx="4.2" ry="2.6" fill="#fff7e8"/>
            <!-- Shiba nose -->
            <ellipse cx="64" cy="66" rx="3.8" ry="2.6" fill="#3b2210"/>
            ${face}
            <!-- Paws -->
            <ellipse cx="49" cy="110" rx="7" ry="5" fill="#fff7e8" stroke="#4a2e14" stroke-width="2"/>
            <ellipse cx="79" cy="110" rx="7" ry="5" fill="#fff7e8" stroke="#4a2e14" stroke-width="2"/>
        </g>
    `;
}

/**
 * Generate a crisp, expressive 128x128 SVG data URL for SVG companion pets
 * (`claude` Fox, `cursor` Owl, `copilot` Shiba) across all moods.
 */
export function buildCompanionSvgDataUrl(petId, mood = 'idle', themeColors = {}) {
    const normalizedMood = COMPANION_MOODS.includes(mood) ? mood : 'idle';
    const meta = PROVIDER_META[petId] ?? PROVIDER_META.claude;
    const accentColor = safeColor(themeColors?.accentColor, meta.accent);
    const auraColor = safeColor(themeColors?.auraColor, `${accentColor}33`);

    let bodySvg;
    if (petId === 'cursor') {
        bodySvg = buildOwlSvg(normalizedMood, accentColor, auraColor);
    } else if (petId === 'copilot') {
        bodySvg = buildShibaSvg(normalizedMood, accentColor, auraColor);
    } else {
        bodySvg = buildFoxSvg(normalizedMood, accentColor, auraColor);
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">${bodySvg}</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
