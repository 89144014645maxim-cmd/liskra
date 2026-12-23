import { open } from './shot.mjs';
import { manual, step } from './sim.mjs';
const o = await open({ viewport: { width: 512, height: 512 } });
await o.page.waitForTimeout(2500);
await manual(o.page);
await o.page.evaluate(() => { document.getElementById('ui').style.display = 'none'; document.getElementById('float').style.display = 'none'; });
await step(o.page, 2.5, 30);
await o.page.evaluate(() => {
  const { app } = window.__liskra;
  app.hero.face.react('happy', 0.01);
  const h = app.hero.position, c = app.camera;
  c.fov = 30; c.updateProjectionMatrix();
  c.position.set(h.x + 0.9, 2.1, h.z + 6.0);
  c.lookAt(h.x + 0.22, 1.15, h.z);
  app.post.composite.uniforms.uVignette.value = 0.5;
  app.post.render(app.scene, c, 0);
});
await o.page.screenshot({ path: 'marketing/icon-512.png' });
await o.browser.close();
