# 変更履歴

## [v1.4.0](https://github.com/rirannda/all-file-viewer/releases/tag/v1.4.0)

- Windows は WebView2、Linux は GTK 3 と WebKitGTK に移行し、Electron の同梱を終了しました。必要なランタイムは [起動手順](README.md#ダウンロードと起動) で確認できます。
- 全環境の「対応形式と使い方」に拡張子・ファイル名・種類・アプリ名の検索を追加しました。
- Photoshop の PSD・PSB は合成画像、PDF 互換の Illustrator AI はページ、InDesign IDML は本文を表示します。4形式のサンプルを加え、登録数は226拡張子になりました。
- PC・Web の標準デコーダーで AVIF を開けない場合に、端末内で補助デコーダーを使います。

## [v1.3.3](https://github.com/rirannda/all-file-viewer/releases/tag/v1.3.3)

- Android の動画でシーク時に先頭へ戻ってしまう問題を修正しました。128 MiBまでのTS・MPG・MPEGを端末内でMP4に変換します。映像は最大1920×1080、出力は128 MiB未満、変換の制限時間は約3分半です。出力サイズが上限を超える場合や長い動画は再生できないことがあります。それ以上のサイズは端末標準の再生機能に依存します。
- Android で標準の画像デコーダーが開けないAVIFやDNGを補助デコーダーで読み込みます。対象は96 MiBまでで、DNGは埋め込みJPEGや一部の非圧縮画像が対象です。最新版のAndroid System WebViewを推奨します。
- Safari で動画や音声の種類を補い、ICOは内部のPNG画像を取り出して表示します。直接再生できないMKVなどは一時的に変換します。OGA・OGG・Opusなどの変換対象は64 MiBまでです。
- FirefoxなどでH.264を再生できない場合はWebMを使用します。Web版を保存済みの場合は、古いタブを閉じてから開き直し、「オフライン用に保存」をやり直してください。
- 動画のコンテナやコーデック、端末の空き容量によっては変換に失敗することがあります。プレビューは端末内で作り、選んだファイルをサーバーへ送信しません。

## [v1.3.2](https://github.com/rirannda/all-file-viewer/releases/tag/v1.3.2)

Windows・Linux・Web の WBMP・HEIC・HEIF・動画 TS の読み込みを修正し、DNG の一部や着信音のプレビューに対応しました。

## [v1.3.1](https://github.com/rirannda/all-file-viewer/releases/tag/v1.3.1)

MIDI の内蔵音源による演奏、ピアノロール、シーク、速度変更とリピートを追加しました。

## [v1.3.0](https://github.com/rirannda/all-file-viewer/releases/tag/v1.3.0)

地図・楽譜・棋譜・家系図・数値配列など36拡張子を追加しました。既存の5拡張子も専用表示に移り、登録数は222になりました。

## [v1.2.1](https://github.com/rirannda/all-file-viewer/releases/tag/v1.2.1)

DOC・DOCX・ODT の文字装飾や表、段落の再現性を改善し、ODT のページ表示に対応しました。

## [v1.2.0](https://github.com/rirannda/all-file-viewer/releases/tag/v1.2.0)

「ミルファイル」を all-file-viewer に改名し、Windows・Linux・Web と iOS 向けの配布を開始しました。

## [v1.1.0](https://github.com/rirannda/all-file-viewer/releases/tag/v1.1.0)

Android に2D図面、3Dモデル、Office 文書のページ表示と Typst のコンパイルを追加しました。

## [v1.0.0](https://github.com/rirannda/all-file-viewer/releases/tag/v1.0.0)

Android 8.0 以降向けに「ミルファイル」を初公開しました。
