# all-file-viewer 開発引き継ぎ

## 別のチャットで最初に伝えること

> GitHub の rirannda/all-file-viewer にある Android・Windows・Linux・iOS 向けファイルビューア「all-file-viewer」の開発を引き継いでください。まず main の HANDOFF.md、README.md、git status と最新リリースを確認してください。日本語 UI、閲覧専用、端末内処理、Android の通信権限なしを維持してください。全拡張子のサンプルは samples/ にあり、内蔵見本は Android 7件、PC・Web 9件です。既存アプリを更新できる署名鍵を使い、鍵の内容やパスワードをチャットや Git に出さないでください。

- [リポジトリ](https://github.com/rirannda/all-file-viewer) ・ [リリース](https://github.com/rirannda/all-file-viewer/releases) ・ [サンプル](https://github.com/rirannda/all-file-viewer/tree/main/samples)
- ここでの実装基準は v1.4.0、versionCode 9。パッケージは `io.github.rirannda.milfile`。Android 8.0（API 26）以降、compileSdk と targetSdk は35。言語は Java 17 と JavaScript、Android Gradle Plugin 8.9.2、Gradle 8.11.1。
- 新しい環境では `git clone https://github.com/rirannda/all-file-viewer.git` で取得します。既存の作業環境では先に `git status --short --branch`、`git remote -v`、`git fetch origin --tags`、`git log -5 --oneline --decorate` を確認し、未コミット変更を残してください。配布用の dist/v… ブランチは開発用の履歴と別です。

## PC・Web とリリースの流れ

- [desktop/README.md](desktop/README.md) に Windows・Linux と iOS（Safari の PWA）の実装、検証、ビルド手順があります。iOS 用の署名済み IPA や Xcode プロジェクトはありません。配布先は [GitHub Releases](https://github.com/rirannda/all-file-viewer/releases) と [GitHub Pages](https://rirannda.github.io/all-file-viewer/) です。公開先の変更を依頼されていない限り GitHub を使います。
- リポジトリは rirannda/all-file-viewer に移動済みです。Pages のパスは /all-file-viewer/ です。Android の上書き更新のため、従来のパッケージ ID と署名鍵を維持しました。画面表示とダウンロードファイルは `all-file-viewer` に統一しています。
- v1.2.0 では Android のテスト20件、lint、署名済み APK、共有プレビューのテスト5件、PC・Web のテスト6件、全186拡張子の照合を実施。Windows と Linux の各 x64 で同梱サンプル7件の起動検査、GitHub Pages の主要ファイルの一致も [GitHub Actions](https://github.com/rirannda/all-file-viewer/actions/runs/48957525898) で確認しました。スマホ幅の Chromium では HTTPS のオフライン保存後に再読み込みし、Python、TypeScript、DOCX、Typst を表示しました。実際の iPhone・iPad では未確認です。
- 次回の確認候補は iOS の Safari とインストールした PWA でのファイル選択、ページ移動、オフラインでの再起動、実機 Android での長い Office 文書と Typst です。Windows・Linux では OS の WebView 更新時に実機での表示を再検証します。

## v1.4.0 の開発と検証

- README は現行の使い方と制限、[CHANGELOG](CHANGELOG.md) と GitHub Releases は変更履歴を担当します。
- Windows は `desktop/native/Windows.cs` と WebView2、Linux は `desktop/native/linux.c` と WebKitGTK 4.1 です。ホストの通信・ビルド・テスト条件は [PC 版の資料](desktop/README.md) を参照してください。Ubuntu 24.04 の CI では bwrap の名前空間作成が拒否されたため、サンドボックスを有効にしたまま Ubuntu 22.04 で検証・ビルドしています。
- 共通の拡張子リストは Format.java、説明は app/src/main/assets/guide.tsv。Android の FormatGuide.java と desktop/helpers.js の searchFormats の検索条件を揃えます。
- PSD・PSB は preview/photoshop.js の合成画像デコーダー、IDML は preview/adobe.js を使います。AI は先頭の PDF ヘッダーで判定して PDF 表示に渡します。サンプルは tools/adobe-samples.py で再生成できます。AI・IDML の最小サンプルに加え、実際に Adobe 製品で保存した複数ページ・複数レイヤー・透過付きファイルも次の確認候補です。
- `python3 tools/check-samples.py` で226拡張子を照合し、`python3 tools/check-special.py` で専用表示と PDF 互換 AI の計47形式を検査します。PC は desktop/package.py 内で55件、モバイルとブラウザーは [検証用ブランチ](https://github.com/rirannda/all-file-viewer/tree/qa/v1.4.0/qa) で確認します。

## v1.3.3 のメディア互換性

- Android は Player.java で MediaPlayer.SEEK_CLOSEST を使います。移動完了通知の直後だけで判定せず、一時停止中のシーク後に再開し、250ミリ秒後の時刻も確認します。ViewerActivity と LocalPreview はアプリ内の一時ファイルを使って、変換後も従来の回転・拡大や再生操作を維持します。
- Android 専用ページは app/src/main/assets/media/media.html、Workerのコマンドは同ディレクトリの transcode.js です。AVIF は @jsquash/avif、DNG は desktop/bitmap.js、動画は WebView 83 でも使用できる非SIMD版 @ffmpeg/core-st を使用します。WebView の通信先はパッケージ内の固定パスと開いたデータだけです。
- desktop で npm ci --ignore-scripts を実行後、node build-android.mjs で media.js とデコーダー、ライセンスを再生成します。変更するソースは desktop/android-media.js、bitmap.js、android-media-notices.txt です。Android の生成物もGitに含めます。Web 版は従来通り npm run build と npm test を使います。
- Web は desktop/renderers.js でまずブラウザーの再生機能を試し、失敗時に media-worker.js に一度だけ変換を依頼します。H.264 が使えない場合はVP8とOpusのWebMを出力します。TypeScript と動画の .ts は区別します。
- [v1.3.3 検証用ブランチ](https://github.com/rirannda/all-file-viewer/tree/qa/v1.3.3/qa) と [v1.3.2 比較表](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/qa/RESULTS.md) にモバイルとブラウザーの再現手順があります。検証用の一時署名を配布に使用しないでください。

## v1.3.2 の PC・Web メディア対応

- WBMP・HEIC・HEIF・DNG・TS・MPG・MPEG・AMR・RTTTL・iMelody の表示または再生を改善。Android はバージョン更新のみです。専用処理の入口は desktop/renderers.js の showImage、showMedia、decodeMedia、実装は desktop/media-worker.js、bitmap.js、ringtone.js にあります。
- 当時の desktop の npm test は9件、パッケージ検査は51サンプルです。画像の寸法・画素値と動画の再生・シークも確認します。検査用ファイルと checks.json はテスト後に取り除きます。署名、APK、ソース側のサンプル集の扱いは従来どおりです。
- sun.ts は音声なしの H.264 です。音声付きの確認には H.264/AAC と MPEG-2/MP2 の短い TS も用意してください。TypeScript は desktop/test.mjs で別途判定を検査しています。Service Worker のオフライン保存と WebAssembly の配信も確認してください。

## v1.3.1 の MIDI プレーヤー

- 既存の mid と midi を専用の MIDI 分類へ移しました。全222拡張子のうち専用プレビューは43拡張子です。拡張子のない入力でも MThd ヘッダーや対応 MIME を使って判定します。
- [midi-file.js](preview/midi-file.js) が SMF 0・1 を読み、トラック統合・テンポ変更・シーク時の状態復元を担当します。ファイルから受け取るシステムメッセージを外部機器へ送る機能はありません。[midi.js](preview/midi.js) はユーザーの再生操作で WebAudio TinySynth を起動します。アプリを離れたときに Android は afv-pause イベント、ブラウザーでは visibilitychange で一時停止します。
- preview の npm test ではテンポ、ランニングステータス、ペダル、破損データ等を検査します。desktop のビルド後に tools/check-special.py で両サンプルの音声信号と一時停止・シークを検査します。実機では特に着信、画面消灯、イヤホンの切り替え、バックグラウンド移行後の音を確認してください。

## v1.3.0 の専用プレビュー

- Android のテスト21件と lint、共通プレビューのテスト6件、PC・Web のテスト7件、全222拡張子の照合を実施しました。スマホ幅の Chromium で41形式を開き、オフライン再読み込み後も KMZ・MXL・KIF・NPZ・ICS・HAR・DOC・ODT・DOCX を確認しました。Android と iOS の実機では未確認です。

- 登録222拡張子。新規36と既存5（GPX・KML・OPML・ICS・VCF）の計41拡張子を10分類に分けました。対応表と制限は [README](README.md) にあります。
- [special.js](preview/special.js) が入力を振り分け、[panel.js](preview/panel.js) が表示部品と入力処理を提供します。地図は track、棋譜は board、五線譜は score、ツリーと家系図は tree、予定・連絡先・明細は personal、配列と通信・波形は data です。楽譜に abcjs と OpenSheetMusicDisplay、棋譜に tsshogi と chess.js を使用しています。
- Android は Format.special() → ViewerActivity → LocalPreview の許可リストを経由し、同梱の special.html が data を読みます。PC・Web は showFrame から同一オリジンのフレームにバイト列を渡します。追加時には ZIP 形式の自動判定と、PC・Web 側の helpers.js、app.js の分岐も確認してください。
- preview で npm ci --ignore-scripts と npm run build を実行し、生成した special.js と楽譜用 score.js をコミットしてください。special.html と special.css は app/src/main/assets/preview にあるファイルを直接編集します。依存先を変更したら ThirdParty.txt の通知も更新します。
- desktop でビルド後、ルートで `python3 tools/check-special.py` を実行してください。Python Playwright と Chromium が必要です。AFV_SCREENSHOTS に既存のディレクトリを指定すると各形式の画面も保存します。機内モードでは KMZ と MXL も開いてください。ファイル形式を指定する URL のフラグメントは Service Worker のキャッシュ照合時に除外します。
- 将来の改善候補は複数対局・分岐の選択、座標系と属性表を伴う SHP、繰り返し予定や時差の処理、FITS の拡張 HDU です。

## v1.2.1 の文書表示

- Android と PC・Web とも ODT を PRINT に振り分け、拡張子を変換 Worker に渡します。Android の ViewerActivity と PC・Web の app.js は本文の簡易表示への切替を維持しています。ODS・ODP の既存動作は変更しません。
- [word-layout.mjs](preview/word-layout.mjs) は固定バージョンの reamkit にビルド時に適用する補正です。DOC の文字色・行間・表・空段落、日本語の自動行間を扱います。依存の更新で適用位置が合わないとビルドが停止します。変更は node_modules に直接書かず、このファイルで管理してください。
- [odt.js](preview/odt.js) と [odt-style.js](preview/odt-style.js) は ODT の ZIP 内の content.xml、styles.xml、Pictures/ の PNG・JPEG を使い、同じ変換ライブラリ用の文書モデルを生成します。外部リソースや DTD は読み込みません。各ファイル最大8 MiB、対象の合計24 MiB、最大16,000セルなどの制限を設けています。
- サンプル三形式と画像・セル結合・改ページを含むテスト文書の見た目を検査するには、プレビューを再生成後にリポジトリ直下で `python3 tools/check-office-layout.py` を実行します。PyMuPDF と Node.js 24 が必要です。変換後の見出し色・セル位置・行高・ページ数も検査します。実機では印刷プレビューと簡易表示の往復、拡大、ページ移動も確認してください。

## コードを探す

Java の起点は [app/src/main/java/io/github/rirannda/milfile](app/src/main/java/io/github/rirannda/milfile/) です。

| ファイル | 責務 |
| --- | --- |
| MainActivity.java、Screen.java | ホーム画面、ファイル選択、最大12件の履歴、説明、共通 UI。内蔵サンプルの表示名と順序は MainActivity.SAMPLES と表示ループ |
| ViewerActivity.java | ACTION_VIEW / SEND、内蔵サンプルの実ファイル名、表示切替、戻る、アーカイブの親子、読み込みのキャンセル。世代が古い結果を画面に戻さない |
| Format.java、Document.java | 拡張子・MIME・先頭バイトの判定。通常は選択した内容をアプリ専用キャッシュのランダムな名前にコピー。ZIP ベースの形式は sniff の条件に注意 |
| Syntax.java | Android のソース表示。最大262,144文字・12,000スパン。テキスト選択と検索を維持。PC・Web は desktop/highlight.js で言語を追加 |
| ReaderView.java、TextData.java、GridData.java、Office.java | テキスト、文字コード、表、SQLite、本文の抽出、旧 WebView 用の OOXML 展開。Office.java は簡易表示にも使用 |
| Pictures.java、Player.java、Archives.java | PDF のページ描画、画像、音声・動画、圧縮ファイル。アーカイブ項目名を出力先パスに使わない |
| LocalPreview.java | 固定の HTTPS オリジンで同梱資産と選択された1件だけを WebView に供給。外部通信・ファイル URL・任意の画面遷移を拒否。PDF だけを小分けに受信し、Pictures に渡す |
| [preview/](preview/) | reader.js が図面・モデル解析、jwc.js が DOS 版 JWC、drawing.js が2D、model.js と projection.js が3D。viewer.js は操作と UI。print.js が変換処理を管理。office.js と typst.js は Worker |
| [app/src/main/assets/preview/](app/src/main/assets/preview/) | 配布用 JS・Wasm・フォント・ライセンスと手書きの HTML・CSS。JS は preview/ で修正し再生成する。HTML・CSS はこのディレクトリで編集 |
| [samples/README.md](samples/README.md) | 226拡張子の実例、テストの観点、外部ファイルの出典。ここは APK に含まれない |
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

追加の形式は Format.java、guide.tsv と画面の分岐、サンプル、README の拡張子表、FormatTest と desktop/build.mjs・test.mjs の件数をセットで更新します。tools/check-samples.py が漏れと重複を検出します。

## 制限と次の確認候補

- 226は登録した拡張子の数です。すべての版や内容を読める保証はありません。図面・3D・Office は32 MiB、Typst は2 MiB、変換 PDF は32 MiBまで。その他の制限は README にあります。
- CAD は表示用です。JWC の線種・色・文字配置、DWG の一部要素、IPT・SKP などの形状に欠落があり得ます。外部ファイルを参照する部品やテクスチャは読みません。CAD のテストは形状の存在を検査します。精密な寸法や見た目の一致は別途検証が必要です。
- Office のページ表示はレイアウトを近似します。暗号化、マクロ実行、外部参照、複雑な図表や再計算は保証しません。ODT は単一ページスタイルと行内画像を基本とし、複雑な図形や回り込みは簡略化します。ODS・ODP・EPUB は簡易表示です。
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

4. desktop/package.json、ロックファイル、desktop/ui/index.html とドキュメントのバージョンも更新します。生成物を確認してからソースをコミットし、main の最新履歴と整合することを確認して push します。新バージョンの例を示します。

```sh
V=1.4.0
out="$(mktemp -d)"
cp "$apk" "$out/all-file-viewer-$V-android.apk"
git archive --format=zip -o "$out/all-file-viewer-$V-samples.zip" HEAD samples
(cd "$out" && for f in *.apk *.zip; do sha256sum "$f" > "$f.sha256"; done)
gh release create "v$V" --draft --target "$(git rev-parse HEAD)" --title "all-file-viewer v$V" --notes-file /tmp/release-notes.md
```

5. Pages は `gh-pages` のルートから配信します。リポジトリ直下で次のように生成物だけのツリーを作り、既存の公開コミットから更新します。`dist/` の内容を公開前に点検し、ローカル設定や署名ファイルを含めないでください。

```sh
(cd desktop && npm ci --ignore-scripts && npm run build && npm test)
git fetch origin refs/heads/gh-pages:refs/remotes/origin/gh-pages
(
  set -e
  export GIT_INDEX_FILE="$(mktemp -d)/index"
  git read-tree --empty
  git --work-tree="$PWD/desktop/dist" add --force --all -- .
  tree=$(git write-tree)
  git cat-file -e "$tree:index.html"
  git cat-file -e "$tree:.nojekyll"
  git ls-tree "$tree"
  commit=$(git commit-tree "$tree" -p origin/gh-pages -m "Publish all-file-viewer $V")
  git push origin "$commit:refs/heads/gh-pages"
)
gh api repos/rirannda/all-file-viewer/pages --jq '.status'
```

6. PC のビルドは [v1.4.0 の配布ワークフロー](https://github.com/rirannda/all-file-viewer/blob/dist/v1.4.0/.github/workflows/attach.yml) が参考になります。専用の新規 dist/v… ブランチに、署名済み APK・サンプル ZIP・それぞれの SHA-256 と、バージョン・ソース SHA・Pages SHA を更新したワークフローを置きます。作成時だけ Windows・Linux のビルドとスモークテスト、Pages の応答照合、ドラフトへの添付を実行します。署名鍵は不要です。通常のアップロードが可能なら両環境で `desktop/package.py` を実行し、完成した4配布物と各 SHA-256 をまとめて `gh release upload` で添付することもできます。
7. `gh release view "v$V" --json assets,isDraft,targetCommitish` で対象コミットと添付を照合し、テストと署名検査が完了してから `gh release edit "v$V" --draft=false --latest` で公開します。公開後にタグと SHA を照合し、ダウンロードした APK を sha256sum と apksigner で再確認します。配布ブランチには開発変更を加えず、次回も main から作業を始めます。
