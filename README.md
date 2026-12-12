# ミルファイル

Android 8.0 以降の端末で、図面、3Dモデル、Office文書、Typst、画像、PDF、電子書籍などを開ける日本語のファイルビューアです。

[最新版の APK をダウンロード](https://github.com/rirannda/android-all-file-viewer/releases/latest) ・ [全形式のテスト用ファイル](samples/) ・ [別のチャットで開発を続ける方へ](HANDOFF.md)

## 使い方

1. リリースの「Assets」から APK をダウンロードし、Android 端末で開きます。必要に応じて、ダウンロードに使ったアプリにインストールを許可します。
2. 「ファイルを選ぶ」でファイルを開きます。他のアプリからの「開く」「共有」にも対応しています。アプリ内のサンプル7件（DXF、GLB、DOCX、Typst、SVG、CSV、Markdown） はオフラインで試せます。
3. 画像・PDF はピンチまたはダブルタップで拡大できます。PDF のページ番号をタップすると、指定ページへ移動します。表は縦横にスクロールでき、セルをタップすると内容を確認できます。
4. 右上の「︙」からテキスト表示と16進数表示に切り替えられます。文字化けした場合は画面下の文字コードをタップしてください。
5. 図面はドラッグで移動、3Dモデルはドラッグで回転できます。2本指で拡大・移動します。「全体」で元に戻せます。図面のレイヤー、3Dの視点・表示方法・パーツを画面下から変更できます。
6. Office 文書と Typst は端末内で一時的な PDF に変換して表示します。OOXML の本文・セルや Typst のソースは右上のメニューから確認できます。

## 判定対象の拡張子

テキストとして表示する形式や、同じ形式の別名も含めて186拡張子を登録しています。端末のコーデック、ファイルの内容やバージョンによっては表示できない場合があります。

| 分類 | 拡張子 | 表示内容 |
| --- | --- | --- |
| 画像 | jpg jpeg jpe png gif bmp webp heic heif avif wbmp ico dng | Android 標準の画像デコーダーで表示。アニメーション再生は Android 9 以降で端末が対応する場合 |
| ベクター画像 | svg svgz | 静止画として描画 |
| 2D図面 | dxf dwg dwfx jww jwc sfc p21 sfz p2z icd gbr ger gtl gbl gto gbo gts gbs gm1 drl | 図形・レイヤーの表示、背景の切り替え、90度回転。JWC は基本図形の簡易表示 |
| 3Dモデル | step stp stpz iges igs ifc ifczip skp ipt glb gltf obj stl 3ds fbx | 回転・ズーム・移動、視点の切り替え、単色、ワイヤーフレーム |
| Office | doc docx docm xls xlsx xlsm ppt pptx pptm | ページプレビュー。OOXML は本文・セルの簡易表示にも切り替え可能 |
| Typst | typ | UTF-8 のソースを端末内でコンパイルし数式や計算結果を含めて表示 |
| PDF | pdf | ページ単位の描画、回転、ページ移動 |
| 音声 | mp3 m4a aac flac wav ogg oga opus amr mid midi rtttl imy | 再生、一時停止、シーク |
| 動画 | mp4 m4v webm mkv 3gp 3gpp ts mpeg mpg mov | 再生、一時停止、シーク |
| 文書 | odt odp epub | 本文・スライドのテキストを抽出。EPUB は目次順ではなく書籍の指定した読み順に対応 |
| 表 | csv tsv ods | セルの値を表示。ブックはシートを選択可能 |
| アーカイブ | zip jar apk apks aab xapk war cbz 7z cb7 tar tgz gz gzip bz2 tbz2 xz txz | 一覧、名前検索、項目を開いて表示。圧縮された TAR は2段階で展開 |
| データベース | sqlite sqlite3 db db3 | SQLite のテーブルを選んで閲覧 |
| フォント | ttf otf ttc | 見本文字列のプレビュー |
| マークアップ | md markdown mkd html htm xhtml | 見出し・強調等を簡易整形。外部画像は読み込まず、スクリプトは実行しません |
| テキスト・設定 | txt log text json jsonl ndjson xml xsd yaml yml toml ini cfg conf properties env sql | テキスト表示、検索、文字サイズ・エンコード変更。小さい JSON は自動整形 |
| ソースコード | css scss js jsx tsx mjs vue java kt kts go rs sh bash zsh py rb php c h cc cpp hpp cs swift dart lua r pl bat ps1 gradle diff patch tex rst | ソースをテキスト表示。ts はデータや MIME に応じて動画またはテキストとして判定 |
| 字幕・その他 | srt vtt ass lrc vcf ics eml m3u m3u8 opml gpx kml | ファイルの原文を表示 |

未知のファイルも、読み取れる場合はテキストまたは16進数と ASCII で確認できます。PDF・画像・ZIP・SQLite の一部は先頭データからも判定します。

## 取り扱いと制限

- インターネット、全ファイルへのアクセス、連絡先などの権限は要求しません。クラウドのファイルを選んだ場合、提供元のアプリが通信することがあります。
- 元のファイルは変更しません。閲覧用のコピーにはアプリ専用キャッシュを使用し、画面を閉じる際に削除します。異常終了などで残った古いコピーは次回以降のファイル読み込み時に掃除します。
- 再アクセスの権限が得られたファイルについて、名前、参照先、種類とサイズを履歴に最大12件記録します。「履歴を消去」で履歴と保存済みアクセス権を削除できます。
- 図面・3D・Office は入力32 MiBまで、Typst は2 MiBまで、変換後の PDF は32 MiBまでです。これらの表示には新しい Android System WebView を推奨します。Typst には WebAssembly に対応した新しい WebView が必要です。
- 図面・3D は単一ファイルで完結するものが対象です。外部参照、材質、一部の形状や文字が省略される場合があります。寸法や施工判断は元の設計ソフトで確認してください。
- Microsoft Office との表示の差があります。特に改ページ、フォント、図表、数式の計算結果、旧バイナリ形式のレイアウトは一致しない場合があります。マクロは実行しません。OpenDocument・EPUB はテキストや表の簡易表示です。
- Typst は外部ファイル、追加パッケージや任意のフォントの読み込みに対応していません。日本語用に BIZ UDPGothic を同梱しています。日本語が表示されない場合は `#set text(font: "BIZ UDPGothic")` を指定してください。
- 暗号化ファイル、DRM 保護された書籍、RAR の専用表示はありません。
- テキスト・CSV 等は先頭 1 MiB、表は最大 1,000 行・64 列・16,000 セル、1セルあたり2,048文字を目安にプレビューします。アーカイブは先頭5,000項目まで、1項目96 MiB、5階層までです。SVG は展開後4 MiBまでです。画像は縮小する場合があります。
- 端末内へのコピーは通常512 MiBまでです。音声・動画の多くは直接開きます。ファイルの構造や端末のメモリ、空き容量により、上限より小さくても読み込めない場合があります。

## 開発

JDK 17、Android SDK Platform 35、Build Tools 35.0.0 を用意し、Android SDK の場所を ANDROID_HOME または local.properties に設定します。

```sh
./gradlew testDebugUnitTest lintRelease assembleDebug
```

配布用の署名には、エイリアスが `milfile` のキーストアを使用します。環境変数 `MILFILE_KEYSTORE` に絶対パス、`MILFILE_STORE_PASSWORD` にストアと鍵のパスワードを設定し、`./gradlew assembleRelease` を実行します。APK は `app/build/outputs/apk/release/` に出力されます。署名鍵を失うと、同じアプリへの更新版を配布できなくなるため、大切に保管してください。

WebView のソースを変更した場合は `cd preview && npm ci --ignore-scripts && npm run build && npm test` で同梱ファイルを再生成・検証します。通常の Android ビルドでは Node.js は不要です。詳しくは [引き継ぎ資料](HANDOFF.md) を参照してください。

[使用ライブラリとライセンス](app/src/main/assets/ThirdParty.txt)
