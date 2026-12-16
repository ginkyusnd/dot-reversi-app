# DOT REVERSI（Androidアプリ版）

単一HTMLゲーム「DOT REVERSI」を [Capacitor](https://capacitorjs.com/) で包んで
Androidアプリ化したプロジェクトです。
GitHubにpushすると、GitHub Actionsが自動でAPK（debug版）をビルドします。

- アプリ名: DOT REVERSI
- パッケージ名（appId）: `app.dotreversi`
- ゲーム本体: `www/index.html`（単一HTMLファイル）
- Web版: https://dot-reversi.netlify.app/

## ビルド方法（GitHub Actions・推奨）

このリポジトリをGitHubにpushするだけで、自動でビルドが始まります。

1. `main` ブランチにpushする（またはGitHubの **Actions** タブから
   「Build Android APK」を選んで **Run workflow** で手動実行）
2. Actionsが Node.js 24 / JDK 21 / Android SDK をセットアップし、
   `npm ci` → `npx cap sync android`（`android/` がなければ `npx cap add android`）
   → `./gradlew assembleDebug` の順に実行します
3. 数分でビルドが終わり、APKが成果物（artifact）として保存されます

自分のPCにAndroid StudioやJDKを入れる必要はありません。

## APKの入手方法

1. GitHubのリポジトリページで **Actions** タブを開く
2. 一番上の（最新の）「Build Android APK」の実行結果をクリック
3. ページ下部の **Artifacts** から `dot-reversi-debug-apk` をダウンロード
4. zipを展開すると `app-debug.apk` が入っています

artifactの保存期間は30日です。期限切れの場合はActionsから再実行してください。

## スマホへのインストール方法

1. `app-debug.apk` をスマホに送る（Googleドライブ、メール、USBケーブルなど）
2. スマホでAPKファイルを開く
3. 「提供元不明のアプリ」のインストール許可を求められたら、
   そのアプリ（ファイルマネージャーやブラウザ）に対して許可する
4. インストールをタップ。ホーム画面に「DOT REVERSI」が追加されます

これは署名なしのdebug APKなので、Google Playストア経由の配布はできません。
自分のスマホや身近な人への直接インストール用です。
Playストアに出す場合は、署名鍵（keystore）を作ってreleaseビルド（AAB）に
切り替える必要があります。

## バージョンアップ時の更新手順

ゲーム本体を更新したら、`www/index.html` を新しいHTMLで置き換えてpushするだけです。

```bash
# 新しいHTMLを www/index.html に上書きコピーしてから
git add www/index.html
git commit -m "Update DOT REVERSI"
git push
```

push後にActionsが自動で新しいAPKをビルドします。
スマホに新しいAPKを上書きインストールすれば更新完了です
（同じパッケージ名・同じdebug署名なので、データを消さずに上書きできます）。

アプリのバージョン番号を上げたい場合は `android/app/build.gradle` の
`versionCode`（整数、1ずつ増やす）と `versionName`（表示用、例: "1.1"）を
編集してからpushしてください。

## ローカルでビルドする場合（参考）

必要なもの: Node.js 24以上、JDK 21、Android SDK（platform 37）

```bash
npm install
npx cap sync android
cd android
./gradlew assembleDebug
# APKは android/app/build/outputs/apk/debug/app-debug.apk
```

## フォルダ構成

```
.
├── www/
│   └── index.html                  # ゲーム本体（単一HTML）
├── capacitor.config.ts             # Capacitor設定（appId / appName / webDir）
├── package.json
├── android/                        # Capacitorが生成したAndroidプロジェクト
└── .github/workflows/
    └── build-android.yml           # APK自動ビルド
```

## ネイティブ付帯機能（www/native-init.js）

本体コードとは分離し、`www/native-init.js` で初期化する。Web版では何もしない。

- 縦画面固定: `@capacitor/screen-orientation` で起動時に portrait 固定。
  さらにワークフローで AndroidManifest の MainActivity に
  `android:screenOrientation="portrait"` をパッチする（二重固定）。
- アプリアイコン: `assets/icon-only.png` / `icon-foreground.png` /
  `icon-background.png` から、ワークフローで `@capacitor/assets generate --android`
  が各密度の ic_launcher / ic_launcher_round / adaptive icon を生成する。
  アイコンを変えるときは assets/ の3枚を差し替える。
- AdMobテスト広告: `@capacitor-community/admob`。Google公式テストIDで
  バナー表示中（アプリID `ca-app-pub-3940256099942544~3347511713` は
  ワークフローの AndroidManifest パッチ内、広告ユニットIDは native-init.js の CONFIG）。
- 課金: `@capgo/native-purchases`（Google Play Billing）。
  商品IDはプレースホルダ `app.dotreversi.remove_ads`。
  本体からは `window.DotReversiNative.buyRemoveAds()` /
  `restorePurchases()` を呼ぶ。
- バックグラウンドでBGM停止: `@capacitor/app` の appStateChange で、
  Web Audio の AudioContext を suspend し、audio/video 要素を pause する。
  復帰時は自分が止めたものだけ再開する。

## 本番移行時にやること

### AdMob
1. AdMob管理画面でアプリを登録し、アプリIDと広告ユニットID（バナー等）を発行。
2. `.github/workflows/build-android.yml` のパッチ内 `ADMOB_APP_ID` を自分のアプリIDに差し替え。
3. `www/native-init.js` の CONFIG.admob のIDを差し替え、`testing: false` にする。
4. app-ads.txt の設置、プライバシーポリシー、同意管理（UMP）の要否を確認。

### 課金（Google Play Console）
1. Play Console でアプリを作成（パッケージ名 `app.dotreversi`）。
2. 「収益化 > 商品 > アプリ内商品」で商品を登録し、商品IDを
   `www/native-init.js` の CONFIG.purchases.productIds に反映。
3. リリース署名鍵（keystore）を作成し、署名付き AAB をビルドする
   ワークフローを追加（現行は debug APK のみ。Play配布には AAB + 署名必須）。
4. 内部テストトラックに AAB をアップロードし、ライセンステスターで購入テスト。
5. 購入の承認（acknowledge）・消費（consume）の扱いと、購入状態の
   検証方法（クライアントのみかサーバー検証か）を決める。
