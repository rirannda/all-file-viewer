# all-file-viewer v1.3.3 メディア互換性テスト

2026年12月13日。配布前に[前回](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/qa/RESULTS.md)と同じ51拡張子を使用しました。各形式1件で、222拡張子すべてを検証した結果ではありません。

| 環境と記録 | v1.3.2 | v1.3.3 |
| --- | ---: | ---: |
| [Windows x64](https://github.com/rirannda/all-file-viewer/actions/runs/49083950189/job/150984983173) | 51/51 | 51/51 |
| [Linux x64](https://github.com/rirannda/all-file-viewer/actions/runs/49083950189/job/150984982950) | 51/51 | 51/51 |
| [Android 11](https://github.com/rirannda/all-file-viewer/actions/runs/49083411844/job/150983318441) | 47/51 | 51/51 |
| [Android 15](https://github.com/rirannda/all-file-viewer/actions/runs/49083411844/job/150983318628) | 48/51 | 51/51 |
| [Safari 26.2](https://github.com/rirannda/all-file-viewer/actions/runs/49083438620/job/150983394050) | 46/51 | 51/51 |
| [Firefox 160](https://github.com/rirannda/all-file-viewer/actions/runs/49082599503/job/150980767946) | 40/51 | 51/51 |
| [Chrome 158](https://github.com/rirannda/all-file-viewer/actions/runs/49082599503/job/150980767672) | 51/51 | 51/51 |
| [Chromium 156 オフライン](chromium-offline.txt) | 51/51 | 51/51 |

Androidはx86_64エミュレーター、iOSはiPhoneシミュレーターです。実機での操作、スピーカーからの出音、文書のレイアウト一致は未確認です。音声は読み込み、MIDIは画面表示までを評価しました。ChromeとFirefoxはUbuntu 22.04で実行し、追加コーデックをインストールしていません。

### Safariでの再生操作

[最初の試験](https://github.com/rirannda/all-file-viewer/actions/runs/49082599503/job/150980767869)では、iPhoneのSafariが再生指示の前に動画のフレームを読み込むのを待ち、動画10件が時間切れになりました。その回は残る41件がすべて成功しました。表のv1.3.3は、同じ配布ファイルで、MIMEタイプを空にして明示的にミュート再生を要求した結果です。動画は再生位置が進み、1.5秒へ移動できることを確認しました。自動再生やホーム画面に追加した状態は保証していません。v1.3.2のSafari列はMIME情報付きで再生を試した回です。

### 配布ファイルと検証方法

- [公開版 v1.3.3](https://github.com/rirannda/all-file-viewer/releases/tag/v1.3.3) のソースはmainの3beae43、テストしたWeb版はgh-pagesのe217a0cです。Windows・Linuxは出荷直前に配布ディレクトリへサンプルを一時配置し、テスト後に取り除きました。
- Androidのテストでは署名済み配布APKのSHA-256を照合した後、計測アプリと同じ一時署名に変更したコピーを使用しました。META-INF以外の全ファイルが配布APKと一致することを確認しました。テスト用署名は配布には使っていません。
- [前回の比較表](https://github.com/rirannda/all-file-viewer/blob/qa/v1.3.2/qa/RESULTS.md)と同様、HEICとHEIFなど内容が同じ拡張子もあります。大容量ファイルや異なるコーデックの組み合わせはこの集計に含まれません。

## Android の再生位置

単位はミリ秒です。一時停止して1,500ミリ秒に移動した後の再生再開と、再生中に1,250ミリ秒を指定した後の両方で、250ミリ秒待ってからプレーヤーの時刻を読みました。動画の先頭に戻る不具合をチェックしています。最後の2つは追加試験で、51件の集計には含めません。

| 動画 | 11 再開後 | 11 再生中に移動 | 15 再開後 | 15 再生中に移動 |
| --- | ---: | ---: | ---: | ---: |
| TS | 1816 | 1531 | 1817 | 1540 |
| 3GP | 1822 | 1549 | 1830 | 1553 |
| 3GPP | 1811 | 1547 | 1812 | 1533 |
| M4V | 1813 | 1555 | 1827 | 1545 |
| MKV | 1818 | 1536 | 1799 | 1548 |
| MOV | 1815 | 1543 | 1823 | 1548 |
| MP4 | 1819 | 1532 | 1827 | 1540 |
| MPEG | 1811 | 1537 | 1814 | 1534 |
| MPG | 1813 | 1556 | 1814 | 1609 |
| WEBM | 1812 | 1533 | 1817 | 1546 |
| TS（H.264＋AAC） | 1770 | 1533 | 1500 | 1432 |
| TS（MPEG-2＋MP2） | 1523 | 1540 | 1500 | 1465 |

## サンプル別の確認内容

サンプル名は [fixtures.py](fixtures.py) に従います。画像15件、動画10件、音声・MIDI 13件、その他13件を確認しました。WBMP・HEIC・HEIF・DNGは幅と高さ、空白画像でないことをチェックしています。

[wbmp](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.wbmp) [heic](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.heic) [heif](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.heif) [ts](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.ts) [3gp](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.3gp) [3gpp](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.3gpp) [aac](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.aac) [amr](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.amr) [avif](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.avif) [bmp](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.bmp) [csv](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/tables/budget.csv) [dng](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.dng) [doc](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/documents/house.doc) [docx](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/documents/house.docx) [dxf](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/drawings/cabin.dxf) [flac](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.flac) [gif](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.gif) [glb](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/models/cabin.glb) [gpx](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/text/milfile.gpx) [ico](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.ico) [imy](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.imy) [jpe](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.jpe) [jpeg](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.jpeg) [jpg](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.jpg) [kif](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/games/opening.kif) [m4a](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.m4a) [m4v](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.m4v) [mid](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.mid) [midi](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.midi) [mkv](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.mkv) [mov](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.mov) [mp3](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.mp3) [mp4](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.mp4) [mpeg](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.mpeg) [mpg](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.mpg) [mxl](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/scores/morning.mxl) [npz](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/science/light.npz) [odt](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/documents/house.odt) [oga](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.oga) [ogg](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.ogg) [opus](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.opus) [pdf](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/documents/house.pdf) [png](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.png) [py](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/sources/milfile.py) [rtttl](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.rtttl) [svg](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/lake.svg) [svgz](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/lake.svgz) [typ](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/documents/house.typ) [wav](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/audio/notes.wav) [webm](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/video/sun.webm) [webp](https://github.com/rirannda/all-file-viewer/blob/v1.3.3/samples/images/house.webp)
