// Deterministic stepping: freeze the rAF loop and advance the game by fixed frames.
export const manual = (page) => page.evaluate(() => { window.__liskra.app.manual = true; });
export const step = (page, seconds, renderEvery = 6) => page.evaluate(([seconds, renderEvery]) => {
  const { app } = window.__liskra;
  const render = app.post.render.bind(app.post);
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    const draw = i === n - 1 || i % renderEvery === 0;
    app.post.render = draw ? render : (s, c, dt) => { app.post.waves = app.post.waves.filter((w) => (w.t += dt) < w.life); };
    app.frame(app.last + 1000 / 60);
  }
  app.post.render = render;
}, [seconds, renderEvery]);
