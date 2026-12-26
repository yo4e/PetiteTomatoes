# Petite Tomatoes の先行研究と実装例

[README](README.md)　·　[コンセプトと実験計画](CONCEPT.md)　·　[容量の測り方](BUDGET.md)　·　[文献集（BibTeX）](references.bib)

**調査日　2026年12月24日**　｜　論文19本、プレプリント1本、技術報告・開発記録・公開実装

## 調べたこと

「少数の球で形を決め、細部をテクスチャで補う」「近づくと形を細かくする」「生成結果を捨て、戻ると同じ地形を再現する」のいずれにも先例がある。特に近いのは、造形では **Modeling Clouds Shape**、距離に応じた描き分けでは **Accelerating Signed Distance Functions** と **Voxel Farm**、再現性では **River Networks for Instant Procedural Planets**。

検証する価値があるのは、これらを一つの自然物でつなぐときの挙動だ。例えば、対岸からは模様に見えた岩の割れ目が、近づくと同じ位置で立体になり、反対側から戻っても同じ形に現れるか。保存量、計算時間、見た目の変化を同時に比べたい。

## 視覚と聴覚に、それぞれ何バイト使うか

[湖畔](https://yo4e.github.io/PetiteTomatoes/lake/)で木に背を向けたとき、葉が画面から消えても、葉擦れは背後から聞こえてほしい。枝の形をいつまで持つかと、音をどこから鳴らすかは、別々に判断する必要がある。

Petite Tomatoes では、**実行中に保持するシーンデータを視覚 500,000 B、聴覚 500,000 B に収める**ことを目標にする。各枠を独立に評価する。例えば視覚 600,000 B、聴覚 300,000 B なら、合計は 1 MB 未満でも視覚の目標を超える。端末全体のメモリ使用量や配信ファイルの大きさは別に記録する。

| 先例 | 何に上限を置くか | 湖畔で試すなら |
| --- | --- | --- |
| [Grelaud ほか、2009、4.1節・図4](https://www.cg.tuwien.ac.at/research/publications/2009/GRELAUD-2009-EPA/GRELAUD-2009-EPA-Preprint.pdf#page=4)　`Grelaud2009` | **処理時間の見積もり（ms）**。物体の光沢を描く精度と衝突音を合成する精度を組み合わせ、知覚上の品質が高い組を選ぶ。 | 足が水に触れる瞬間、波紋と水音の精度を一緒に変えて違和感を比べる。 |
| [Tsingos ほか、2004、図1・6節](https://www-sop.inria.fr/reves/Basilic/2004/TGD04/TsingosSiggraph04.pdf)　`Tsingos2004` | **同時に空間処理する音源数**。聞き取れない音を外し、残りをグループにまとめ、代表音源を処理チャンネルに割り当てる。 | 遠い林の葉擦れをまとめる。音源数を減らしたとき、保持する音声データも減ったかを別に測る。 |
| Unreal Engine の[テクスチャ設定](https://dev.epicgames.com/documentation/en-us/unreal-engine/texture-streaming-configuration-in-unreal-engine)と[音声設定](https://dev.epicgames.com/documentation/en-us/unreal-engine/platform-audio-settings-in-unreal-engine)　`EpicTexture`・`EpicAudio` | **用途別のメモリ容量**。テクスチャの `r.Streaming.PoolSize`（MB）と音声ストリームの `Max Cache Size`（KB）を別々に設定できる。各設定が管理する範囲は限られる。 | 画像や音声のキャッシュに加えて、生成した頂点列や展開後の波形がどこに残るかを追う。 |
| [.kkrieger 開発者の記録、2004](https://www.flipcode.com/archives/04-20-2004.shtml)　`Giesen2004` | **配布する実行ファイルの大きさ**。96k ゲーム部門の作品で、テクスチャとモデルを手続き的に生成する。 | [岩](https://yo4e.github.io/PetiteTomatoes/rock/)の生成器を送る量と、生成した岩が占める量を分けて比べる。 |

処理時間とチャンネル数を節約しても、元の音を全部保持していれば波形の容量は変わらない。小さな配布物でも、展開すれば大きくなる。ここで比べたいのは、[二つの上限](BUDGET.md)を守りながら、視界の外に出た物の音を保ち、振り返ったときにその姿を同じ場所に復元できるかだ。今回の調査では、この条件と同じ上限を組み合わせて評価した資料は見つからなかった。

### 音を風景のどこに置くか

- **2003**　[土橋宜典ほか、空気の流れが生む音](https://imelab.jp/doba/projects/aerodynamic_sound/aero_sound.htm)。流体計算であらかじめ用意した音の素材を使い、物の動きや風速に応じた音を作る。湖畔では枝の揺れと風音に同じ風速を与える手掛かりになる。　`Dobashi2003`
- **2026、プレプリント**　[Yoshida ほか、Scene2Sound](https://masaki-lmd.github.io/scene2sound/)。複数の視点で見た同じ物体を対応づけ、音源を三次元空間の位置に固定する。手続き生成の森では、木を作り直した後も同じ枝の方向から鳥の声が聞こえるかを確かめたい。　`Yoshida2026`

## 形と模様の使い分けを比べる三つの資料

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


### 追加参考資料（2026年12月26日）：Matsynth — 生成による表面材質

- **原典**：[Andreas Xirtus / Matsynth](https://github.com/xirtus/Matsynth)（README、MPL-2.0）、[技術報告](https://github.com/xirtus/Matsynth/blob/main/docs/reports/matsynth/index.html)、[着想のきっかけとなった作者の投稿](https://x.com/andreasxirtus/status/2136524711190282720)。書誌キー `Xirtus2026Matsynth`。論文ではなく公開実装・開発者の報告。
- **手法**：樹皮の成長・亀裂、落ち葉の堆積・腐朽、岩の節理・風化を手続き的に生成し、色・法線・粗さ・高さの PBR マップへ焼き出す。種とパラメータから再生成できる。同じ材質を物体内部の座標でも評価する直接描画用 WGSL の実装や、テクセルより細かい模様を距離に応じて平均化する手法もある。
- **作者報告値**：4素材の写真スキャンが 11.0 MB（1K JPEG）、Matsynth の Rust コードと調整曲線が 92 KB。4 CPU コアで 1024² の4素材を生成するのに約2.8秒。森林の距離では比較画像が良好だが、至近距離の樹皮・草・岩には合成感が残ると作者自身が記述。**Petite Tomatoes での実測ではない**。92 KB は生成器の配布量であり、展開後の画像・GPU保持量・描画時の負荷とは別。
- **Petite Tomatoes への応用候補**：実験04「木漏れ日の谷」の岩・白樺の形状生成は維持し、材質を座標・種から直接評価する独立実験を検討する。WebGL 2 の GLSL で数学的原理から独自に試作し、遠近・再訪時の模様の同一性、見た目、配布量、CPU/GPUの保持量、FPS・生成時間を区別して比較する（[視覚500,000 Bの定義](BUDGET.md)）。WGSL は WebGL 2 へそのまま持ち込めない。直接評価のGPU負荷も測定対象とする。
- **ライセンス**：MPL-2.0 はファイル単位のコピーレフト。対象ソースを取り込み、改変して配布する場合は当該ファイルをMPLの下で提供し、ライセンス表示を維持する。別ファイルで独立して作成したコードのMITライセンスまで変更する必要はない。原理やアイデアを参考に独自実装する場合も、先行資料として本項目で出典を残す。単なる言語翻訳・コード複製を独自実装扱いしない（[Mozilla公式FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)）。本項目では外部コード・素材の取り込みや実装、性能の検証は行っていない。



### 追加参考資料（2026年12月26日）：Google GNM — 人体のパラメトリック生成

- **原典**：[Google GNM](https://github.com/google/GNM)、[公式デモ・技術資料](https://google.github.io/GNM/)、[GNM Head 技術報告（arXiv:2607.23687、2026年7月28日）](https://arxiv.org/abs/2607.23687)（書誌キー `Ploumpis2026GNMHead`、公開実装 `Google2026GNM`）。[紹介投稿](https://x.com/bei351009016/status/2136406196898943243) をきっかけに確認。GNM は人体の統計的な形状・表情・ポーズをパラメータで編集するモデル群と推定処理を提供する。
- **構成**：[Head](https://github.com/google/GNM/blob/main/gnm/shape/README_HEAD.md) は17,821頂点、253次元の個体形状、383次元の表情、眼球・歯・舌を含む頭部。[Body（12月21日公開のプレビュー）](https://github.com/google/GNM/blob/main/gnm/shape/README_BODY.md) は37,105頂点、約74,000三角形、352次元の個体形状、383次元の表情、64制御関節（変形用補助関節込み88）。現時点では学習済みの姿勢補正を含まない。[Prediction（12月17日公開）](https://github.com/google/GNM/blob/main/gnm/prediction/README.md) は画像・単眼映像から729の2D顔特徴点（口腔内を含む）と頭部形状・姿勢を推定し、OpenXR表情パラメータにも変換できる。
- **容量と品質**：Bodyの頂点位置だけでも float32×3×37,105＝445,260 B、16 bit三角形索引を単純保持すると約444,000 Bを追加する（仕様からの概算で、法線・UV・骨格・重み・材質・キャッシュ等は未算入）。推定器の軽量な特徴点モデルも公式資料では約33 MB、高精度版は約1.6 GB。配信量、実行時保持量、推定時間を区別する。「30分で毛穴まで再現」は紹介投稿の主張で、公式資料から一般的な所要時間や完成した皮膚・髪・服の品質を保証するものではない。
- **Petite Tomatoes との関係**：自然物をシードで生む研究とは対象・生成法が異なるが、少数の形状パラメータ、共通トポロジーと安定した部位IDで同じ人物を再生成・編集する設計は4derの居住者やアバターに有用。制作時の人体生成器として利用し、別途LOD・メッシュ削減・形状量子化、遠景と近景の再現性を比較する方針が候補。GNMの推定器をそのまま500,000 Bの表示予算内に収めるという意味ではない。実装・取得・実測は未実施。
- **ライセンス**：公式リポジトリはApache-2.0（[LICENSE](https://github.com/google/GNM/blob/main/LICENSE)）。商用利用可能だが、対象コード・モデル配布時にはライセンス、著作権・NOTICE等の該当条件を確認する。参照元の他者の写真を使用するときは別途許諾やプライバシーに注意する。本資料は書誌と独自要約のみ、コード・モデル・画像の取り込みなし。


## この調査から実験に持ち込むこと

1. **形と模様の境界**　雲の研究で使われる輪郭の透過を、硬い岩にそのまま適用するのは難しい。欠けを通して見える空の広さを測り、どこから形を作る必要があるかを決める。
2. **乱数を使う順番**　川の研究のように、乱数の初期値に加えて、親子をどの順に評価するかにも注意する。区画の生成順を意図的に変えて同じ岩に戻る。
3. **利用者の痕跡**　同じ岩が戻っても、誰かが描いた印だけ宙に浮いては困る。生成できる自然物と人が手を加えた部分を分け、印の位置も検証する。

[湖側と林側から近づく比較実験の手順と測定項目](CONCEPT.md#最初の比較実験)

## 公開の扱いと調査範囲

このリポジトリの [MIT License](LICENSE) は、リンク先の論文、図版、コード、データには及ばない。ここには書誌情報と独自の要約を置き、原典にリンクした。例えば [Venu ほかの公式ページ](https://graphics.unizar.es/projects/MultiscaleGeometry_2025/) が無償利用を案内しているのは、非商用目的でコードとデータを使う場合だ。ここでは比較資料として参照した。

英語・日本語の論文、研究室の公開資料、開発者記事、公開リポジトリを調査した。階層化された球、距離別の造形と質感、細部の破棄と同一性の回復、共有編集の全条件を満たす一つの公開実装は今回確認できなかった。未確認の機能は不在を意味しない。製品の実機比較、特許・商標の権利調査、学術的新規性の判定は範囲外。
