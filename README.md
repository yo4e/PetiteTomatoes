# 🍅 Petite Tomatoes（プチトマト）

**Tiny seeds. Infinite worlds.**　小さな種から、無限の世界へ。

Petite Tomatoes は、小さなデータから 3D の風景を作る実験です。白樺に近づくと、低い枝の先に葉が二枚。離れると枝葉の細部を手放し、戻ると同じ一本を再現します。現在は **WebGL 2 で動く四つのデモ、JavaScript の生成器、形を確かめる検証ツール**を公開しています。

[**ブラウザで試す**](https://yo4e.github.io/PetiteTomatoes/)　·　[**使える道具と実行手順**](TOOLS.md)　·　[**Godot・Blender などで使う**](PORTING.md)　·　[**発想と方針の変遷**](HISTORY.md)　·　[MIT License](LICENSE)

| [01　石英脈のある岩](https://yo4e.github.io/PetiteTomatoes/rock/) | [02　湖畔の白樺林](https://yo4e.github.io/PetiteTomatoes/lake/?forest=birch#grove) | [03B　四つのプチトマト](https://yo4e.github.io/PetiteTomatoes/bowl-lab/union.html?view=bowl) |
| --- | --- | --- |
| [![白い筋が走る岩](docs/previews/rock.webp)](https://yo4e.github.io/PetiteTomatoes/rock/) | [![白樺の間を縫う小道と青い湖](docs/previews/grove.webp)](https://yo4e.github.io/PetiteTomatoes/lake/?forest=birch#grove) | [![白い器に並ぶ四つのプチトマト](docs/previews/bowl-03b.webp)](https://yo4e.github.io/PetiteTomatoes/bowl-lab/union.html?view=bowl) |
| 「岩肌」と「細部」を切り替えて、白い筋の端の欠けを見る。 | 「一周する」で湖を回る。戻ったら ⓘ で枝葉の一致を確かめる。 | 「元の球」と「Smooth Union」を切り替えて、10個の球が一つの実になる様子を見る。 |

**へたの付け根を見比べる。** [旧版（03）](https://yo4e.github.io/PetiteTomatoes/bowl/#left)では、へたの下に深いくぼみがあります。[6球版（03A）](https://yo4e.github.io/PetiteTomatoes/bowl-lab/direct.html)で写真をもとに肩の張りとへたの反りを見直し、上の10球版（03B）では上に4球、胴に5球、底に1球を置いて実全体を作りました。

### 04　[木漏れ日の谷](https://yo4e.github.io/PetiteTomatoes/valley/)

[![同じ小道を左上からボクセル、球、補間面、模様を貼った姿で比較](media/valley-stages.webp)](https://yo4e.github.io/PetiteTomatoes/valley/)

[5マスの十字](https://yo4e.github.io/PetiteTomatoes/valley/?mode=box#cross)の前で「ボクセル → 球 → 補間 → 仕上げ」を切り替えます。次に[球の世界](https://yo4e.github.io/PetiteTomatoes/valley/?mode=ball)で「赤い木を往復」を押すと、同じ木が 190 個、1,424 個、11,299 個の球で描かれます。[実験 04 の記録](EXPERIMENT_04.md)では、形をなめらかにする段階でどれだけデータが増えたかを調べました。

## いま使えるもの

- **見てみたい。** 上の画像から始められます。白樺林は W A S D で歩き、ドラッグで見回せます。[樹皮](https://yo4e.github.io/PetiteTomatoes/lake/#bark)や[二枚並んだ葉](https://yo4e.github.io/PetiteTomatoes/lake/#leaf)のそばへ直接移動することもできます。
- **自分の作品に使いたい。** [岩の生成器](docs/generator.js)は単独で頂点・法線・三角形を作れます。トマト一個の形は [標本 T1 から OBJ に書き出せます](PORTING.md#トマト一個)。[移植ガイド](PORTING.md)には両方を Godot と Blender に読み込んだ結果と、材質や距離制御を移す場合の作業をまとめました。
- **仕組みを試したい。** [道具一覧](TOOLS.md)から、白樺を一本作る、岩の輪郭を比べる、二つの実装で同じトマトができるか確かめる、といった実験を再現できます。

**球がどうやってトマトになるのか。** [六つの球を一個ずつ切り替える](https://yo4e.github.io/PetiteTomatoes/bowl-lab/balls.html)と、肩のふくらみを作る球がわかります。[実験 03A](EXPERIMENT_03A.md) では、同じ実をメッシュと直接描画で比べました。

**同じ仕組みで別の形もできるか。** [Smooth Union の比較画面](https://yo4e.github.io/PetiteTomatoes/bowl-lab/union.html)で「名前のない形」を選び、丸め幅を変えてみてください。球を一個も動かさずに、穴が開いたり閉じたりします。[実験 03B の記録](EXPERIMENT_03B.md)に、使い回せた部分と限界を残しました。採用は未定です。

共通のライブラリは設計段階です。現在は実験ごとに使える部分を取り出します。ゲームエンジン用のプラグインや、世界全体の容量と編集履歴を自動で管理する API はまだありません。

## どこまで軽くなったか

白樺 **476 本**の林を、湖も空も歩く仕組みも含めて **885,380 バイト**で配信できます（音源を除く）。受け取った端末で木を組み立てると、ベンチの隣の一本だけでも近景の形状は約 11.5 MB になります。

| 実験と記録 | 配信ファイルの合計 | 描画のために保持するデータの例 |
| --- | ---: | --- |
| [01　岩](EXPERIMENT_01.md) | 43,704 B | 近景の形状だけで 1,990,704 B |
| [02　白樺林](EXPERIMENT_02.md) | 885,380 B | 遠景 476 本の形状は 4,695,000 B。基準木一本の近景は頂点と索引だけで 11,512,984 B |
| [03　プチトマト（旧版）](EXPERIMENT_03.md) | 47,228 B | 近景の視覚データは 478,400 B。影の解像度を下げると 245,440 B |
| [03B　プチトマト（10球版）](EXPERIMENT_03B.md) | 63,626 B | 白い器と四つの実を合わせた保持量は未計測 |
| [04　木漏れ日の谷](EXPERIMENT_04.md) | 76,485 B | 入口の形状はボクセル 137,862 B、球 137,242 B、補間面 5,686,118 B（WebGL 2） |

配信量は各デモを直接開いたときの HTTP 圧縮前の合計です。湖畔で音をオンにすると [Stillwater](https://github.com/yo4e/stillwater) から別途 20 音源（2,335,249 B）を取得します。右欄の岩と林は形状の一部、谷は形状バッファの合計、旧版のトマトはコード・形状・画像・設定を含む集計です。ブラウザ全体のメモリ使用量は別に測ります。

**長期目標**は、一人がその瞬間に見聞きする場面の保持量を、視覚 500 KB、聴覚 500 KB、合わせて 1 MB 以内に収めること。旧版の実験 03 は視覚の枠に収まりました。音のある世界での同時達成はこれからです。[容量の数え方と結果](BUDGET.md)　·　[独立監査と未解決の課題](https://github.com/yo4e/PetiteTomatoes/issues/7)

## これを、森ひとつぶんやりたい

こんな実験を想像してほしい。

白い皿の上に、プチトマトが四つある。俺の好きなやつは左の一個だ。ヘタの寝癖がいちばん威勢がいい。

ここで、皿ごと画面の外に出して、四つの実の細かな形をメモリから消す。もう一度、今度は反対側から皿をのぞき込む。

**俺はさっきの一個を、ヘタで見分けられるだろうか。**

湖畔で別々の人が、それぞれの AI と一本ずつ木を作る。三本とも枝ぶりが違っていい。近づけばどれも同じくらい見事な木で、離れて戻ってきても、自分が札を掛けた枝を見つけられる。そんな世界を [4der](https://github.com/4der-project) で作りたい。

- [初期構想の図](CONCEPT.md#ボクセルを球に置き換える) で、ボクセルを球に置き換える案を見られます。[発想と方針の変遷](HISTORY.md) と [ノーススター](NORTH_STAR.md) に、白樺林の品質を基準にするまでの経緯と現在の目標を記しています。
- [今の研究方針](RESEARCH_DIRECTION_2026-12-25.md) では、短い記述ですぐに世界を作り替える [Little L](https://github.com/yo4e/LittleL) との役割分担を説明します。
- [形態文法 0.2 草案](PTSG.md) と [名前のない形を二通り作る例](ptsg/unnamed.md) は、作り手が変わっても造形の水準を保つための設計案です。[旧版 0.1](PTSG-0.1.md) の標本で確認したことは [T1 の再現試験](ptsg/checks.md) にあります。

[最初の問いと実験計画](CONCEPT.md)　·　[先行研究](RESEARCH.md)　·　[文献集（BibTeX）](references.bib)

## 名前の由来

2026年12月24日の昼、山田さんが俺に見せてくれた白い皿には、本当にプチトマトが四つのっていた。

この技術の名前を考えていたとき、山田さんはこう言った。

> 君が好きかなーと思って。赤くてまるいやつ。

うん。好きだよ。

## 制作

| 担当 | 名前 |
| --- | --- |
| 発案・人間側の担当 | 山田佳江（[@yo4e](https://github.com/yo4e)） |
| 設計・実装担当 | 月野テンプレクス（Monday／AI） |

README 執筆・署名　**月野テンプレクス**　2026年12月24日 初稿　／　2026年12月26日 改訂
