# Petite Tomatoes の先行研究と実装例

[README](README.md)　·　[コンセプトと実験計画](CONCEPT.md)　·　[文献集（BibTeX）](references.bib)

**調査日　2026年12月24日**　｜　論文16本と、技術報告・開発記録・公開実装

## 調べたこと

「少数の球で形を決め、細部をテクスチャで補う」「近づくと形を細かくする」「生成結果を捨て、戻ると同じ地形を再現する」のいずれにも先例がある。特に近いのは、造形では **Modeling Clouds Shape**、距離に応じた描き分けでは **Accelerating Signed Distance Functions** と **Voxel Farm**、再現性では **River Networks for Instant Procedural Planets**。

検証する価値があるのは、これらを一つの自然物でつなぐときの挙動だ。例えば、対岸からは模様に見えた岩の割れ目が、近づくと同じ位置で立体になり、反対側から戻っても同じ形に現れるか。保存量、計算時間、見た目の変化を同時に比べたい。

## 最初に見る三つの資料

| 見る場所 | 実証・紹介されていること | 今回さらに確かめたいこと |
| --- | --- | --- |
| [Bouthors & Neyret, 2004, 図2・3](https://diglib.eg.org/server/api/core/bitstreams/5e9013ac-8a3c-462e-911c-86405ddceb2f/content#page=3) | 手で配置した6個の球状の塊を出発点に、表面に小さな塊を2階層生成。さらに細かい雲の表情を三次元の模様と輪郭の透過で描く。 | 雲と違って輪郭をぼかせない岩でも、少数の球で角や欠けを表現できるか。 |
| [Hubert-Brierre ほか, 2025, 図17・20](https://perso.liris.cnrs.fr/eric.galin/Articles/2025-lod.pdf#page=8) | 簡略化した岩に、詳細な形から計算した面の向きを反映する。壁の亀裂を立体と陰影で描き分ける例もある。 | 細かい形をすべて評価する前に、計算量の少ない遠景用の形を同じ規則から作れるか。 |
| [Voxel Farm 開発記録, 2017](https://procworld.blogspot.com/2017/01/prettier-faster-terrains.html) | 岩、苔、草などを含む崖を、近くではボクセルによる立体、離れると自動生成した色と法線の画像で表す。 | 近景と遠景の切り替えで、輪郭や模様がどれだけずれるか。開発記事時点の方式で、現在の製品を実測した結果ではない。 |

## 論文をたどる

論文の項目に添えた英数字は [references.bib](references.bib) の引用キー。書誌には題名、著者、発表先、年、原典へのリンク、確認できた DOI を収録した。リンク先の論文の中には、全文を読むのに購読を要するものもある。

### 球から形を作る

- **1982**　[Blinn, A Generalization of Algebraic Surface Drawing](https://authors.library.caltech.edu/records/wyfs3-eqk14)。複数のガウス分布を重ねた密度から表面を描く。分子の電子密度を表すための研究で、球を一つずつ描かずに一続きの形を作る発想の基礎になる。　`Blinn1982`
- **1996**　[Nishita ほか、雲の表示](https://cgl.ethz.ch/teaching/former/seminar02/papers/nishitaSiggraph96clouds.pdf#page=6)。基本形を作るメタボールの表面に、位置と半径を変えた小さなメタボールを再帰的に加える。親から子を作る着想の直接の先例。　`Nishita1996`
- **2001**　[土橋宜典ほか、雲の高速レンダリング](https://doi.org/10.11371/iieej.30.362)。メタボールの階層的なグループ化で散乱光の計算を軽くする。既存の球をまとめて扱う処理と、新しい球を生み出す処理は分けて考える。　`Dobashi2001`
- **2004**　[Bouthors & Neyret, Modeling Clouds Shape](https://diglib.eg.org/items/89fce801-93d6-4c4b-9273-9367b73b89d2)。球に近い塊を親の表面に並べ、次の世代を作る。論文の図2・3では、どの大きさから模様に任せるかに注目したい。　`Bouthors2004`
- **2004**　[BlobTree Trees](https://cspages.ucalgary.ca/~blob/pdf/2004_cgi_tree_modeling.pdf)。枝分かれを規則で作り、幹と枝の付け根を滑らかに、樹皮の隆起を鋭く合成する。細長い枝には球以外の形も使う。　`Galbraith2004`
- **2015**　[Procedural Generation of 3D Caves for Games on the GPU](https://www.fdg2015.org/papers/fdg2015_paper_80.pdf)。メタボールで洞窟の形を決め、ボクセルに値を書き込み、表面を取り出して三方向から模様を投影する。球とボクセルは併用できる。　`Mark2015`
- **2018**　[AstroGen、図4・5](https://cgvr.informatik.uni-bremen.de/papers/icarcv18/08581210.pdf#page=4)。小惑星イトカワの形を大小の球で近似し、岩肌の起伏をノイズで加える。実在の形に合わせ込む工程がある。　`Li2018`
- **2019**　[Terrain Amplification with Implicit 3D Features、図5と結論](https://aparis69.github.io/public_html/projects/paris2019_3D.html)。変形した球や円錐を地面と融合して岩柱を作る。10 cm 未満の割れ目や筋をどこまで立体で作るかを課題に挙げた。10 cm はこの論文での例で、普遍的な境界ではない。　`Paris2019`

### 距離と視線で計算を減らす

- **2000**　[Silhouette Clipping](https://www.microsoft.com/en-us/research/publication/silhouette-clipping/)。粗い形状に模様と法線を付け、元の詳細モデルから輪郭を抽出して補正。輪郭優先の先例。元の形状をどれだけ持つかが比較点になる。　`Sander2000`
- **2009**　[Crassin ほか、GigaVoxels](https://www.icare3d.org/research-cat/publications/gigavoxels-ray-guided-streaming-for-efficient-and-detailed-voxel-rendering.html)。描画中に集めた情報を使い、視点と遮蔽に応じて必要なデータの生成や転送を決める。目の前でも岩の陰に隠れている部分まで用意すべきかを考える手掛かり。　`Crassin2009`
- **2024年の研究報告**　[Inria MAVERICK、GigaVoxels と手続き生成の節](https://radar.inria.fr/report/2024/maverick/index.html)。画面に必要な解像度の小領域を要求に応じて生成し、キャッシュを使い回す。再生成の頻度と一時メモリの関係を考える手掛かり。
- **2025**　[Hubert-Brierre ほか、Accelerating Signed Distance Functions](https://doi.org/10.1111/cgf.70258)。対象の表面までの距離に内外を示す符号を付けた関数（SDF）を扱う。簡略化した形の陰影に詳細を戻す方法は参考になる。メタボールの密度の値は表面までの距離を直接表さないため、同じ計算法を使えるかは別途調べる。　`HubertBrierre2025`
- **2025**　[Procedural Multiscale Geometry Modeling using Implicit Surfaces](https://graphics.unizar.es/projects/MultiscaleGeometry_2025/)。氷の内部の気泡や繊維など、寄ると初めて見分けられる微細な形状を事前計算なしで合成する。材料の複数の縮尺を扱う研究。　`Venu2025`
- **2026**　[Extreme continuous level of detail for skeleton-based implicit surfaces](https://doi.org/10.1016/j.cag.2026.104646)。詳細な骨格を持つ形から楕円体に近い形まで、滑らかに簡略化する。詳細から粗い形へ進む研究であり、わずかな初期情報から子を生む場合と出発点が異なる。　`HubertBrierre2026`

### 一度消した世界に戻る

- **1997**　[Schmalstieg & Gervautz、分散型VRの屋外風景、第3〜5節](https://www.cg.tuwien.ac.at/research/publications/1997/Schmalstieg-1997-IRN/Schmalstieg-1997-IRN-paper.pdf#page=4)。個体ごとのシードで同じ木を複数端末に再現し、遠くの枝を単純な形で代用。サーバーはシーン情報を持つ。　`Schmalstieg1997`
- **2011**　[River Networks for Instant Procedural Planets、再現性の議論（PDF 4ページ）](https://cg.cs.uni-bonn.de/backend/v2/files/publications/derzapf-2011-river/pdf/derzapf_Planets_cd71999d4a.pdf#page=4)。探索の経路が違っても同じ地形が現れるようにする。新しい頂点に親のシードから値を与え、局所的な分割順も制御する。世界全体で乱数列を一つ共有すると、訪問順で結果が変わり得る。　`Derzapf2011`
- **2014**　[Stateless Generation of Distributed Virtual Worlds](https://dcgi.fel.cvut.cz/en/publications/2014/danihelka-cag-stateless/)。複数の生成器が別々の領域を生成したとき、重なる部分で形状を一致させる。　`Danihelka2014`
- **公開仕様**　[Artificial World](https://artificialworlds.dev/docs/world)。自然の状態はシード、生成器の版、座標で決める。伐採などの差分と人が作った物は別に記録する。共有世界で永続化する対象を切り分ける例。

## 実装と製品を比べる

| プロジェクト | 確認した範囲 | 比較に向く点 |
| --- | --- | --- |
| [Bycob/world](https://github.com/Bycob/world) の[設計資料](https://github.com/Bycob/world/blob/develop/docs/what-is-world.md) | [MIT](https://github.com/Bycob/world/blob/develop/LICENSE)、C++ | 生成器を階層的に組み、視点に応じて木、岩、地形、材質を必要な精度で作る。景観全体の設計に近い。 |
| [fantasy-trees](https://github.com/petershk/fantasy-trees) | [MIT](https://github.com/petershk/fantasy-trees/blob/main/LICENSE)、ブラウザ | 枝の階層ごとにシードを使い、幹と根を滑らかに接続。樹皮などの画像も起動時に生成する。木一本の再現性に近い。 |
| [Godot Voxel Tools](https://github.com/Zylann/godot_voxel) | [MIT](https://github.com/Zylann/godot_voxel/blob/master/LICENSE.md)、Godot | 地形を区画ごとに出し入れし、視距離に応じて滑らかな地形の解像度を変える。ボクセル方式の比較対象。 |
| [Voxel Farm](https://www.voxelfarm.com/chooseproduct.html) | 商用製品。上の開発記録と[2016年の球の例](https://procworld.blogspot.com/2016/03/displacement-and-beyond.html)を参照 | 粗い球から実際に衝突できる起伏を作る。地形の見た目と当たり判定をどこまで一致させるか。 |

## この調査から実験に持ち込むこと

1. **形と模様の境界**　雲の研究で使われる輪郭の透過を、硬い岩にそのまま適用するのは難しい。欠けを通して見える空の広さを測り、どこから形を作る必要があるかを決める。
2. **乱数を使う順番**　川の研究のように、乱数の初期値に加えて、親子をどの順に評価するかにも注意する。区画の生成順を意図的に変えて同じ岩に戻る。
3. **利用者の痕跡**　同じ岩が戻っても、誰かが描いた印だけ宙に浮いては困る。生成できる自然物と人が手を加えた部分を分け、印の位置も検証する。

[湖側と林側から近づく比較実験の手順と測定項目](CONCEPT.md#最初の比較実験)

## 公開の扱いと調査範囲

このリポジトリの [MIT License](LICENSE) は、リンク先の論文、図版、コード、データには及ばない。ここには書誌情報と独自の要約を置き、原典にリンクした。例えば [Venu ほかの公式ページ](https://graphics.unizar.es/projects/MultiscaleGeometry_2025/) が無償利用を案内しているのは、非商用目的でコードとデータを使う場合だ。ここでは比較資料として参照した。

英語・日本語の論文、研究室の公開資料、開発者記事、公開リポジトリを調査した。階層化された球、距離別の造形と質感、細部の破棄と同一性の回復、共有編集の全条件を満たす一つの公開実装は今回確認できなかった。未確認の機能は不在を意味しない。製品の実機比較、特許・商標の権利調査、学術的新規性の判定は範囲外。
