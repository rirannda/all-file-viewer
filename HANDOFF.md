# ミルファイル 開発引き継ぎ

## 別のチャットで最初に伝えること

> GitHub の rirannda/android-all-file-viewer にある Android 用ファイルビューア「ミルファイル」の開発を引き継いでください。まず main の HANDOFF.md、README.md、git status と最新リリースを確認してください。日本語 UI、閲覧専用、通信権限なしを維持してください。全拡張子のサンプルは samples/ にあり、アプリに同梱する見本は7件だけです。既存アプリを更新できる署名鍵を使い、鍵の内容やパスワードをチャットや Git に出さないでください。

- [リポジトリ](https://github.com/rirannda/android-all-file-viewer) ・ [リリース](https://github.com/rirannda/android-all-file-viewer/releases) ・ [サンプル](https://github.com/rirannda/android-all-file-viewer/tree/main/samples)
- ここでの実装基準は v1.1.0、versionCode 2。パッケージは `io.github.rirannda.milfile`。Android 8.0（API 26）以降、compileSdk と targetSdk は35。言語は Java 17 と JavaScript、Android Gradle Plugin 8.9.2、Gradle 8.11.1。
- 新しい環境では `git clone https://github.com/rirannda/android-all-file-viewer.git` で取得します。既存の作業環境では先に `git status --short --branch`、`git remote -v`、`git fetch origin --tags`、`git log -5 --oneline --decorate` を確認し、未コミット変更を残してください。配布用の dist/v… ブランチは開発用の履歴と別です。

## コードを探す

Java の起点は [app/src/main/java/io/github/rirannda/milfile](app/src/main/java/io/github/rirannda/milfile/) です。

| ファイル | 責務 |
| --- | --- |
| MainActivity.java、Screen.java | ホーム画面、ファイル選択、最大12件の履歴、説明、共通 UI。内蔵サンプルの表示名と順序は MainActivity.SAMPLES と表示ループ |
| ViewerActivity.java | ACTION_VIEW / SEND、内蔵サンプルの実ファイル名、表示切替、戻る、アーカイブの親子、読み込みのキャンセル。世代が古い結果を画面に戻さない |
| Format.java、Document.java | 拡張子・MIME・先頭バイトの判定。通常は選択した内容をアプリ専用キャッシュのランダムな名前にコピー。ZIP ベースの形式は sniff の条件に注意 |
| ReaderView.java、TextData.java、GridData.java、Office.java | テキスト、文字コード、表、SQLite、本文の抽出、旧 WebView 用の OOXML 展開。Office.java は簡易表示にも使用 |
| Pictures.java、Player.java、Archives.java | PDF のページ描画、画像、音声・動画、圧縮ファイル。アーカイブ項目名を出力先パスに使わない |
| LocalPreview.java | 固定の HTTPS オリジンで同梱資産と選択された1件だけを WebView に供給。外部通信・ファイル URL・任意の画面遷移を拒否。PDF だけを小分けに受信し、Pictures に渡す |
| [preview/](preview/) | reader.js が図面・モデル解析、jwc.js が DOS 版 JWC、drawing.js が2D、model.js と projection.js が3D。viewer.js は操作と UI。print.js が変換処理を管理。office.js と typst.js は Worker |
| [app/src/main/assets/preview/](app/src/main/assets/preview/) | 配布用 JS・Wasm・フォント・ライセンスと手書きの HTML・CSS。JS は preview/ で修正し再生成する。HTML・CSS はこのディレクトリで編集 |
| [samples/README.md](samples/README.md) | 186拡張子の実例、テストの観点、外部ファイルの出典。ここは APK に含まれない |
| [app/build.gradle](app/build.gradle) | バージョン、署名設定、ライブラリ。UI のバージョン表記は MainActivity.about にもある |

## 手元で再現する

Android SDK Platform 35、Build Tools 35.0.0、JDK 17 を用意し、ANDROID_HOME を設定します。初回は依存関係の取得にネットワークが必要です。ダウンロード済みの資産はリポジトリに含んでいるので、通常の Android ビルドに npm は不要です。

```sh
python3 tools/check-samples.py
./gradlew testDebugUnitTest lintRelease assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

署名の異なるデバッグ版は配布版と別の端末・エミュレーターで試します。上書きに失敗しても、ユーザーのデータが入った既存アプリを削除しないでください。

図面・3D・Office・Typst を変更した場合は Node.js 24 で次を実行します。テストは APK に入る生成済みコードに対して行います。

```sh
cd preview
npm ci --ignore-scripts
npm run build
npm test
cd ..
git diff --stat
./gradlew testDebugUnitTest lintRelease assembleDebug
```

- npm のバージョンは package-lock.json に固定。現在は ezpzfile-cad 0.1.0、reamkit 1.37.1、Typst.ts Web Compiler 0.7.0。変更時はライセンス、Wasm の更新、Chromium 互換性も見直してください。
- compiler-host.js は Typst の仮想ファイルシステム用の固定コールバックを置き換えます。コンパイラ更新時に見直し、外部ファイルの参照や任意の JavaScript 文字列の実行を許可しないでください。
- legacy-office.mjs は古い WebView 向けのビルド時変換を行います。Android 9 では OOXML の展開と PDF フォント圧縮の互換性、図面ではハードウェア描画で白紙になる現象に注意します。

## 検証する

1. ホームから DXF を開き、寸法・家具・部屋名が見えること、レイヤー非表示、ズーム、回転、全体表示を確認します。GLB は屋根や植栽が見えること、ドラッグ、視点、ワイヤーフレーム、2本指操作を確認します。要素数だけ出て白紙になる不具合があったので画面も確認します。
2. DOCX を開き、設計メモの日本語と表の色を確認します。メニューで本文の簡易表示に変更します。samples/ の DOC、XLS、PPT と現行形式も開き、シート、複数ページ、戻る操作を確認します。
3. 新しい Android System WebView で面積計算の .typ を開き、数式と 63.2 m²、ソース表示を確認します。閉じ括弧を欠いた文書や外部ファイル参照に対するエラーと復帰も確認します。
4. 未知形式、ZIP 内ファイル、文字コード変更、ファイル選択や共有、画面回転、長い処理中の「戻る」、履歴の消去も確認します。Android のテストは [app/src/test](app/src/test/) にあります。

追加の形式は Format.java と画面の分岐、サンプル、README の拡張子表、FormatTest の件数をセットで更新します。tools/check-samples.py が漏れと重複を検出します。

## 制限と次の確認候補

- 186は登録した拡張子の数です。すべての版や内容を読める保証はありません。図面・3D・Office は32 MiB、Typst は2 MiB、変換 PDF は32 MiBまで。その他の制限は README にあります。
- CAD は表示用です。JWC の線種・色・文字配置、DWG の一部要素、IPT・SKP などの形状に欠落があり得ます。外部ファイルを参照する部品やテクスチャは読みません。CAD のテストは形状の存在を検査します。精密な寸法や見た目の一致は別途検証が必要です。
- Office のページ表示はレイアウトを近似します。暗号化、マクロ実行、外部参照、複雑な図表や再計算は保証しません。ODF・EPUB は従来の簡易表示です。
- Typst は単一の UTF-8 文書に限定。日本語には BIZ UDPGothic、数式には New Computer Modern Math などを同梱。WebAssembly に対応した新しい WebView で確認してください。外部パッケージ・画像・フォントの追加は未対応です。
- v1.1.0 の検証には Robolectric API 35、Android 9 エミュレーター、Chromium と Node.js を使用しました。Typst の PDF と日本語は Chromium で確認しました。Android 実機での全件確認は未実施です。次回は現行の Android 実機での Typst と長い Office 文書の確認を優先してください。

## 署名とリリース

1. 前回より大きい versionCode、versionName、アプリ内ヘルプ、README、引き継ぎ資料を更新します。APK の署名には既存の PKCS#12 と同じ鍵（エイリアス milfile）を使います。署名証明書の SHA-256 は `6ca8bf24bf4ff4b733fb1bcb47b1f3902da1da3f2ffdb70b4884802bac384417` です。
2. 署名ファイルはリポジトリ外に保管します。管理者が安全に設定した MILFILE_KEYSTORE（絶対パス）と MILFILE_STORE_PASSWORD（ストアと鍵で共通）を使います。秘密鍵やパスワードは Git、リリース、チャットには含めません。新環境には自動で移りません。見つからない場合は管理者のバックアップを確認し、新しい鍵で更新版を公開しないでください。
3. 署名済み APK をビルドし、証明書・権限・パッケージ・バージョンを検査します。署名設定がないと未署名 APK になります。

```sh
./gradlew testDebugUnitTest lintRelease assembleRelease
apk=app/build/outputs/apk/release/app-release.apk
bt="$ANDROID_HOME/build-tools/35.0.0"
"$bt/apksigner" verify --verbose --print-certs "$apk"
"$bt/aapt" dump badging "$apk" | head
"$bt/aapt" dump permissions "$apk"
```

4. リリースを依頼された場合は、変更をコミットし、リモートの main との整合を確認して push します。対象 SHA を指定してドラフトを作成し、署名済み APK・SHA-256・サンプル集を添付します。バージョンは実際の新しい番号に置き換えてください。

```sh
V=1.2.0
cp "$apk" "/tmp/Milfile-$V.apk"
git archive --format=zip -o "/tmp/Milfile-$V-samples.zip" HEAD samples
(cd /tmp && sha256sum "Milfile-$V.apk" > "Milfile-$V.apk.sha256")
gh release create "v$V" --draft --target "$(git rev-parse HEAD)" --title "ミルファイル v$V" --notes-file /tmp/release-notes.md
gh release upload "v$V" "/tmp/Milfile-$V.apk" "/tmp/Milfile-$V.apk.sha256" "/tmp/Milfile-$V-samples.zip"
gh release view "v$V" --json assets,isDraft,targetCommitish
```

5. 直接アップロードが使えない環境では、v1.1.0 の配布用ブランチ dist/v1.1.0 の .github/workflows/attach.yml を参考に、署名済み配布物のみを置いた新しい dist/v… を使えます。対象リポジトリ・版・SHA-256・ドラフト状態を確認し、ブランチ作成時だけ添付します。秘密鍵をワークフローに渡す必要はありません。
6. 添付物と対象コミットを確認してから `gh release edit "v$V" --draft=false --latest` で公開します。公開後にタグと SHA を照合し、ダウンロードした APK を sha256sum と apksigner で再確認します。
