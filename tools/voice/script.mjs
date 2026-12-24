// Collects every line the game can say into lines.json: {id, who, mood, text}.
import { writeFileSync } from 'node:fs';
globalThis.document = { documentElement: {} };
const { STORY } = await import('../../src/game/story.js');
const { PAGES } = await import('../../src/game/journal.js');
const { ENEMY } = await import('../../src/game/data.js');
const { t, setLang } = await import('../../src/core/i18n.js');
setLang('ru');

const lines = [];
const add = (id, who, mood, text) => lines.push({ id, who, mood, text });

for (const [scene, list] of Object.entries(STORY)) list.forEach(([who, mood, ru], i) => add(`${scene}_${i}`, who, mood, ru));
PAGES.forEach((p, i) => add(`page_${i}`, 'narrator', 'calm', p[1]));

// Battle bubbles: small and big creatures, the frog, the dormouse and the fox herself.
for (const key of ['say_ouch', 'say_taunt', 'say_scare']) for (const who of ['imp', 'brute']) t(key).forEach((s, i) => add(`${key}_${who}_${i}`, who, 'play', s));
for (const who of ['imp', 'brute']) t('say_bye').forEach((s, i) => add(`say_bye_${who}_${i}`, who, 'play', s));
for (const [key, who] of [['say_woke', 'brute'], ['say_morning', 'brute'], ['say_yum', 'imp'], ['say_bite', 'imp'], ['say_yay', 'fox'], ['say_oops', 'fox'], ['say_forgot', 'fox']]) {
  t(key).forEach((s, i) => add(`${key}_${who}_${i}`, who, key === 'say_yay' ? 'happy' : key === 'say_forgot' ? 'sad' : 'play', s));
}
// Fox exclamations that replace the synthesised squeaks at the loud moments.
[['launch', 'happy', ['Поехали!', 'Уи-и-и!', 'Вперёд!', 'Лечу-у!']], ['hurt', 'surprised', ['Ай!', 'Ой-ой!', 'Больно же!']],
  ['win', 'happy', ['Ура! Получилось!', 'Мы победили!']], ['lose', 'sad', ['Эх… ещё разочек.']]]
  .forEach(([key, mood, list]) => list.forEach((s, i) => add(`fox_${key}_${i}`, 'fox', mood, s)));

const call = (id, text) => add(`a_${id}`, 'announcer', 'hype', text);
for (const r of ['steam', 'plasma', 'shatter', 'tornado', 'blizzard', 'storm']) call(`r_${r}`, t(`r_${r}`));
['Вот это да!', 'Супер!', 'Огонь!', 'Невероятно!'].forEach((s, i) => call(`praise_${i}`, s));
call('ult', 'Дух-лис!'); call('victory', 'Победа!'); call('boss', 'Внимание! Босс!'); call('strike', 'Страйк!'); call('chest', 'Сундук!');
call('rankUp', 'Новый ранг!'); call('record', 'Новый рекорд!'); call('titanWin', 'Великан повержен!');
for (const k of ['goalRescue', 'goalChief', 'reinforce', 'rage', 'bossDown', 'g_belts', 'g_carousel', 'g_lamps', 'g_fuse', 'g_clock', 'g_tide', 'g_vortex', 'g_pearls', 'g_whale', 'g_kraken']) call(k, t(k));
for (const e of ['starfall', 'pinball', 'goldrush', 'giant']) call(`ev_${e}`, t(`ev_${e}`));
add('a_defeat', 'narrator', 'calm', 'Искра угасает…');
add('a_zarya', 'zarya', 'happy', 'Я рядом, искорка!');

// Fonya teaches: tutorial hints and a word about every newcomer.
for (const k of ['drag', 'tutReact', 'tutOrb', 'tutCount', 'tutDash']) add(`hint_${k}`, 'owl', 'happy', t(k));
for (const type of Object.keys(ENEMY)) if (t(`h_${type}`) !== `h_${type}`) add(`meet_${type}`, 'owl', 'happy', `${t(`n_${type}`)}. ${t(`h_${type}`)}`);

writeFileSync(new URL('lines.json', import.meta.url), JSON.stringify(lines, null, 1));
const by = {};
for (const l of lines) by[l.who] = (by[l.who] || 0) + 1;
console.log(lines.length, 'lines', JSON.stringify(by), 'chars', lines.reduce((a, l) => a + l.text.length, 0));
