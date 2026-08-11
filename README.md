# Heat & Consequences — SillyTavern Extension

Система «жары» в стиле GTA для гангстерских RP: насилие в сообщениях поднимает уровень heat, а текущий уровень инжектит в промпт нарастающее давление — слухи, патрули, облавы, охота. Со временем heat остывает.

GTA-style heat system for gang RP: violence in messages raises the heat level, and the current tier injects escalating pressure into the prompt — rumors, patrols, raids, manhunt. Heat decays over calm messages.

## Возможности / Features

- 🔥 Heat 0–100 с 5 уровнями: Тихо → Слухи → Полиция настороже → Облавы → Красный уровень (Quiet → Rumors → Police alert → Crackdown → Red level).
- 🧠 Автоанализ сообщений (юзера и модели) по взвешенным ключевым словам на английском и русском: убийства, стрельба, оружие, полиция, угрозы.
- ❄️ Остывание: спокойные сообщения снижают heat (скорость настраивается).
- 💉 Инжект в промпт для текущего уровня — на выбранном языке (EN/RU).
- 📊 Шкала heat в панели Extensions + индикатор в меню расширений, уведомления при смене уровня.
- 💾 Heat хранится отдельно для каждого чата.

## Установка / Install

1. SillyTavern → **Extensions** → **Install extension**.
2. URL: `https://github.com/zhungliwife-del/st-heat-system`
3. Перезагрузите страницу / reload the page.

## Команды / Commands

- `/heat` — показать текущий уровень / show current heat.
- `/heatset 50` — установить значение / set heat.
- `/heatadd 10`, `/heatadd -20` — изменить на величину / adjust heat.

## Настройки / Settings

В панели Extensions: язык (EN/RU), чувствительность (0.5–2), скорость остывания, глубина инжекта, уведомления, кнопки ±10 и сброс.

Ключевые слова и веса — массив `RULES` в `index.js`; тексты уровней — массив `TIERS` (обе локали).
