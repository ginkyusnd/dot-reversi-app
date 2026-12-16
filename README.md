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
