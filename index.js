// Heat & Consequences — GTA-style wanted/heat system for SillyTavern.
// Violence in messages raises the heat level; the current tier injects escalating
// pressure (rumors, patrols, raids, manhunt) into the prompt. Heat decays over calm messages.

import { getContext } from '../../../extensions.js';

const MODULE = 'heat_system';
const INJECT_KEY = 'heat_system_inject';

const L = {
    en: {
        enable: 'Enable the heat system',
        notify: 'Notify on tier change',
        sensitivity: 'Sensitivity:',
        decay: 'Cooldown per calm message:',
        depth: 'Injection depth:',
        language: 'Language / Язык:',
        reset: 'Reset',
        manual: 'manual',
        heatset_usage: 'Usage: /heatset <0-100>',
        heatadd_usage: 'Usage: /heatadd <number>',
    },
    ru: {
        enable: 'Включить систему heat',
        notify: 'Уведомления при смене уровня',
        sensitivity: 'Чувствительность:',
        decay: 'Остывание за спокойное сообщение:',
        depth: 'Глубина инжекта:',
        language: 'Язык / Language:',
        reset: 'Сброс',
        manual: 'вручную',
        heatset_usage: 'Использование: /heatset <0-100>',
        heatadd_usage: 'Использование: /heatadd <число>',
    },
};

const RULES = [
    // killings / bodies
    { re: /(kill(ed|ing)?|murder|execut(e|ed|ion)|corpse|dead body|gunned down|finish(ed)? (him|her|them) off|застрел|убил|убий|прикончил|труп|казн)/gi, weight: 12 },
    // gunfire / open violence
    { re: /(shoot(s|ing|out)?|open(s|ed)? fire|gunfire|muzzle flash|pulls? the trigger|перестрел|стрельб|выстрел|огонь на пораж|спуска(ет|л) курок)/gi, weight: 8 },
    // weapons / blood
    { re: /(gun|pistol|rifle|shotgun|glock|knife|blade|stab(bed|bing)?|blood(y|ied)?|пистолет|ствол|обрез|нож|лезви|кровь|кровав)/gi, weight: 4 },
    // police attention
    { re: /(police|cops?|nopd|sirens?|patrol|raid|swat|полици|коп(ы|ов)?|мент|сирен|облав|патрул|рейд)/gi, weight: 3 },
    // threats / brawls
    { re: /(threat(en|ens|ened)?|beat (him|her|them)|brawl|fistfight|breaks? (his|her|their)|угрож|угроз|драк|избил|мордобо|сломал)/gi, weight: 2 },
];

const TIERS = [
    {
        min: 0, icon: '🌙', color: '#7f8c8d',
        name: { en: 'Quiet', ru: 'Тихо' },
        prompt: { en: '', ru: '' },
    },
    {
        min: 20, icon: '👂', color: '#f1c40f',
        name: { en: 'Rumors', ru: 'Слухи' },
        prompt: {
            en: '[Heat: rumors] Word of recent incidents involving {{user}} spreads through the streets. Informants take notes, gossips whisper in bars. NPCs may mention the rumors; both gangs are quietly paying attention.',
            ru: '[Heat: слухи] По улицам расходятся слухи о недавних инцидентах с участием {{user}}. Информаторы делают пометки, сплетники шепчутся в барах. NPC могут упоминать эти слухи; обе банды тихо приглядываются.',
        },
    },
    {
        min: 40, icon: '🚔', color: '#e67e22',
        name: { en: 'Police alert', ru: 'Полиция настороже' },
        prompt: {
            en: '[Heat: police alert] NOPD has increased patrols and is asking questions about {{user}}. Corrupt cops demand bigger payoffs to look away. Gang soldiers are twitchy, checkpoints appear near hot spots. Reckless behavior in public draws immediate attention.',
            ru: '[Heat: полиция настороже] NOPD усилила патрули и задаёт вопросы про {{user}}. Продажные копы требуют больше денег за молчание. Бойцы банд на взводе, у горячих точек появляются блокпосты. Безрассудное поведение на людях сразу привлекает внимание.',
        },
    },
    {
        min: 60, icon: '🚨', color: '#e74c3c',
        name: { en: 'Crackdown', ru: 'Облавы' },
        prompt: {
            en: '[Heat: crackdown] Police raids are underway across the city and known associates of {{user}} are being pulled in for questioning. Baron is displeased — the noise is bad for business, and the truce with the Bayou Crew is straining. Hostile NPCs may act on sight; safe spots are burned one by one.',
            ru: '[Heat: облавы] По всему городу идут полицейские рейды, знакомых {{user}} таскают на допросы. Барон недоволен — шум вредит бизнесу, а перемирие с Bayou Crew трещит по швам. Враждебные NPC могут действовать сразу при встрече; безопасные точки сгорают одна за другой.',
        },
    },
    {
        min: 80, icon: '🔥', color: '#c0392b',
        name: { en: 'Red level', ru: 'Красный уровень' },
        prompt: {
            en: '[Heat: manhunt] A full manhunt is on for {{user}}. Every faction — NOPD, Voodoo Boys, Bayou Crew — is hunting or exploiting the chaos. Safehouses are compromised, allies go silent, the truce is one spark from collapse. Consequences of any exposure should be immediate and severe.',
            ru: '[Heat: охота] На {{user}} объявлена полномасштабная охота. Все фракции — NOPD, Voodoo Boys, Bayou Crew — либо ищут, либо пользуются хаосом. Явки раскрыты, союзники замолкают, перемирие в одной искре от краха. Последствия любого появления на виду должны быть немедленными и жёсткими.',
        },
    },
];

const defaultSettings = {
    enabled: true,
    sensitivity: 1.0,
    decay: 3,
    depth: 2,
    maxGainPerMessage: 25,
    notifyTierChange: true,
    lang: 'ru',
};

function getSettings() {
    const ctx = getContext();
    if (!ctx.extensionSettings[MODULE]) {
        ctx.extensionSettings[MODULE] = structuredClone(defaultSettings);
    }
    for (const key of Object.keys(defaultSettings)) {
        if (ctx.extensionSettings[MODULE][key] === undefined) {
            ctx.extensionSettings[MODULE][key] = defaultSettings[key];
        }
    }
    return ctx.extensionSettings[MODULE];
}

function lang() {
    const value = getSettings().lang;
    return L[value] ? value : 'en';
}

function t(key) {
    return L[lang()][key] ?? L.en[key] ?? key;
}

function tierName(tier) {
    return tier.name[lang()] ?? tier.name.en;
}

function tierPrompt(tier) {
    return tier.prompt[lang()] ?? tier.prompt.en;
}

function getMeta() {
    const ctx = getContext();
    if (!ctx.chatMetadata[MODULE]) {
        ctx.chatMetadata[MODULE] = { heat: 0 };
    }
    return ctx.chatMetadata[MODULE];
}

function getHeat() {
    return Math.max(0, Math.min(100, Number(getMeta().heat) || 0));
}

function tierFor(heat) {
    let tier = TIERS[0];
    for (const item of TIERS) {
        if (heat >= item.min) tier = item;
    }
    return tier;
}

function setHeat(value, reason = '') {
    const ctx = getContext();
    const meta = getMeta();
    const oldTier = tierFor(getHeat());
    meta.heat = Math.max(0, Math.min(100, Math.round(value)));
    ctx.saveMetadata?.();
    const newTier = tierFor(meta.heat);
    updateInjection();
    updateUI();
    if (newTier !== oldTier && getSettings().notifyTierChange) {
        const dir = newTier.min > oldTier.min ? '⬆️' : '⬇️';
        toastr.warning(`${dir} ${newTier.icon} ${tierName(newTier)} (${meta.heat}/100)${reason ? ` — ${reason}` : ''}`, 'Heat');
    }
}

function scoreMessage(text) {
    if (!text) return 0;
    let score = 0;
    for (const rule of RULES) {
        rule.re.lastIndex = 0;
        const matches = text.match(rule.re);
        if (matches) {
            score += Math.min(matches.length, 3) * rule.weight;
        }
    }
    return score;
}

function onMessage(text) {
    const settings = getSettings();
    if (!settings.enabled) return;
    const raw = scoreMessage(text);
    const gain = Math.min(Math.round(raw * settings.sensitivity), settings.maxGainPerMessage);
    if (gain >= 2) {
        setHeat(getHeat() + gain, `+${gain}`);
    } else {
        const heat = getHeat();
        if (heat > 0) setHeat(heat - settings.decay);
    }
}

function updateInjection() {
    const ctx = getContext();
    const settings = getSettings();
    let text = '';
    if (settings.enabled) {
        const raw = tierPrompt(tierFor(getHeat()));
        text = raw ? (ctx.substituteParams ? ctx.substituteParams(raw) : raw) : '';
    }
    // position 1 = IN_CHAT, role 0 = SYSTEM
    ctx.setExtensionPrompt(INJECT_KEY, text, 1, Number(settings.depth) || 2, false, 0);
}

// ------------------------------ UI ------------------------------

function updateUI() {
    const heat = getHeat();
    const tier = tierFor(heat);
    $('#heat_bar_fill').css({ width: `${heat}%`, background: tier.color });
    $('#heat_bar_label').text(`${tier.icon} ${tierName(tier)} — ${heat}/100`);
    $('#heat_menu_label').text(`Heat: ${heat}`);
    $('#heat_menu_button .extensionsMenuExtensionButton').css('color', heat > 0 ? tier.color : '');
}

function addSettingsUI() {
    $('.heat-settings').remove();
    const settings = getSettings();
    const html = `
        <div class="heat-settings">
            <div class="inline-drawer">
                <div class="inline-drawer-toggle inline-drawer-header">
                    <b>🔥 Heat & Consequences</b>
                    <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                </div>
                <div class="inline-drawer-content">
                    <div class="heat-bar"><div id="heat_bar_fill"></div></div>
                    <div id="heat_bar_label" class="heat-bar-label"></div>
                    <div class="heat-controls">
                        <div id="heat_minus_btn" class="menu_button">-10</div>
                        <div id="heat_plus_btn" class="menu_button">+10</div>
                        <div id="heat_reset_btn" class="menu_button">${t('reset')}</div>
                    </div>
                    <label>
                        ${t('language')}
                        <select id="heat_lang" class="text_pole">
                            <option value="en" ${settings.lang === 'en' ? 'selected' : ''}>English</option>
                            <option value="ru" ${settings.lang === 'ru' ? 'selected' : ''}>Русский</option>
                        </select>
                    </label>
                    <label class="checkbox_label">
                        <input id="heat_enabled" type="checkbox" ${settings.enabled ? 'checked' : ''}>
                        <span>${t('enable')}</span>
                    </label>
                    <label class="checkbox_label">
                        <input id="heat_notify" type="checkbox" ${settings.notifyTierChange ? 'checked' : ''}>
                        <span>${t('notify')}</span>
                    </label>
                    <label>
                        ${t('sensitivity')} <span id="heat_sens_value">${settings.sensitivity}</span>
                        <input id="heat_sensitivity" type="range" min="0.5" max="2" step="0.1" value="${settings.sensitivity}">
                    </label>
                    <label>
                        ${t('decay')}
                        <input id="heat_decay" type="number" class="text_pole" min="0" max="20" value="${settings.decay}">
                    </label>
                    <label>
                        ${t('depth')}
                        <input id="heat_depth" type="number" class="text_pole" min="0" max="100" value="${settings.depth}">
                    </label>
                </div>
            </div>
        </div>`;
    const container = $('#extensions_settings2').length ? $('#extensions_settings2') : $('#extensions_settings');
    container.append(html);

    $('#heat_minus_btn').on('click', () => setHeat(getHeat() - 10));
    $('#heat_plus_btn').on('click', () => setHeat(getHeat() + 10));
    $('#heat_reset_btn').on('click', () => setHeat(0));
    $('#heat_lang').on('change', function () {
        getSettings().lang = $(this).val();
        getContext().saveSettingsDebounced();
        updateInjection();
        addSettingsUI();
        updateUI();
    });
    $('#heat_enabled').on('change', function () {
        getSettings().enabled = $(this).prop('checked');
        getContext().saveSettingsDebounced();
        updateInjection();
    });
    $('#heat_notify').on('change', function () {
        getSettings().notifyTierChange = $(this).prop('checked');
        getContext().saveSettingsDebounced();
    });
    $('#heat_sensitivity').on('input', function () {
        getSettings().sensitivity = Number($(this).val());
        $('#heat_sens_value').text($(this).val());
        getContext().saveSettingsDebounced();
    });
    $('#heat_decay').on('input', function () {
        getSettings().decay = Math.max(0, Number($(this).val()) || 0);
        getContext().saveSettingsDebounced();
    });
    $('#heat_depth').on('input', function () {
        getSettings().depth = Number($(this).val()) || 2;
        getContext().saveSettingsDebounced();
        updateInjection();
    });
    updateUI();
}

function addMenuButton() {
    $('#heat_menu_button').remove();
    const html = `
        <div id="heat_menu_button" class="list-group-item flex-container flexGap5 interactable" tabindex="0">
            <div class="fa-solid fa-fire extensionsMenuExtensionButton"></div>
            <span id="heat_menu_label">Heat: 0</span>
        </div>`;
    $('#extensionsMenu').append(html);
    $('#heat_menu_button').on('click', () => {
        const heat = getHeat();
        const tier = tierFor(heat);
        toastr.info(`${tier.icon} ${tierName(tier)} — ${heat}/100`, 'Heat');
    });
}

// ------------------------------ Slash commands ------------------------------

function registerCommands() {
    const ctx = getContext();
    const commands = [
        {
            name: 'heat',
            help: 'Show the current heat level. Показать текущий уровень heat.',
            args: 0,
            fn: () => {
                const heat = getHeat();
                const tier = tierFor(heat);
                toastr.info(`${tier.icon} ${tierName(tier)} — ${heat}/100`, 'Heat');
                return String(heat);
            },
        },
        {
            name: 'heatset',
            help: 'Set heat: /heatset 50',
            args: 1,
            fn: (unnamed) => {
                const value = Number(unnamed);
                if (Number.isNaN(value)) { toastr.warning(t('heatset_usage'), 'Heat'); return ''; }
                setHeat(value, t('manual'));
                return String(getHeat());
            },
        },
        {
            name: 'heatadd',
            help: 'Add to heat: /heatadd 10 or /heatadd -20',
            args: 1,
            fn: (unnamed) => {
                const delta = Number(unnamed);
                if (Number.isNaN(delta)) { toastr.warning(t('heatadd_usage'), 'Heat'); return ''; }
                setHeat(getHeat() + delta, t('manual'));
                return String(getHeat());
            },
        },
    ];

    try {
        const { SlashCommandParser, SlashCommand, SlashCommandArgument, ARGUMENT_TYPE } = ctx;
        if (SlashCommandParser?.addCommandObject && SlashCommand?.fromProps) {
            for (const cmd of commands) {
                SlashCommandParser.addCommandObject(SlashCommand.fromProps({
                    name: cmd.name,
                    callback: (_named, unnamed) => cmd.fn(unnamed),
                    helpString: cmd.help,
                    unnamedArgumentList: cmd.args ? [SlashCommandArgument.fromProps({
                        description: 'value',
                        typeList: [ARGUMENT_TYPE.NUMBER],
                        isRequired: true,
                    })] : [],
                }));
            }
            return;
        }
    } catch (err) {
        console.warn('[Heat] new slash API unavailable, falling back', err);
    }

    if (typeof ctx.registerSlashCommand === 'function') {
        for (const cmd of commands) {
            ctx.registerSlashCommand(cmd.name, (_named, unnamed) => cmd.fn(unnamed), [], cmd.help, true, true);
        }
    }
}

// ------------------------------ Init ------------------------------

function handleMessageEvent(messageId) {
    try {
        const ctx = getContext();
        const message = ctx.chat?.[messageId];
        if (!message || message.is_system) return;
        onMessage(message.mes);
    } catch (err) {
        console.error('[Heat] failed to process message', err);
    }
}

jQuery(async () => {
    const ctx = getContext();
    getSettings();
    addSettingsUI();
    addMenuButton();
    registerCommands();
    ctx.eventSource.on(ctx.eventTypes.MESSAGE_RECEIVED, handleMessageEvent);
    ctx.eventSource.on(ctx.eventTypes.MESSAGE_SENT, handleMessageEvent);
    ctx.eventSource.on(ctx.eventTypes.CHAT_CHANGED, () => {
        updateInjection();
        updateUI();
    });
    updateInjection();
    updateUI();
    console.log('[Heat & Consequences] loaded');
});
