# Windows・Linux・iOS・Web 版の開発

[ブラウザーで試す](https://rirannda.github.io/all-file-viewer/) ・ [配布ファイル](https://github.com/rirannda/all-file-viewer/releases/latest) ・ [プロジェクト全体の引き継ぎ資料](../HANDOFF.md)

## 構成

- `ui/` が HTML・CSS・アイコン、`app.js` が選択画面と表示の切り替えを担当します。ファイル、アーカイブ内部の項目、サンプルのいずれも Web の File として扱います。表示を切り替える際に Worker、オブジェクト URL、イベントリスナーを解放します。
- `build.mjs` は Android の Format.java と guide.tsv から検索用の拡張子一覧と説明を生成し、共通の表示処理を組み込みます。組み込み画像やドキュメントは固定の9件です。パッケージ検査時だけ DOC・ODT・GPX・MXL・KIF・NPZ・Adobe と画像・動画・音声の全サンプルを追加してファイル選択のテストを行います。`dist/` は生成物です。
- `renderers.js` から PDF.js、Office・Typst の変換 Worker、同一オリジンの図面・3D フレーム、libarchive.js、sql.js を利用します。CAD への入力は `frame.js` 経由で送ります。入力ファイルのパスを URL として参照しません。
- `highlight.js` は Web Worker で言語別の構文色分けを行います。DOMPurify で span と class に絞り、文字列の一致を確認してから適用します。対応外の言語、26万文字を超えるソースや時間切れでは原文を表示します。拡張子と MIME の判定は `helpers.js` にあります。
- `sw.js` は HTTPS で使用します。対象はビルド時のファイル一覧にあるアプリ資産です。「オフライン用に保存」で必要なものをまとめて取得できます。閲覧した文書はキャッシュの対象外です。iOS ではホーム画面から起動した後に保存し、機内モードで再起動して確かめます。空き容量不足などで OS がキャッシュを削除する場合があります。
- Windows の [Windows.cs](native/Windows.cs) は WinForms と WebView2 を使用します。`https://viewer.invalid/` のリクエストはホスト内で処理し、ローカルにある配布用の資産だけを返します。ローカルサーバーは起動しません。
- Linux の [linux.c](native/linux.c) は GTK 3 と WebKitGTK 4.1 を使用します。匿名の WebKit コンテキストを使い、libsoup 3 で 127.0.0.1 の動的なポートにだけバインドします。ホスト名と起動ごとに生成する URL の接頭辞を検査します。
- どちらも `assets.tsv` の資産だけを配信し、起動引数の先頭に指定されたファイルは `_launch` で一度だけ読み取ります（128 MiBまで）。JavaScript から任意のパスは指定できません。配布版では Service Worker を登録しません。

## ビルド・検査

Node.js 24、npm、Python 3.10 以降、curl を使用します。リポジトリのルートから実行してください。共有プレビューのソースを修正した場合は、先に preview で `npm run build` を行い Android 用の生成物も更新します。

```sh
cd preview
npm ci --ignore-scripts
npm test
cd ../desktop
npm ci --ignore-scripts
npm run build
npm test
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

通常の表示は http://127.0.0.1:8080/ で試せます。ファイルを直接ダブルクリックして HTML を開く方法ではモジュールと Worker を利用できません。オフライン機能の検査には HTTPS を使います。

Windows x64 または Linux x64 の各環境で `desktop/` から実行します。Windows では必要に応じて `python3` を `python` に置き換えます。

```sh
python3 package.py --output ../artifacts
```

Windows は .NET Framework 4.8 の C# コンパイラーと WebView2 Runtime を使います。固定した WebView2 SDK の NuGet パッケージを SHA-256 で照合し、WinForms バインディングと x64 ローダー、ライセンスを同梱します。ダウンロード済みの SDK は `--webview2-sdk ファイル.nupkg` で指定できます。

Linux は C コンパイラー、pkg-config、WebKitGTK 4.1・GTK 3・libsoup 3 の開発用パッケージと GStreamer のコーデックが必要です。Ubuntu 22.04 ではルート README のランタイムに加え `build-essential pkg-config libwebkit2gtk-4.1-dev` を用意してください。画面のない CI では xvfb・xauth・dbus-x11 を入れ、`dbus-run-session -- xvfb-run -a python3 package.py --output ../artifacts` を実行します。サンドボックスを有効にした WebKit が起動できる環境を使用してください。

パッケージ検査で [smoke.js](native/smoke.js) を一時的に読み込み、日本語名の起動ファイル、形式検索、メディア38件・Adobe 4件・文書や図面など13件の合計55サンプルを確認します。検査用のファイルを取り除き、配信リストを再生成してからアーカイブと SHA-256 を作ります。

ビルド後、リポジトリ直下で `python3 tools/check-special.py` を実行すると、Chromium のスマホ幅で47形式を開き、MIDI の出力信号、描画と操作、壊れたファイルのエラー表示を確認できます。Python Playwright と Chromium が必要です。環境変数 `CHROMIUM` で実行ファイルの場所を指定できます。

## 画像・動画・音声の変換

ICO は内部の PNG から最大のものを優先します。動画・音声の MIME タイプを補って直接再生を試し、デコードに失敗した場合は、許可されたコンテナだけをローカルで変換します。動画は H.264/AAC の MP4、H.264 が利用できない場合は VP8/Opus の WebM、音声は PCM の WAV にします。Android用のモジュールは別途 `node build-android.mjs` で作成し、Webの配布物には含めません。

[media-worker.js](media-worker.js) はファイルごとに独立した Worker で動作します。WBMP と DNG は [bitmap.js](bitmap.js)、AVIF の補助デコーダーは @jsquash/avif、HEIF は libheif-js、TS のコンテナ変換は Mediabunny、再エンコードと AMR は FFmpeg の WebAssembly 版を使います。ファイルの切り替えやタイムアウト時は Worker を終了します。FFmpeg は仮想ファイルのみを読み、元ファイルのパスを受け取りません。[ringtone.js](ringtone.js) は基本的な着信音の音符列を PCM に変換します。

ライセンスとソースの参照先は [media-notices.txt](media-notices.txt) と生成した licenses.txt にあります。FFmpeg の JavaScript と WASM、libheif-js のモジュールは dist の直下に単独でコピーし、サーバーもオフライン版も同じものを使用します。動画の変換上限は [ルートの README](../README.md) に記載しています。

## 対応範囲

拡張子の判定と地図・楽譜・棋譜・MIDI などの専用表示、図面・3D・Office・Typst の処理は Android と共有します。利用できる画像、動画、音声、フォントの種類は OS やブラウザーによって異なります。PWA は新しい Safari と WebAssembly が前提です。特に大きいファイルでは端末メモリの制約を受けます。

- Office は PDF プレビューと、ZIP ベースなら内部ファイルの表示に対応。ODT はページ表示と本文の簡易表示を切り替えられます。ODS・ODP は段落、EPUB は書庫内の本文を簡易抽出します。Android 固有の OOXML のセル表示や最近のファイル一覧はありません。
- テキストは先頭 1 MiB、CSV・TSV と SQLite は最大1,000行・64列・16,000セルを目安にします。通常の PDF は128 MiB、画像96 MiB、SVG は展開後4 MiB、SQLite は64 MiB、フォントは32 MiBまでです。
- アーカイブは96 MiB、先頭5,000項目、項目の展開は32 MiB、入れ子は5階層まで。圧縮方式によっては表示できない場合があります。未知の形式はテキストまたは16進数表示を利用できます。
- 依存ライブラリのライセンスは「対応形式と使い方」から参照できます。Windows の WebView2 SDK ライセンスは配布フォルダーの WebView2-LICENSE.txt にあります。
