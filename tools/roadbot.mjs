// Autoplay star road stages with the progression a player would have there (see pacing.mjs).
// Usage: node tools/roadbot.mjs [aim noise] [comma separated stages]
import { open } from '../shot.mjs';
import { manual } from '../sim.mjs';
import { expected, rankNeed } from '../src/game/curves.js';
const noise = Number(process.argv[2] || 0.2);
const stages = (process.argv[3] || '1,5,10,30,100,300,1000,3000').split(',').map(Number);
const { browser, page, errors } = await open();
await page.waitForTimeout(2000);
await manual(page);
for (const n of stages) {
  const x = expected(n);
  const rank = Math.round(Math.min(120, 5 + Math.sqrt(n) * 2));
  let xp = 0;
  for (let r = 1; r < rank; r++) xp += rankNeed(r);
  const r = await page.evaluate(([n, noise, lights, xp]) => {
    const { app, save } = window.__liskra;
    app.post.render = () => {};
    app.watchFps = () => {};
    for (const k of ['intro', 'drag', 'orb', 'react', 'count', 'dash']) save.seen[k] = 1;
    const up = Math.min(50, Math.floor(n / 50));
    save.up = { power: up, hp: up, ult: up, luck: up };
    save.unlocked = 25;
    save.stars = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i, 2]));
    const ids = ['fox', 'bear', 'owl', 'cat', 'dragon', 'whale', 'rabbit', 'deer', 'wolf', 'phoenix', 'bee', 'unicorn'];
    save.lit = Object.fromEntries(ids.map((id, i) => [id, Math.floor(lights / 12) + (i < lights % 12 ? 1 : 0)]));
    const lv = Math.min(10, 1 + Math.floor(n / 320));
    save.charms = { crown: { lv, n: 0 }, crystal: { lv, n: 0 }, pebble: { lv, n: 0 } };
    save.worn = lights >= 120 ? ['crown', 'crystal', 'pebble'] : lights >= 30 ? ['pebble', 'crystal'] : n > 20 ? ['pebble'] : [];
    save.xp = xp;
    const pets = ['ember', 'drop', 'leaf', 'frost', 'bee', 'star', 'nib'];
    save.spirit = pets[n % 7];
    save.spirits = { [save.spirit]: Math.min(5, 2 + Math.floor(n / 200)) };
    save.road = { stage: n, best: n - 1, fails: 0 };
    app.startBattle({ road: n });
    const b = app.battle;
    let turns = 0, frames = 0, outcome = 'timeout', minHp = 1;
    for (; frames < 60 * 420; frames++) {
      if (b.state === 'aim') {
        if (b.ult >= 100) b.useUlt();
        else {
          const h = b.hero.position, list = b.alive();
          if (list.length) {
            const orb = Math.random() < 0.3 && b.orbs[0];
            const e = list[Math.floor(Math.random() * list.length)];
            const tx = orb ? orb.group.position.x : e.pos.x, tz = orb ? orb.group.position.z : e.pos.z;
            const a = Math.atan2(tz - h.z, tx - h.x) + (Math.random() - 0.5) * 2 * noise;
            b.launch(Math.cos(a), Math.sin(a), 0.85 + Math.random() * 0.15);
            turns++;
          }
        }
      }
      if (b.state === 'perk') document.querySelector('.card')?.click();
      app.frame(app.last + 1000 / 60);
      minHp = Math.min(minHp, b.hp / b.maxHp);
      if (b.state === 'over' && b.stateT > 2.2) { outcome = b.hp > 0 ? 'win' : 'LOSE'; break; }
    }
    return { n, outcome, turns, seconds: Math.round(frames / 60), hp: Math.round((b.hp / b.maxHp) * 100), minHp: Math.round(minHp * 100), wave: `${b.wave + 1}/${b.waveCount}`, boss: b.road.boss || '', elite: b.road.elite || '', mutator: b.road.mutator || '', left: b.alive().map((e) => `${e.type}:${e.hp}`).join(' ') };
  }, [n, noise, x.lights, xp]);
  console.log(JSON.stringify(r));
}
console.log(errors.slice(0, 8).join('\n---\n') || 'no errors');
await browser.close();
