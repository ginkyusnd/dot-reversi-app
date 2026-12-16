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
  function initAdMob() {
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

  // --- 3. 課金プラグイン初期化（雛形） ---
  // 本体側からは window.DotReversiNative.buyRemoveAds() / restorePurchases() を呼ぶ想定。
  var NativePurchases = plugin('NativePurchases');
  function initPurchases() {
    if (!NativePurchases) return Promise.resolve();
    return NativePurchases.isBillingSupported()
      .then(function (r) {
        if (!r || !r.isBillingSupported) return;
        return NativePurchases.getProducts({
          productIdentifiers: CONFIG.purchases.productIds,
          productType: 'inapp'
        });
      })
      .then(function (r) {
        if (r && r.products) console.log('[native-init] products:', r.products);
      })
      .catch(function (e) { console.warn('[native-init] purchases init:', e); });
  }

  window.DotReversiNative = {
    isNative: true,
    buyRemoveAds: function () {
      if (!NativePurchases) return Promise.reject(new Error('NativePurchases unavailable'));
      return NativePurchases.purchaseProduct({
        productIdentifier: CONFIG.purchases.productIds[0],
        productType: 'inapp',
        quantity: 1
      });
    },
    restorePurchases: function () {
      if (!NativePurchases) return Promise.reject(new Error('NativePurchases unavailable'));
      return NativePurchases.restorePurchases();
    }
  };

  function start() {
    initAdMob();
    initPurchases();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
