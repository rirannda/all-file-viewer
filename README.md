# all-file-viewer

図面・3Dモデル・Office 文書・Typst・PDF・ソースコード・地図・楽譜・棋譜などを端末内で開ける日本語のファイルビューアです。旧称は「ミルファイル」です。

## ダウンロードと起動

| 環境 | v1.3.3 | 使い方 |
| --- | --- | --- |
| Android 8.0 以降 | [署名済み APK](https://github.com/rirannda/all-file-viewer/releases/download/v1.3.3/all-file-viewer-1.3.3-android.apk) | 旧版から上書き更新できます |
| Windows x64 | [ZIP](https://github.com/rirannda/all-file-viewer/releases/download/v1.3.3/all-file-viewer-1.3.3-windows-x64.zip) | フォルダーごと展開し、中の `all-file-viewer.exe` を起動 |
| Linux x64 | [tar.gz](https://github.com/rirannda/all-file-viewer/releases/download/v1.3.3/all-file-viewer-1.3.3-linux-x64.tar.gz) | 展開したディレクトリ内で `./all-file-viewer` を実行 |
| iPhone・iPad・ブラウザー | [GitHub Pages で開く](https://rirannda.github.io/all-file-viewer/) | Safari の共有メニューから「ホーム画面に追加」。初回はオンラインで起動 |

[最新リリースと SHA-256](https://github.com/rirannda/all-file-viewer/releases/latest) ・ [全222拡張子のサンプル集](https://github.com/rirannda/all-file-viewer/releases/download/v1.3.3/all-file-viewer-1.3.3-samples.zip) ・ [サンプルを個別に見る](samples/) ・ [開発引き継ぎ](HANDOFF.md)

PC 版は Electron を含むポータブル版で、アプリ固有のコード署名はありません。Linux は GTK 3・NSS・ユーザー名前空間を利用できるデスクトップ環境向けです。起動できない環境では Web 版をお使いください。PC ではドラッグ＆ドロップ、Ctrl + O、複数ファイル選択も使えます。

iOS では最近の Safari を使う Web アプリ（PWA）です。「オフライン用に保存」でプレビュー用のフォントやコンパイラを含む約86 MiBをキャッシュできます。ホーム画面から使う場合は追加後にそのアイコンから起動して保存してください。OS が保存データを消去した場合は再度通信が必要です。閲覧するファイルの内容はアップロードしません。

## v1.3.3 の変更点

- Android の動画でシーク時に先頭へ戻ってしまう問題を修正しました。128 MiBまでのTS・MPG・MPEGを端末内でMP4に変換します。映像は最大1920×1080、出力は128 MiB未満、変換の制限時間は約3分半です。出力サイズが上限を超える場合や長い動画は再生できないことがあります。それ以上のサイズは端末標準の再生機能に依存します。
- Android で標準の画像デコーダーが開けないAVIFやDNGを補助デコーダーで読み込みます。対象は96 MiBまでで、DNGは埋め込みJPEGや一部の非圧縮画像が対象です。最新版のAndroid System WebViewを推奨します。
- Safari で動画や音声の種類を補い、ICOは内部のPNG画像を取り出して表示します。直接再生できないMKVなどは一時的に変換します。OGA・OGG・Opusなどの変換対象は64 MiBまでです。
- FirefoxなどでH.264を再生できない場合はWebMを使用します。Web版を保存済みの場合は、古いタブを閉じてから開き直し、「オフライン用に保存」をやり直してください。
- 動画のコンテナやコーデック、端末の空き容量によっては変換に失敗することがあります。プレビューは端末内で作り、選んだファイルをサーバーへ送信しません。

## Windows・Linux・Web 版のメディア対応

- [WBMP](samples/images/house.wbmp) の白黒画像と、[HEIC](samples/images/house.heic)・[HEIF](samples/images/house.heif) の主画像を読み込み、拡大・回転できます。Windows 用 HEIF 拡張機能の追加は不要です。DNG は埋め込み JPEG と非圧縮の一部に対応し、RAW 現像は行いません。
- [動画の TS](samples/video/sun.ts) は H.264 と AAC を優先して再圧縮せずに MP4 へ移し替えます。上限は512 MiBです。直接再生できない動画の一部と MPG・MPEG は128 MiBまで端末内で変換します。最大1920×1080、変換後192 MiB未満、処理時間は最大3分です。暗号化、放送の複数番組、字幕や複数音声の選択には対応していません。TypeScript の .ts は引き続きソースを色分けします。
- AMR（8 MiBまで）、基本的な RTTTL・iMelody 着信音（64 KiB・3分まで）を音声として再生します。アプリ内で一時的に変換し、元のファイルには書き込みません。
- PC・Web版は上記の変換を使用します。Android版の変換範囲は変更点を参照してください。

## MIDI を聴く

v1.3.1 から Android・Windows・Linux・Web で同じ内蔵音源を使います。[試聴用の Morning Walk](samples/audio/notes.midi) または [短い音階](samples/audio/notes.mid) を保存し、アプリで開いて「再生」を押してください。音の並びをタップして移動でき、音量・速度（0.5〜2倍）・リピートも変更できます。外部音源の取得や MIDI 機器の接続は不要です。

標準 MIDI ファイル（SMF）のフォーマット 0・1 に対応します。フォーマット 2、機器固有の SysEx、外部音源の音色は再現できません。内蔵の合成音で演奏するため、専用機器の音とは異なります。32 MiB、1,024トラック、35万イベント、12時間が上限で、極端に密なデータは制限します。

## v1.3.0 で追加した表示

36拡張子を追加しました。GPX・KML・OPML・ICS・VCF も専用画面で開けます。以下のファイルはソース内のサンプルです。個別に保存してアプリで開けます。

- [散歩の軌跡](samples/text/milfile.gpx) は拡大とドラッグで移動し、下のグラフで標高の変化を確認できます。
- [楽譜](samples/scores/morning.mxl) は圧縮されたまま読み込めます。[将棋](samples/games/opening.kif)・[囲碁](samples/games/opening.sgf)・[チェス](samples/games/opening.pgn) は最終局面から「最初」で先頭へ戻り、一手ずつ進められます。
- [家系図](samples/organizer/sky.ged) は名前で移動し、[カレンダー](samples/text/milfile.ics) は日付で絞り込みます。[数値配列](samples/science/light.npz) は配列名で切り替え、画像上の値を調べられます。
- 新しい専用画面は入力32 MiBまでです。KMZ・MXL・XMind・NPZ は展開対象の合計24 MiBまでで、内部ファイルも閲覧できます。形式別の制限は下表のとおりです。Web 版を更新したときは、以前のタブを閉じて開き直し、必要に応じて「オフライン用に保存」を押してください。

## 文書のプレビュー

DOC・DOCX・ODT は端末上で PDF に変換して表示します。v1.2.1 では旧 DOC の文字色、行間、表の高さや罫線を改善し、ODT の見出し、段落、表、埋め込み画像、ページ番号を表示できるようにしました。ODT の文字だけを読みたいときは Android の「︙」から「本文・セルの簡易表示」、PC・Web の表示方法から「本文の簡易表示」を選べます。

[同じ設計メモの DOC](samples/documents/house.doc) ・ [DOCX](samples/documents/house.docx) ・ [ODT](samples/documents/house.odt) で比較できます。

## シンタックスハイライト

Python、JavaScript、TypeScript、Java、Kotlin、C/C++、Rust、Go、SQL、JSON、XML、YAML などを開くと、キーワード、文字列、数値、コメントなどを色分けします。HTML・Markdown や Typst のプレビューはテキスト／ソース表示に切り替えると確認できます。長いソースでは負荷を抑えるため約26万文字を超えると色分けを省略します。Android は軽量な字句判定、PC・Web は highlight.js と独自の Typst 定義を使うため、色や区切りが異なる場合があります。

## Android 版の使い方

1. リリースの「Assets」から APK をダウンロードし、Android 端末で開きます。必要に応じて、ダウンロードに使ったアプリにインストールを許可します。
2. 「ファイルを選ぶ」でファイルを開きます。他のアプリからの「開く」「共有」にも対応しています。アプリ内のサンプル7件（DXF、GLB、DOCX、Typst、SVG、CSV、Markdown） はオフラインで試せます。
3. 画像・PDF はピンチまたはダブルタップで拡大できます。PDF のページ番号をタップすると、指定ページへ移動します。表は縦横にスクロールでき、セルをタップすると内容を確認できます。
4. 右上の「︙」からテキスト表示と16進数表示に切り替えられます。文字化けした場合は画面下の文字コードをタップしてください。
5. 図面はドラッグで移動、3Dモデルはドラッグで回転できます。2本指で拡大・移動します。「全体」で元に戻せます。図面のレイヤー、3Dの視点・表示方法・パーツを画面下から変更できます。
6. Office 文書・ODT と Typst は端末内で一時的な PDF に変換して表示します。OOXML の本文・セルや Typst のソースは右上のメニューから確認できます。

## 判定対象の拡張子

各版で共通の拡張子一覧です。表の操作と表示内容は Android 版を基準にしています。PC・Web の違いは [こちら](desktop/README.md) を参照してください。テキストとして表示する形式や、同じ形式の別名も含めて222拡張子を登録しています。端末のコーデック、ファイルの内容やバージョンによっては表示できない場合があります。

| 分類 | 拡張子 | 表示内容 |
| --- | --- | --- |
| 画像 | jpg jpeg jpe png gif bmp webp heic heif avif wbmp ico dng | Android 標準の画像デコーダーで表示。アニメーション再生は Android 9 以降で端末が対応する場合 |
| ベクター画像 | svg svgz | 静止画として描画 |
| 2D図面 | dxf dwg dwfx jww jwc sfc p21 sfz p2z icd gbr ger gtl gbl gto gbo gts gbs gm1 drl | 図形・レイヤーの表示、背景の切り替え、90度回転。JWC は基本図形の簡易表示 |
| 3Dモデル | step stp stpz iges igs ifc ifczip skp ipt glb gltf obj stl 3ds fbx | 回転・ズーム・移動、視点の切り替え、単色、ワイヤーフレーム |
| Office | doc docx docm xls xlsx xlsm ppt pptx pptm | ページプレビュー。OOXML は本文・セルの簡易表示にも切り替え可能 |
| Typst | typ | UTF-8 のソースを端末内でコンパイルし数式や計算結果を含めて表示 |
| PDF | pdf | ページ単位の描画、回転、ページ移動 |
| MIDI | mid midi | 内蔵音源、音符の表示、再生・一時停止・シーク・速度・リピート |
| 音声 | mp3 m4a aac flac wav ogg oga opus amr rtttl imy | 再生、一時停止、シーク |
| 動画 | mp4 m4v webm mkv 3gp 3gpp ts mpeg mpg mov | 再生、一時停止、シーク |
| OpenDocument テキスト | odt | ページ表示、本文の簡易表示。表の結合セル、埋め込み PNG・JPEG、基本的な見出し・段落・ヘッダー・フッターに対応 |
| 文書 | odp epub | 本文・スライドのテキストを抽出。EPUB は目次順ではなく書籍の指定した読み順に対応 |
| 表 | csv tsv ods | セルの値を表示。ブックはシートを選択可能 |
| アーカイブ | zip jar apk apks aab xapk war cbz 7z cb7 tar tgz gz gzip bz2 tbz2 xz txz | 一覧、名前検索、項目を開いて表示。圧縮された TAR は2段階で展開 |
| データベース | sqlite sqlite3 db db3 | SQLite のテーブルを選んで閲覧 |
| フォント | ttf otf ttc | 見本文字列のプレビュー |
| マークアップ | md markdown mkd html htm xhtml | 見出し・強調等を簡易整形。外部画像は読み込まず、スクリプトは実行しません |
| テキスト・設定 | txt log text json jsonl ndjson xml xsd yaml yml toml ini cfg conf properties env sql | テキスト表示、検索、文字サイズ・エンコード変更。小さい JSON は自動整形 |
| ソースコード | css scss js jsx tsx mjs vue java kt kts go rs sh bash zsh py rb php c h cc cpp hpp cs swift dart lua r pl bat ps1 gradle diff patch tex rst | ソースを表示し、対応する構文を色分け。ts はデータや MIME に応じて動画またはテキストとして判定 |
| 地図・活動記録 | gpx kml kmz geojson shp tcx igc nmea plt | 座標、軌跡、概算距離、標高。外部の地図は取得しません。SHP は形状のみ。KMZ は先頭の KML または doc.kml。20万点・5,000図形まで |
| 楽譜 | abc musicxml mxl | 五線譜と拡大。ABC は先頭曲、MusicXML は score-partwise、12,000音符まで。再生機能はありません |
| 棋譜・局面 | kif kifu ki2 ki2u csa jkf sfen pgn fen sgf | 将棋・チェス・囲碁の盤面、本譜の手送り。棋譜は1 MiB未満。SFEN・FEN は静止局面 |
| マインドマップ・目次 | xmind mm opml xbel | ツリー表示と開閉。元の配置や装飾は省略。6,000項目まで |
| 家系図 | ged gedcom | GEDCOMの人物・家族を選択して親、きょうだい、配偶者、子を閲覧 |
| 予定・連絡先 | ics vcs vcf vcard | 月・日で予定を絞り込み、名前や電話番号で検索。10,000件まで。繰り返しは展開せず、記録時の時刻で表示 |
| 取引明細 | ofx qfx qif | 入出金と差引の概算、先頭2,000件の取引。桁区切りはカンマ、小数点はピリオド |
| 数値配列 | npy npz | NumPy の1・2次元の整数、float32、float64、真偽値。ヒートマップと数表。大きな整数は丸められる場合があります。オブジェクト配列は読み込みません |
| 天体画像 | fits fts | 主ヘッダー直後の2次元画像を濃淡で表示。BITPIX は 8、16、32、−32、−64。数値配列と同じく各辺16,384点、計420万点まで |
| 通信・波形 | har vcd | HAR は先頭1,000件のホスト・状態・時間軸。VCD は1ビット信号48本・15万変化まで |
| 字幕・その他 | srt vtt ass lrc eml m3u m3u8 | ファイルの原文を表示 |

未知のファイルも、読み取れる場合はテキストまたは16進数と ASCII で確認できます。PDF・画像・ZIP・SQLite の一部は先頭データからも判定します。

## Android 版の取り扱いと制限

- インターネット、全ファイルへのアクセス、連絡先などの権限は要求しません。クラウドのファイルを選んだ場合、提供元のアプリが通信することがあります。
- 元のファイルは変更しません。閲覧用のコピーにはアプリ専用キャッシュを使用し、画面を閉じる際に削除します。異常終了などで残った古いコピーは次回以降のファイル読み込み時に掃除します。
- 再アクセスの権限が得られたファイルについて、名前、参照先、種類とサイズを履歴に最大12件記録します。「履歴を消去」で履歴と保存済みアクセス権を削除できます。
- 図面・3D・Office・ODT は入力32 MiBまで、Typst は2 MiBまで、変換後の PDF は32 MiBまでです。これらの表示には新しい Android System WebView を推奨します。Typst には WebAssembly に対応した新しい WebView が必要です。
- 図面・3D は単一ファイルで完結するものが対象です。外部参照、材質、一部の形状や文字が省略される場合があります。寸法や施工判断は元の設計ソフトで確認してください。
- Microsoft Office との表示の差があります。特に改ページ、フォント、図表、数式の計算結果、旧バイナリ形式のレイアウトは一致しない場合があります。マクロは実行しません。ODT では浮動画像を行内に置きます。複雑な段組みや図形、外部参照、複数のページスタイルを使う文書では差が出ます。ODS・ODP・EPUB はテキストや表の簡易表示です。
- Typst は外部ファイル、追加パッケージや任意のフォントの読み込みに対応していません。日本語用に BIZ UDPGothic を同梱しています。日本語が表示されない場合は `#set text(font: "BIZ UDPGothic")` を指定してください。
- 暗号化ファイル、DRM 保護された書籍、RAR の専用表示はありません。
- テキスト・CSV 等は先頭 1 MiB、表は最大 1,000 行・64 列・16,000 セル、1セルあたり2,048文字を目安にプレビューします。アーカイブは先頭5,000項目まで、1項目96 MiB、5階層までです。SVG は展開後4 MiBまでです。画像は縮小する場合があります。
- 端末内へのコピーは通常512 MiBまでです。音声・動画の多くは直接開きます。ファイルの構造や端末のメモリ、空き容量により、上限より小さくても読み込めない場合があります。

## 開発

Windows・Linux・iOS 向けのビルドとテストは [desktop/README.md](desktop/README.md)、全体の構成と公開手順は [HANDOFF.md](HANDOFF.md) にあります。

JDK 17、Android SDK Platform 35、Build Tools 35.0.0 を用意し、Android SDK の場所を ANDROID_HOME または local.properties に設定します。

```sh
./gradlew testDebugUnitTest lintRelease assembleDebug
```

配布用の署名には、エイリアスが `milfile` のキーストアを使用します。環境変数 `MILFILE_KEYSTORE` に絶対パス、`MILFILE_STORE_PASSWORD` にストアと鍵のパスワードを設定し、`./gradlew assembleRelease` を実行します。APK は `app/build/outputs/apk/release/` に出力されます。署名鍵を失うと、同じアプリへの更新版を配布できなくなるため、大切に保管してください。

WebView のソースを変更した場合は `cd preview && npm ci --ignore-scripts && npm run build && npm test` で同梱ファイルを再生成・検証します。通常の Android ビルドでは Node.js は不要です。詳しくは [引き継ぎ資料](HANDOFF.md) を参照してください。

[使用ライブラリとライセンス](app/src/main/assets/ThirdParty.txt)
