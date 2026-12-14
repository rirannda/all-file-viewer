# all-file-viewer の表示確認用サンプル

[Format.java](../app/src/main/java/io/github/rirannda/milfile/Format.java) に登録された全226拡張子について、1つずつファイルを置いています。書式の別名も個別に数えています。このディレクトリは APK に入りません。端末で使う場合はサンプル集の ZIP を展開し、all-file-viewer の「ファイルを選ぶ」から開いてください。APK・AAB・APKS・XAPK のサンプルは一覧表示を試すためのものです。インストールは不要です。

| ディレクトリ | 確認できること |
| --- | --- |
| adobe | PSD（非圧縮）と PSB（RLE）の合成画像、AI の PDF 互換部分、IDML のストーリー順と改行。生成元は [adobe-samples.py](../tools/adobe-samples.py)。AI は PDF 部分のみ、IDML は本文抽出用の最小構成で、編集用データやページ配置は含みません。 |
| [drawings](drawings/) | 2D図面20拡張子。平面図、家の線画、基板のパターンと穴。DXF はレイヤー「家具」の切り替えも試せます |
| [models](models/) | 3Dモデル15拡張子。家、壁、穴あきプレートなど。視点の変更、回転、拡大、ワイヤーフレーム |
| [documents](documents/) | Word と PowerPoint、PDF、Typst、ODF、EPUB、Markdown、HTML。house.doc・house.docx・house.odt は同じ設計メモです。見出しの色と2列5行の表を比較できます。house.typ では日本語と面積の計算結果 63.2 m² を確認できます |
| [tables](tables/) | Excel、ODS、CSV、TSV。ブックは「面積」と「費用」の2シート |
| [archives](archives/) | ZIP・7z・TAR 系、圧縮単体、コミック、アプリ用コンテナなど。Android 形式は専用の空アプリから生成。実行コードや権限はありません |
| [images](images/) | 家と湖の画像、アニメーション GIF、SVG、圧縮 SVG など。DNG は合成したリニアグレースケールのデータです |
| [audio](audio/) ・ [video](video/) | [4音のMIDI](audio/notes.mid)、[5トラックのオリジナル曲 Morning Walk](audio/notes.midi)、着信音の記述、日の出の動画。MIDI は途中のテンポ変更やドラムも確認できます。再生可否は端末のコーデックに依存します |
| [databases](databases/) ・ [fonts](fonts/) | SQLite の area テーブル、TTF・OTF・TTC の書体見本 |
| [maps](maps/) ・ [text](text/) | 架空の散歩道を複数形式で記録。GPX・KML は text にあります。標高グラフと拡大を確認できます |
| [games](games/) | 将棋・チェス・囲碁。KIF/PGN は14手、SGF は9路盤の12手。SFEN・FEN は局面のみ |
| [scores](scores/) | オリジナルの短い曲。ABC、パート別 MusicXML とその圧縮版 MXL |
| [organizer](organizer/) ・ [text](text/) | 架空の星空観察会の予定・連絡先・マインドマップと家系図。ICS、VCF、OPML は text にあります |
| [finance](finance/) | 架空の会費と支出。入金3,000、出金1,190、差引1,810を確認できます |
| [science](science/) | 数値配列と合成した星空。NPZ は2配列入りで、2つ目は列優先・ビッグエンディアンです |
| [traces](traces/) | 架空の通信3件のHARと、3信号のタイミングを記録したVCD |
| [sources](sources/) ・ [text](text/) | ソースコード、設定、字幕、予定、メールなど。原文を閲覧できます。ts は動画のサンプルです |

## 確認方法と範囲

リポジトリ直下で `python3 tools/check-samples.py` を実行すると、拡張子の過不足、空ファイル、主なコンテナの構造を検査できます。`cd preview && npm test` は同梱する描画コードで全図面・3Dの形状、全OfficeのPDF出力、Typstのコンパイルなどを確認します。Android での手動確認手順は [HANDOFF.md](../HANDOFF.md) にあります。

- サンプルは表示テスト用の小さな例です。外部ソフトでの編集・再保存や規格の全機能を保証しません。特に ICD、DWFx、JWW、SXF は線画に必要なデータを組み立てた最小構成です。JWC は基本図形の簡易表示です。IPT は読める形状の一部だけが表示される場合があります。
- Office の DOCM・XLSM・PPTM はマクロ対応の文書コンテナです。実行するマクロは含めていません。旧バイナリ形式と ODF には LibreOffice で変換したものを使用しました。
- 各拡張子の代表例です。異なる綴りが同じ仕様を表す場合や、同じコンテナを用途別に使う場合があります。例として jpg、jpeg、jpe は JPEG です。
- 使うファイルは1件ずつ端末にコピーできます。「サンプルで試す」には Android 版で7件、PC・Web 版で PDF と Python を加えた9件を収録しています。サンプル内やファイル名には旧称の Milfile が残っています。

## 外部サンプルの配布条件

以下は上流のファイルを変更せずに収録しています。ここにあるサンプルのライセンスはファイルごとに適用されます。APK の実装にこれらの CAD サンプルは含めていません。

| ファイル | 入手元・ライセンス |
| --- | --- |
| drawings/Line.dwg | [LibreDWG](https://github.com/LibreDWG/libredwg/blob/7121ef387234052749075c79eff025678791dfeb/test/test-data/2007/Line.dwg) ・ [GPL v3](licenses/libredwg.txt) |
| models/Demo-Status-0.1.ipt | [InventorLoader](https://github.com/jmplonka/InventorLoader/blob/e94bdf5e29052a0dc7ce6fdf755e956ae507caec/Demo-Status/Demo-Status-0.1.ipt) ・ [GPL v2](licenses/InventorLoader.txt) |
| models/Example.skp | [Grevit](https://github.com/grevit-dev/Grevit/blob/28743f51451ee6f7b93cc0be5f26ddc6c5d571d2/Package/Examples/Example.skp) ・ [MIT](licenses/Grevit.txt) |
| drawings/q070.jwc | [ezjww](https://github.com/monozukuri-ai/ezjww/blob/83c83df6f3f29f32a761d676bd4007f93465ba67/jwc_samples/generated/q070.jwc) ・ [MIT](licenses/ezjww.txt) |
| fonts/ | [Typst Assets](https://github.com/typst/typst-assets) の DejaVu Sans Mono と Libertinus Serif。[ライセンスと著作権](licenses/FONTS.txt)。TTC は Libertinus Serif Regular と Bold をまとめたフォントコレクションです |
