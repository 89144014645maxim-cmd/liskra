// Autoplay every stage without rendering: catches runtime errors and measures balance.
import { open } from './shot.mjs';
import { manual } from './sim.mjs';
const { browser, page, errors } = await open();
await page.waitForTimeout(2000);
await manual(page);
const noise = Number(process.argv[2] || 0.2);
const ids = (process.argv[3] || [...Array(45).keys()].join(',')).split(',').map(Number);
for (const id of ids) {
  const r = await page.evaluate(([id, noise]) => {
    const { app, save } = window.__liskra;
    app.post.render = () => {};
    app.watchFps = () => {};
    Object.assign(save.seen, { intro: 1, drag: 1, orb: 1, react: 1, count: 1, cap_in: 1, yeti_in: 1, drake_in: 1, gloom_in: 1, cap_out: 1, yeti_out: 1, drake_out: 1, gloom_out: 1, s2: 1, s7: 1, s10: 1, s13: 1, s15: 1, dash: 1, s20: 1, s22: 1, nib_in: 1, nib_out: 1, s25: 1, s30: 1, frogking_in: 1, frogking_out: 1, dreamer_in: 1, dreamer_out: 1, s35: 1, s40: 1, kraken_in: 1, kraken_out: 1, nutcracker_in: 1, nutcracker_out: 1 });
    // Upgrades a player could afford by this stage.
    const lv = Math.min(50, Math.floor(id / 3));
    save.up = { power: lv, hp: lv, ult: Math.floor(lv / 2), luck: Math.floor(lv / 2) };
    // Stardust from the campaign so far buys a few constellation stars.
    const stars = Math.min(36, Math.floor(id * 1.4));
    const sky = ['fox', 'bear', 'owl', 'cat', 'dragon', 'whale', 'rabbit', 'deer', 'wolf', 'phoenix', 'bee', 'unicorn'];
    save.lit = Object.fromEntries(sky.map((name, i) => [name, Math.floor(stars / 12) + (i < stars % 12 ? 1 : 0)]));
    const endless = id === 99;
    // Progression a player would have by now: companion, tails and island stars.
    save.stars = Object.fromEntries(Array.from({ length: Math.min(45, endless ? 45 : id) }, (_, i) => [i, 2]));
    const pets = ['ember', 'drop', 'leaf', 'frost', 'bee', 'star', 'nib'];
    save.spirit = id >= 2 ? pets[id % 7] : '';
    save.spirits = save.spirit ? { [save.spirit]: 1 + Math.floor(id / 6) } : {};
    app.startBattle(endless ? { endless: true } : { chapter: Math.floor(id / 5), stage: id % 5 });
    const b = app.battle;
    let turns = 0, frames = 0, outcome = 'timeout', minHp = 1e9;
    for (; frames < 60 * 420; frames++) {
      if (b.state === 'aim') {
        if (b.ult >= 100) b.useUlt();
        else {
          const h = b.hero.position, list = b.alive();
          if (list.length) {
            const orb = Math.random() < 0.3 && b.orbs[0];
            const e = list[Math.floor(Math.random() * list.length)];
            const cage = Math.random() < 0.5 && b.props.items.find((p) => p.type === 'cage');
            const chief = Math.random() < 0.5 && list.find((c) => c.chief);
            const thing = b.gimmick && Math.random() < 0.7 && b.gimmick.target();
            const to = thing ? thing : orb ? orb.group.position : cage ? cage : chief ? chief.pos : e.pos;
            const tx = to.x, tz = to.z;
            const a = Math.atan2(tz - h.z, tx - h.x) + (Math.random() - 0.5) * 2 * noise;
            b.launch(Math.cos(a), Math.sin(a), 0.85 + Math.random() * 0.15);
            turns++;
          }
        }
      }
      if (b.state === 'perk') { const card = document.querySelector('.card'); if (card) card.click(); }
      app.frame(app.last + 1000 / 60);
      minHp = Math.min(minHp, b.hp);
      if (b.state === 'over' && b.stateT > 2.2) { outcome = b.hp > 0 ? 'win' : 'LOSE'; break; }
      if (endless && b.hp <= 0) { outcome = 'LOSE'; break; }
    }
    return { id, outcome, turns, seconds: Math.round(frames / 60), hp: Math.round((b.hp / b.maxHp) * 100), wave: b.wave + 1, perks: b.perks.join(','), state: b.state, left: b.alive().map((e) => `${e.type}:${e.hp}`).join(' ') };
  }, [id, noise]);
  console.log(JSON.stringify(r));
}
console.log(errors.slice(0, 8).join('\n---\n') || 'no errors');
await browser.close();
