# all-file-viewer v1.3.2 の互換性テスト

2026年12月13日（日本時間）に、[公開版 v1.3.2](https://github.com/rirannda/all-file-viewer/releases/tag/v1.3.2) の51拡張子を比較しました。報告のあった WBMP、HEIC、HEIF、動画の TS を先に確認しました。

[環境と拡張子で絞り込めるHTMLを保存](https://github.com/rirannda/all-file-viewer/raw/refs/heads/qa/v1.3.2/qa/checks.html) ・ [CSVを保存](https://github.com/rirannda/all-file-viewer/raw/refs/heads/qa/v1.3.2/qa/results.csv)

## 比較結果

以下の件数は、画像を開く、動画を再生するなどの基本動作を確認できた数です。動画のシーク精度は別に評価しています。

| 環境と実行記録 | 成功 | WBMP・HEIC・HEIF | 動画TS | 主な注意点 |
| --- | ---: | --- | --- | --- |
| [Windows x64 配布時の基準](https://github.com/rirannda/all-file-viewer/actions/runs/48990733582/job/150684423460) | 51 / 51 | ○ | ○ | 以前の配布前テスト |
| [Linux x64 配布版](https://github.com/rirannda/all-file-viewer/actions/runs/48992581976/job/150690304613) | 51 / 51 | ○ | ○ | Ubuntu 22.04で公開アーカイブを再検証 |
| [Android 15](https://github.com/rirannda/all-file-viewer/actions/runs/48992666176/job/150690569759) | 48 / 51 | ○ | ○ | DNG・MPEG・MPGでエラー。WebView 124 |
| [Android 11](https://github.com/rirannda/all-file-viewer/actions/runs/48992666176/job/150690570007) | 47 / 51 | ○ | ○ | 上記3件とAVIFでエラー。WebView 83 |
| [Chrome 158](https://github.com/rirannda/all-file-viewer/actions/runs/48992406193/job/150689751538) | 51 / 51 | ○ | ○ | Ubuntu 22.04 |
| [Chromium 156](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/qa/chromium-offline.txt) | 51 / 51 | ○ | ○ | Linux、オフライン保存後の再読み込み |
| [Firefox 160](https://github.com/rirannda/all-file-viewer/actions/runs/48992406193/job/150689751535) | 40 / 51 | ○ | × | Ubuntu 22.04の検証環境でlibavcodecが入っていない状態 |
| [Firefox 160 コーデック追加後](https://github.com/rirannda/all-file-viewer/actions/runs/48992581976/job/150690304866) | 49 / 51 | ○ | ○ | FFmpegとlibavcodec-extra58を導入。3GP・3GPPのみ失敗 |
| [iOS 26.2 Safari](https://github.com/rirannda/all-file-viewer/actions/runs/48992406193/job/150689751217) | 46 / 51 | ○ | ○ | ICO・MKV・OGA・OGG・OPUSでエラー |

### ブラウザごとの差

- Firefoxでは、コーデック追加前に、3GP・3GPP・M4V・MKV・MOV・MP4・MPEG・MPG・TS・AAC・M4Aでエラーを確認しました。追加すると3GP・3GPP以外の9件が開きました。MIME情報を空にした[同条件の初回テスト](https://github.com/rirannda/all-file-viewer/actions/runs/48991338487/job/150686360515)でも追加前は同じ11件が失敗しました。Linuxで確実にこのサンプルを開きたい場合は配布版かChromeを使えます。
- iPhone SE（第3世代）シミュレーターのiOS 26.2、Safari 26.2では、[ファイルのMIME情報が空のテスト](https://github.com/rirannda/all-file-viewer/actions/runs/48991338487/job/150686360718)で34件が成功しました。3GP・3GPP・AAC・FLAC・ICO・M4A・M4V・MKV・MOV・OGA・OGG・OPUSは明示的なエラー、AMR・IMY・MP3・RTTTL・WAVは読み込み待ちで時間切れでした。[初回の集計](https://github.com/rirannda/all-file-viewer/actions/runs/48992889348/job/150691272536)
- Safariの再テストでは、macOSのUniform Type Identifiersから取得できたMIMEタイプをファイルに設定し、音声ではミュート状態で再生開始も要求しました。46件成功、5件がエラー、時間切れは0件でした。2つの条件を同時に変えたため、改善のすべてをMIMEタイプに帰することはできません。TS・MKV・OPUSのMIMEタイプはこの方法でも空でした。

## 結果の読み方

- [サンプル集](https://github.com/rirannda/all-file-viewer/tree/v1.3.2/samples) の全222拡張子から、Windows版の配布テストと同じ画像15件、動画10件、音声・MIDI 13件、その他13件を選びました。拡張子ごとに1件で、内容が異なるファイルは46件です。HEICとHEIF、3GPと3GPP、MPEGとMPG、JPEとJPEGとJPGは、それぞれ同じバイト列です。別のエンコーダーやカメラの出力まで保証する結果ではありません。
- 画像は表示とサイズ、WBMP・HEIC・HEIF・DNGは400×240の寸法と画素の変化も調べました。動画は再生位置が進んでから1.5秒への移動を試しました。Androidでは映像フレームの画素とシーク完了通知を確認し、プレーヤーが報告した移動後の時刻も記録しました。
- 音声は読み込みまで、MIDIはプレビューの起動までです。スピーカーからの出音は未確認です。文書、図面、3Dなどはプレビューが開くところまでで、原本とのレイアウト比較や編集操作は含みません。
- iPhoneはシミュレーターのSafari、Androidはx86_64エミュレーターです。実機固有の動作や、iPhoneでホーム画面に追加した状態は未検証です。Webテストでは公開ファイルをローカル配信し、ファイル選択欄にサンプルを渡しました。OSのファイル選択画面は操作していません。
- 配布版のプログラムと署名鍵には変更を加えていません。Androidテストでは配布APKのハッシュを照合した上で、計測のためテスト用の一時鍵で再署名し、META-INFを除くコード・リソース・マニフェストの内容が元と同一であることを確認しました。

## 動画のTSを追加検証

付属の [sun.ts](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.ts) は約2.4秒で、映像はH.264、音声はありません。キーフレームは先頭だけです。さらに2種類の音声付きTSを作り、約0.48秒ごとにキーフレームが入る設定で試しました。追加の2件は51件の集計から除いています。

| テストした環境 | H.264（映像のみ） | H.264＋AAC | MPEG-2＋MP2 |
| --- | --- | --- | --- |
| Linux x64 配布版 | ○ | ○ | ○ |
| Chromium 156 オフライン | ○ | ○ | ○ |
| Android 11・15 | ○ | ○ | × |

Chromiumでは音声データがデコードされたことも確認しました。Linux配布版とAndroidでは映像の再生とシークを試しました。MPEG-2＋MP2のTSではAndroid 11・15の両方で再生の計測中にIllegalStateExceptionが発生し、アプリにも「表示できませんでした」と出ました。拡張子が同じTSでも、映像・音声の形式によって結果が異なります。

### Androidのシーク位置

[初回の計測](https://github.com/rirannda/all-file-viewer/actions/runs/48992889348/job/150691272536)では、Android 15で再生中に1.5秒へ移動した直後の値が0〜3ミリ秒でした。その後、デスクトップ版と同じ手順で一時停止して1.5秒まで移動し、250ミリ秒待つと、Android 11・15ともに再生できた8件すべてで1,500ミリ秒を示しました。

[再生中の追試](https://github.com/rirannda/all-file-viewer/actions/runs/49081202957)では、次の2通りでMediaPlayerが返す時刻を記録しました。値はフレームの内容から読み取った時刻ではありません。

- 「再開後」は一時停止中に1.5秒に移動し、再生を再開して250ミリ秒後の位置です。指定時刻から再生すると約1.75秒になります。
- 「再生中に移動」は再生を続けながら1.25秒に移動し、移動完了の通知から250ミリ秒後の位置です。指定時刻から再生すると約1.50秒になります。

| 動画 | Android 15 再開後 | Android 15 再生中に移動 | Android 11 再開後 | Android 11 再生中に移動 |
| --- | ---: | ---: | ---: | ---: |
| TS | 1.500 秒 | 未測定 | 1.500 秒 | 未測定 |
| 3GP | 0.236 秒 | 0.270 秒 | 0.291 秒 | 0.271 秒 |
| 3GPP | 0.330 秒 | 0.293 秒 | 0.292 秒 | 0.278 秒 |
| M4V | 0.292 秒 | 0.262 秒 | 0.299 秒 | 0.311 秒 |
| MKV | 0.302 秒 | 0.259 秒 | 0.291 秒 | 0.269 秒 |
| MOV | 0.335 秒 | 0.278 秒 | 0.304 秒 | 0.272 秒 |
| MP4 | 0.377 秒 | 0.260 秒 | 0.302 秒 | 0.284 秒 |
| WEBM | 0.296 秒 | 0.252 秒 | 0.291 秒 | 0.271 秒 |
| TS 追加（H.264＋AAC） | 1.623 秒 | 0.960 秒 | 1.454 秒 | 1.237 秒 |

- 3GP・3GPP・M4V・MKV・MOV・MP4・WebMの7件では、両OSで再開後の位置が0.236〜0.377秒となり、指定時刻へ移動できませんでした。これらは冒頭にしかキーフレームがない短いサンプルです。[Player.java](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/app/src/main/java/io/github/rirannda/milfile/Player.java#L54)のシーク方法とキーフレーム間隔の影響を、次の修正時に確認する価値があります。
- 音声なしのTSは冒頭からの再生と映像の表示を確認しました。再開後の測定値は1.500秒のままで、再生中の2回目の移動は完了を確認できませんでした。表の○は冒頭からの再生を示し、シークは保留です。途中にもキーフレームのあるH.264＋AACのTSでは再開後の位置が1.454〜1.623秒となりました。

## 拡張子別の結果

○ は基本動作の確認成功、× はエラー、保留は時間切れです。動画は再生できた場合に○とし、シーク位置は上の節に記載しました。「オフライン」は保存済みのChromium版、「Firefox＋」はコーデック追加後です。「Safari」は再テスト、「Safari初回」はMIME情報なしの比較用です。拡張子のリンクから使ったファイルを確認できます。

[一覧表のCSV（各サンプルのSHA-256付き）](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/qa/results.csv)

| 拡張子 | Win | Linux | Android 15 | Android 11 | Chrome | オフライン | Firefox | Firefox＋ | Safari | Safari初回 |
|---|---|---|---|---|---|---|---|---|---|---|
| [wbmp](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.wbmp) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [heic](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.heic) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [heif](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.heif) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [ts](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.ts) | ○ | ○ | ○ | ○ | ○ | ○ | × | ○ | ○ | ○ |
| [3gp](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.3gp) | ○ | ○ | ○ | ○ | ○ | ○ | × | × | ○ | × |
| [3gpp](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.3gpp) | ○ | ○ | ○ | ○ | ○ | ○ | × | × | ○ | × |
| [aac](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.aac) | ○ | ○ | ○ | ○ | ○ | ○ | × | ○ | ○ | × |
| [amr](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.amr) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | 保留 |
| [avif](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.avif) | ○ | ○ | ○ | × | ○ | ○ | ○ | ○ | ○ | ○ |
| [bmp](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.bmp) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [csv](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/tables/budget.csv) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [dng](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.dng) | ○ | ○ | × | × | ○ | ○ | ○ | ○ | ○ | ○ |
| [doc](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/documents/house.doc) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [docx](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/documents/house.docx) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [dxf](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/drawings/cabin.dxf) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [flac](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.flac) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | × |
| [gif](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.gif) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [glb](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/models/cabin.glb) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [gpx](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/text/milfile.gpx) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [ico](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.ico) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | × | × |
| [imy](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.imy) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | 保留 |
| [jpe](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.jpe) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [jpeg](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.jpeg) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [jpg](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.jpg) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [kif](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/games/opening.kif) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [m4a](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.m4a) | ○ | ○ | ○ | ○ | ○ | ○ | × | ○ | ○ | × |
| [m4v](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.m4v) | ○ | ○ | ○ | ○ | ○ | ○ | × | ○ | ○ | × |
| [mid](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.mid) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [midi](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.midi) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [mkv](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.mkv) | ○ | ○ | ○ | ○ | ○ | ○ | × | ○ | × | × |
| [mov](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.mov) | ○ | ○ | ○ | ○ | ○ | ○ | × | ○ | ○ | × |
| [mp3](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.mp3) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | 保留 |
| [mp4](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.mp4) | ○ | ○ | ○ | ○ | ○ | ○ | × | ○ | ○ | ○ |
| [mpeg](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.mpeg) | ○ | ○ | × | × | ○ | ○ | × | ○ | ○ | ○ |
| [mpg](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.mpg) | ○ | ○ | × | × | ○ | ○ | × | ○ | ○ | ○ |
| [mxl](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/scores/morning.mxl) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [npz](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/science/light.npz) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [odt](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/documents/house.odt) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [oga](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.oga) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | × | × |
| [ogg](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.ogg) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | × | × |
| [opus](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.opus) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | × | × |
| [pdf](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/documents/house.pdf) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [png](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.png) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [py](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/sources/milfile.py) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [rtttl](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.rtttl) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | 保留 |
| [svg](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/lake.svg) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [svgz](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/lake.svgz) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [typ](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/documents/house.typ) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [wav](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/audio/notes.wav) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | 保留 |
| [webm](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/video/sun.webm) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |
| [webp](https://github.com/rirannda/all-file-viewer/blob/v1.3.2/samples/images/house.webp) | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ |

## 再現方法と記録

1. [検証用ブランチ](https://github.com/rirannda/all-file-viewer/tree/qa/v1.3.2) でテスト一式を確認できます。配布コードの基準は [1c0e491](https://github.com/rirannda/all-file-viewer/commit/1c0e491f538ee07b2c66a5d06121efb403885dba)、Webの配信ファイルは [3ce0099](https://github.com/rirannda/all-file-viewer/commit/3ce009952bdbf4db2f97208426a77b0169183c1b) です。Webのファイル一式を desktop/dist に置きます。
2. Linuxでは Google Chrome または Firefox を用意し、リポジトリのルートから `CHROMIUM=google-chrome python3 qa/web.py chrome` または `python3 qa/web.py firefox` を実行します。既定ではMIMEタイプを空にします。OSが返す種類を付けた回の条件は [browsers.yml](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/.github/workflows/browsers.yml) にあります。Safariの再テストはmacOSで先に `python3 qa/fixtures.py /tmp/corpus` と `swift qa/metadata.swift /tmp/corpus > types.json` を実行します。XcodeのiPhoneシミュレーターを起動して `python3 qa/web.py ios` を実行します。
3. オフライン版はLinux上のChromium、Python版Playwright、OpenSSL、FFmpegで `python3 qa/offline.py` を実行しました。ローカルHTTPSでオフライン用に保存し、通信を切って再読み込みしてから検証しました。[端末内のテスト記録](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/qa/chromium-offline.txt)
4. [Androidのテスト手順](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/.github/workflows/android-qa.yml) では公開サンプルを渡す専用のAPKを作ります。配布用APKには組み込んでいません。[Linux版の実行手順](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/.github/workflows/compare.yml) ではGitHub Releasesのアーカイブをハッシュ照合後に展開し、検証用の一時コピーにテスト入力だけを追加しました。
5. 今回の自動テストでは、基本51件のうち1件でもエラーになるとジョブが失敗扱いになります。各環境の結果は上表のリンクとジョブの注釈に残しています。
