/*
 * DOT REVERSI ネイティブ付帯初期化（マル担当）
 * 本体コード（index.html / Gemini担当）とは分離。
 * Web版（Netlify等）では何もしない。Capacitorネイティブ環境でのみ動作する。
 *
 * 内容:
 *  1. 縦画面固定（@capacitor/screen-orientation）
 *  2. AdMobテスト広告バナー（@capacitor-community/admob、Google公式テストID）
 *  3. 課金プラグイン初期化の雛形（@capgo/native-purchases、商品IDはプレースホルダ）
 *  4. バックグラウンド時にBGM/効果音を止める（@capacitor/app appStateChange）
 *
 * 本番移行時は下の CONFIG のIDを差し替えること。
 */
(function () {
  'use strict';

  var CONFIG = {
    // AdMob: 現在はGoogle公式テストID。本番では自分のアプリID/広告ユニットIDに差し替え、
    // AndroidManifest側の APPLICATION_ID（ワークフローのパッチ内）も合わせて変更すること。
    admob: {
      testing: true,
      bannerAdId: 'ca-app-pub-3940256099942544/6300978111', // Androidバナー（テスト）
      interstitialAdId: 'ca-app-pub-3940256099942544/1033173712' // Androidインタースティシャル（テスト、未使用・将来用）
    },
    // 課金: Play Consoleで商品登録後に実際の商品IDへ差し替える
    purchases: {
      productIds: ['app.dotreversi.remove_ads'] // プレースホルダ（買い切り想定）
    }
  };

  var Cap = window.Capacitor;
  var isNative = !!(Cap && typeof Cap.isNativePlatform === 'function' && Cap.isNativePlatform());

  // --- 4の下準備: AudioContext生成を捕捉する ---
  // 本体はWeb Audio API（oscillator）でBGM/効果音を鳴らし、AudioContextは
  // 本体クロージャ内にあるため外から触れない。コンストラクタを包んで
  // 生成されたインスタンスを記録し、バックグラウンド時にsuspendできるようにする。
  // ※このファイルは本体スクリプトより前に読み込むこと（index.htmlの<head>内）。
  var audioContexts = [];
  if (isNative) {
    ['AudioContext', 'webkitAudioContext'].forEach(function (name) {
      var Orig = window[name];
      if (!Orig || Orig.__dotReversiWrapped) return;
      var Wrapped = function () {
        var ctx = new Orig();
        audioContexts.push(ctx);
        return ctx;
      };
      Wrapped.prototype = Orig.prototype;
      Wrapped.__dotReversiWrapped = true;
      window[name] = Wrapped;
    });
  }

  if (!isNative) return; // Web版ではここまで（何もしない）

  function plugin(name) {
    if (Cap.Plugins && Cap.Plugins[name]) return Cap.Plugins[name];
    if (typeof Cap.registerPlugin === 'function') return Cap.registerPlugin(name);
    return null;
  }

  // --- 1. 縦画面固定 ---
  try {
    var ScreenOrientation = plugin('ScreenOrientation');
    if (ScreenOrientation && ScreenOrientation.lock) {
      ScreenOrientation.lock({ orientation: 'portrait' }).catch(function () {});
    }
  } catch (e) {}

  // --- 4. バックグラウンドでBGMを止める ---
  var suspendedContexts = [];
  var pausedMedia = [];
  function pauseAudio() {
    suspendedContexts = [];
    audioContexts.forEach(function (ctx) {
      if (ctx.state === 'running') {
        suspendedContexts.push(ctx);
        ctx.suspend().catch(function () {});
      }
    });
    pausedMedia = [];
    document.querySelectorAll('audio, video').forEach(function (el) {
      if (!el.paused) {
        pausedMedia.push(el);
        el.pause(); // 再生位置は保持される
      }
    });
  }
  function resumeAudio() {
    // 自分が止めたものだけ再開する（本体側のミュート状態と競合しない）
    suspendedContexts.forEach(function (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    });
    suspendedContexts = [];
    pausedMedia.forEach(function (el) {
      var p = el.play();
      if (p && p.catch) p.catch(function () {});
    });
    pausedMedia = [];
  }
  try {
    var App = plugin('App');
    if (App && App.addListener) {
      App.addListener('appStateChange', function (state) {
        if (state && state.isActive) resumeAudio();
        else pauseAudio();
      });
    }
  } catch (e) {}

  // --- 2. AdMobテスト広告 ---
  // 広告除去の購入状態（本体は isAdsRemoved()/adsRemoved と
  // 'dotreversi:ads-updated' イベント、refreshDotReversiBillingUI() を参照する）
  var ADS_REMOVED_KEY = 'dotreversi.adsRemoved';
  var adsRemoved = false;
  try { adsRemoved = window.localStorage.getItem(ADS_REMOVED_KEY) === '1'; } catch (e) {}

  function notifyAdsUpdated() {
    try { window.dispatchEvent(new Event('dotreversi:ads-updated')); } catch (e) {}
    try {
      if (typeof window.refreshDotReversiBillingUI === 'function') {
        window.refreshDotReversiBillingUI();
      }
    } catch (e) {}
  }

  function hideBanner() {
    var AdMob = plugin('AdMob');
    if (!AdMob) return;
    var fn = AdMob.removeBanner || AdMob.hideBanner;
    if (fn) {
      try {
        var p = fn.call(AdMob);
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
  }

  function setAdsRemoved(value) {
    adsRemoved = !!value;
    try {
      if (adsRemoved) window.localStorage.setItem(ADS_REMOVED_KEY, '1');
      else window.localStorage.removeItem(ADS_REMOVED_KEY);
    } catch (e) {}
    if (window.DotReversiNative) window.DotReversiNative.adsRemoved = adsRemoved;
    if (adsRemoved) hideBanner();
    notifyAdsUpdated();
  }

  function initAdMob() {
    if (adsRemoved) return Promise.resolve(); // 購入済みなら広告を出さない
    var AdMob = plugin('AdMob');
    if (!AdMob) return Promise.resolve();
    return AdMob.initialize({ initializeForTesting: CONFIG.admob.testing })
      .then(function () {
        return AdMob.showBanner({
          adId: CONFIG.admob.bannerAdId,
          adSize: 'ADAPTIVE_BANNER',
          position: 'BOTTOM_CENTER',
          margin: 0,
          isTesting: CONFIG.admob.testing
        });
      })
      .catch(function (e) { console.warn('[native-init] AdMob:', e); });
  }

  // --- 3. 課金（広告除去・買い切り） ---
  // 本体側からは window.DotReversiNative.buyRemoveAds() / restorePurchases() を呼ぶ。
  // buyRemoveAds() は成功時に true を返す（本体がその値で適用を判定する）。
  var NativePurchases = plugin('NativePurchases');
  var REMOVE_ADS_ID = CONFIG.purchases.productIds[0];

  function isValidPurchase(p) {
    if (!p || p.productIdentifier !== REMOVE_ADS_ID) return false;
    // Android: purchaseState が PURCHASED（または '1'）なら有効。
    // isAcknowledged は restorePurchases() 実行後に付くため、ここでは必須にしない。
    return p.purchaseState === 'PURCHASED' || p.purchaseState === '1' ||
      p.purchaseState === 1 || p.purchaseState === undefined;
  }

  function checkOwned() {
    if (!NativePurchases || !NativePurchases.getPurchases) return Promise.resolve(false);
    return NativePurchases.getPurchases({ productType: 'inapp' })
      .then(function (r) {
        var list = (r && r.purchases) || [];
        var owned = list.some(isValidPurchase);
        // 見つかったときだけ true にする。空/失敗で既存の購入状態を消さない
        // （サイドロード版や一時的な取得失敗で広告が復活しないように）。
        if (owned) setAdsRemoved(true);
        return owned;
      })
      .catch(function (e) {
        console.warn('[native-init] getPurchases:', e);
        return false;
      });
  }

  function initPurchases() {
    if (!NativePurchases) return Promise.resolve();
    return NativePurchases.isBillingSupported()
      .then(function (r) {
        if (!r || !r.isBillingSupported) return;
        return NativePurchases.getProducts({
          productIdentifiers: CONFIG.purchases.productIds,
          productType: 'inapp'
        }).then(function (r2) {
          if (r2 && r2.products) console.log('[native-init] products:', r2.products);
        });
      })
      .then(function () {
        // 起動時に未承認の購入を承認し、所有状態を反映する
        if (NativePurchases.restorePurchases) {
          return NativePurchases.restorePurchases().catch(function () {});
        }
      })
      .then(checkOwned)
      .catch(function (e) { console.warn('[native-init] purchases init:', e); });
  }

  window.DotReversiNative = {
    isNative: true,
    adsRemoved: adsRemoved,
    isAdsRemoved: function () { return adsRemoved; },
    buyRemoveAds: function () {
      if (adsRemoved) return Promise.resolve(true);
      if (!NativePurchases) return Promise.reject(new Error('NativePurchases unavailable'));
      return NativePurchases.purchaseProduct({
        productIdentifier: REMOVE_ADS_ID,
        productType: 'inapp',
        quantity: 1
      }).then(function (tx) {
        if (!isValidPurchase(tx)) return false;
        // 未承認なら承認する（3日以内に承認しないと自動返金される）
        var ack = Promise.resolve();
        if (tx.purchaseToken && tx.isAcknowledged !== true &&
            NativePurchases.acknowledgePurchase) {
          ack = NativePurchases.acknowledgePurchase({ purchaseToken: tx.purchaseToken })
            .catch(function (e) { console.warn('[native-init] acknowledge:', e); });
        }
        return ack.then(function () {
          setAdsRemoved(true);
          return true;
        });
      });
    },
    restorePurchases: function () {
      if (!NativePurchases) return Promise.reject(new Error('NativePurchases unavailable'));
      return NativePurchases.restorePurchases()
        .then(checkOwned)
        .then(function () { return adsRemoved; });
    }
  };

  function start() {
    // 購入済みユーザーにバナーが一瞬出ないよう、所有確認を先に待つ（最大3秒）
    var timeout = new Promise(function (resolve) { setTimeout(resolve, 3000); });
    Promise.race([initPurchases(), timeout]).then(function () {
      notifyAdsUpdated();
      initAdMob();
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
