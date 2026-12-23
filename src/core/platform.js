// One interface over game portals. The plain web build runs in "demo" mode: rewards are
// granted after a clearly labelled placeholder, and no purchases are offered.
import { save, persist, attachCloud } from './save.js';
import { setLang } from './i18n.js';
import { analytics } from './analytics.js';
import { PACKS, KEEPER_PACK, earn } from '../game/economy.js';
import { PASS_ID, unlockPass } from '../game/season.js';

export const platform = {
  name: 'demo',
  products: [],
  onAdStart: () => {},
  onAdEnd: () => {},
  demoOverlay: null,
  _ysdk: null,
  _payments: null,
  _lastInterstitial: Date.now(),
  _playing: false,

  async init() {
    try {
      if (window.YaGames) await this._initYandex();
      else if (window.CrazyGames?.SDK) await this._initCrazy();
    } catch (e) {
      console.warn('platform sdk unavailable', e);
    }
  },

  async _initYandex() {
    const ysdk = await window.YaGames.init();
    this._ysdk = ysdk;
    this.name = 'yandex';
    // On a slow network the game may already be running: the portal still has to hear it.
    if (this._loaded) ysdk.features?.LoadingAPI?.ready();
    if (this._playing) ysdk.features?.GameplayAPI?.start();
    // The portal asks for a halt around its own ads, purchase windows and tab switches.
    ysdk.on?.('game_api_pause', () => this.onAdStart());
    ysdk.on?.('game_api_resume', () => this.onAdEnd());
    const lang = ysdk.environment?.i18n?.lang;
    if (!save.lang && lang) setLang(['ru', 'be', 'kk', 'uk', 'uz'].includes(lang) ? 'ru' : 'en');
    try {
      const player = await ysdk.getPlayer({ scopes: false });
      const data = await player.getData();
      attachCloud(data?.save, (s) => player.setData({ save: s }).catch(() => {}));
    } catch { /* guest without cloud */ }
    try {
      this._payments = await ysdk.getPayments({ signed: false });
      this.products = await this._payments.getCatalog();
      // Restore purchases made earlier or interrupted before they were applied.
      (await this._payments.getPurchases()).forEach((p) => this._apply(p));
    } catch { this.products = []; }
  },

  async _initCrazy() {
    await window.CrazyGames.SDK.init();
    this.name = 'crazy';
    window.CrazyGames.SDK.game.loadingStart?.();
    const data = window.CrazyGames.SDK.data;
    attachCloud(JSON.parse(data.getItem('save') || 'null'), (s) => data.setItem('save', JSON.stringify(s)));
  },

  ready() {
    this._loaded = true;
    this._ysdk?.features?.LoadingAPI?.ready();
    if (this.name === 'crazy') window.CrazyGames.SDK.game.loadingStop?.();
  },

  gameplay(on) {
    if (on === this._playing) return;
    this._playing = on;
    const y = this._ysdk?.features?.GameplayAPI;
    if (y) on ? y.start() : y.stop();
    if (this.name === 'crazy') window.CrazyGames.SDK.game[on ? 'gameplayStart' : 'gameplayStop']();
  },

  // Resolves true only if the player actually earned the reward.
  async rewarded(place) {
    analytics.track('ad_click', { place });
    const got = await this._rewarded();
    // Never follow a watched video with another ad.
    if (got) this._lastInterstitial = Date.now();
    analytics.track(got ? 'ad_reward' : 'ad_fail', { place });
    return got;
  },

  _rewarded() {
    if (this.name === 'yandex') {
      return new Promise((resolve) => {
        let got = false;
        this._ysdk.adv.showRewardedVideo({
          callbacks: {
            onOpen: () => this.onAdStart(),
            onRewarded: () => { got = true; },
            onClose: () => { this.onAdEnd(); resolve(got); },
            onError: () => { this.onAdEnd(); resolve(false); },
          },
        });
      });
    }
    if (this.name === 'crazy') {
      return new Promise((resolve) => {
        window.CrazyGames.SDK.ad.requestAd('rewarded', {
          adStarted: () => this.onAdStart(),
          adFinished: () => { this.onAdEnd(); resolve(true); },
          adError: () => { this.onAdEnd(); resolve(false); },
        });
      });
    }
    return this.demoOverlay ? this.demoOverlay() : Promise.resolve(true);
  },

  // Holds back the next between-levels ad, e.g. right after a whisker was spent to skip one.
  quiet() { this._lastInterstitial = Date.now(); },

  // Between-levels ad; portals enforce their own frequency caps, we add a polite one.
  interstitial() {
    // New players meet the game first: no forced ads during the opening levels.
    if (save.noAds || save.unlocked < 3 || Date.now() - this._lastInterstitial < 120000) return;
    this._lastInterstitial = Date.now();
    analytics.track('ad_interstitial');
    if (this.name === 'yandex') {
      this._ysdk.adv.showFullscreenAdv({
        callbacks: { onOpen: () => this.onAdStart(), onClose: () => this.onAdEnd(), onError: () => this.onAdEnd() },
      });
    } else if (this.name === 'crazy') {
      window.CrazyGames.SDK.ad.requestAd('midgame', {
        adStarted: () => this.onAdStart(), adFinished: () => this.onAdEnd(), adError: () => this.onAdEnd(),
      });
    }
  },

  _apply(purchase) {
    const pack = PACKS.find(([id]) => id === purchase.productID);
    if (purchase.productID === 'keeper_pack') {
      save.noAds = true;
      save.coins += KEEPER_PACK.coins;
      earn(KEEPER_PACK.whiskers, 'purchase');
    } else if (pack) earn(pack[1], 'purchase');
    else if (purchase.productID === PASS_ID) unlockPass();
    else return;
    persist();
    this._payments.consumePurchase(purchase.purchaseToken).catch(() => {});
  },

  product(id) {
    return this.products.find((p) => p.id === id) || null;
  },

  offer() {
    return save.noAds ? null : this.product('keeper_pack');
  },

  async buy(id) {
    analytics.track('purchase_click', { id });
    try {
      this._apply(await this._payments.purchase({ id }));
      analytics.track('purchase_done', { id });
      return true;
    } catch { return false; }
  },
};
