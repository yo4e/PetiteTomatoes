# 実験04「木漏れ日の谷」に近い研究と、試せるツール

2026年12月26日　調査対象 [`f0cdf7a`](https://github.com/yo4e/PetiteTomatoes/tree/f0cdf7ab72741caa8a4bf8e02ada9f5879aaebc6)　｜　[谷を歩く](https://yo4e.github.io/PetiteTomatoes/valley/)　·　[5マスの十字](https://yo4e.github.io/PetiteTomatoes/valley/?mode=box#cross)　·　[4段階の比較画像](media/valley-stages.webp)　·　[実験記録](EXPERIMENT_04.md)　·　[先行研究全般](RESEARCH.md)

**いちばん近い公開実装は、今回調べた範囲では [sjpt/metaballsWebgl](https://sjpt.github.io/metaballsWebgl/marchtestlocal.html) だった。** 球をつなぐ式を谷と同じにでき、ブラウザ上で球の影響範囲と面の細かさを別々に変えられる。身近な造形ツールでは **Blender と Houdini** が同じ式を持つ。実際に Blender に谷の十字と赤い木の球を渡して確かめた。

**遠くは球、近くはなめらかな面、途中で連続的に切り替える**という問いには、分子を原子の集まりとして眺める研究がよく対応する。地形を歩く例では、足元をどう計算するかで参考になる実装が変わる。

| 確かめたいこと | 最初に開くもの | 谷で見る場所 |
| --- | --- | --- |
| 球の間がどれくらい膨らむか | [WebGL の実演](https://sjpt.github.io/metaballsWebgl/marchtestlocal.html) · [Houdini の核の一覧](https://www.sidefx.com/docs/houdini/nodes/sop/metaball.html) | 十字の腕、枝分かれ |
| 近づくときの輪郭の跳びを抑えたい | [Parulek ほか、2014、図3・7](https://vis.uib.no/wp-content/papercite-data/pdfs/Parulek-2014-CLV.pdf) | [赤い木](https://yo4e.github.io/PetiteTomatoes/valley/#tree)の往復 |
| メッシュを残さず、つながった面を見たい | [Kanamori ほか、2008、論文・動画](https://kanamori.cs.tsukuba.ac.jp/projects/metaball/) | [石の門](https://yo4e.github.io/PetiteTomatoes/valley/#gate)の穴、細枝と影 |
| 滑らかな地形に足を載せたい | [Mote を起動](https://nickelm.github.io/mote/) · [NoCubes](https://github.com/Cadiboo/NoCubes) | 小道の起伏、門の下 |
| 空間を区切って離れた所を捨てたい | [Godot Voxel Tools](https://voxel-tools.readthedocs.io/en/latest/smooth_terrain/) · [Voxel Plugin の Ravines](https://docs.voxelplugin.com/1.2/getting-started/world-generation/world-generators) | 近い木の裏、尾根、地面の境界 |

容量についても手掛かりがある。入口の球の配置を材質ごとにビットで持つと、索引込みで **29,696 B** に収まった。ここから曲面の奥行きを直接求める小試験はできた。**質感・影まで含めた 500,000 B と歩行速度の同時達成は未確認**。後半に測定条件と失敗例を載せる。

## 1　この発想は何と呼ばれているか

[元の図](CONCEPT.md#ボクセルを球に置き換える)の「マス → 球 → 面 → 模様」を、論文やソースで使われる言葉に分けると探しやすい。

| 谷の処理 | 検索語 | 対応する実装 |
| --- | --- | --- |
| 物体ごとに埋まったマスを選ぶ | voxel occupancy、procedural voxelization | [world.js](docs/valley/world.js) の `cells`。材質はマスごとに一つ |
| 球の近くほど強い値を足す | metaballs、blobby models、compactly supported radial kernel、particle surface reconstruction | [kernel.js](docs/valley/kernel.js) の `balls` と `stencil`。球を置いた点列と、周囲への寄与を表す関数の畳み込みとも読める |
| 密度が一定になる場所を面にする | implicit surface、isosurface extraction、dual mesh、Surface Nets | [kernel.js](docs/valley/kernel.js) の `skin` と [build.js](docs/valley/build.js)。格子の辺で境界を探し、周りの頂点を結ぶ |
| 空間上の位置から木目や岩肌を決める | solid texturing、world-space procedural textures | [material.js](docs/valley/material.js)。三角形が変わっても同じ世界座標で模様を引ける |
| 近くで精密に作り直す | view-dependent LOD、procedural refinement、hysteresis | [world.js](docs/valley/world.js) の `level` と [walk.js](docs/valley/walk.js)。今は木一本など物体単位 |

谷には独立に変えられる細かさが三つある。①球を置くマスの幅 `s`、②面を探す標本間隔 `s/n`、③模様の空間周波数。赤い木の `s` は 64 → 32 → 16 cm、通常の `n` は 2、看板は 4。**①を変えると球の集合自体が変わる。②を変えると同じ曲面の近似が変わる。** 現在の「球／補間／仕上げ」は利用者が選ぶ表示で、遠くなると自動的に球表示になる仕組みはまだない。

### 単球と2球で、同じ手法か判定できる

同じ物体・同じ材質の球だけを集める。中心からの距離を `d`、元の半径を `r = s/2`、影響が届く半径を `R` とすると、谷の式は次のように書き換えられる。

```text
K(d) = w × max(0, 1 − d²/R²)³       w = (1 − r²/R²)⁻³
F(p) = Σ K(各中心から p までの距離)     表面は F(p) = 1
```

| 部位 | R | R/r | w |
| --- | ---: | ---: | ---: |
| 通常 | 1.55s | 3.10 | 1.39046707 |
| 十字の本体のみ | 1.08s | 2.16 | 2.06199350 |

単球なら `K(r)=1`。隣り合う2球の中心を `s` 離すと、両中心のちょうど中間で断面半径は `√((R²−r²)(1−2^(−1/3)))`、通常 **0.666378s** になる。球をそのまま描くと接点しかない場所に、元の半径を上回る太さの橋ができる。これが丸みと、狭い穴がふさがる現象の両方を説明する。孤立球の見える範囲で画素を絞ると、この橋を落とす。

歴史的には [James F. Blinn, *A Generalization of Algebraic Surface Drawing*（1982）](https://www.microsoft.com/en-us/research/wp-content/uploads/1982/07/p235-blinn.pdf) が原子のガウス分布を加算して分子の面を描いた。谷では一定距離で寄与が厳密にゼロになる。式がさらに近いのは流体の [Müller・Charypar・Gross, *Particle-Based Fluid Simulation for Interactive Applications*（2003）第3.5節 式20](https://matthias-research.github.io/pages/publications/sca03.pdf)。`poly6` の `(h²−d²)³` と定数倍の関係にある。谷では孤立球の半径が合うよう係数を決める。流体の運動計算を導入せず、近傍探索と密度勾配から法線を求める部分だけを使える。

## 2　同じ球を渡せるツールを比べる

### WebGL で最も近い実装　sjpt/metaballsWebgl

[実演](https://sjpt.github.io/metaballsWebgl/marchtestlocal.html)で `cubic` を選び、`radInfluence` を 3.10、`isol` を 1 にする。例えば `rad` が 0.1 なら `s` は 0.2 に相当する。`res` を変えると球の配置を変えずに抽出の粗さを比較できる。デモの初期設定は `exp`。試したのはデモ付属の球配置で、谷の球を渡したのは次の Blender の試験。

- [三次の核と正規化](https://github.com/sjpt/metaballsWebgl/blob/8d0bbb9ab2700d6f832e9d171a79415b675003c4/marching.js#L1317-L1370)は `d²/r²` を入力し、`a=R/r` として `max(0,a²−d²/r²)³/(a²−1)³` を返す。上の式と一致する。[候補球を足す処理](https://github.com/sjpt/metaballsWebgl/blob/8d0bbb9ab2700d6f832e9d171a79415b675003c4/marching.js#L1475-L1548)も公開されている。
- **動作確認**　Chrome 159、Apple M4、WebGL 2。100球、上記の設定、既定の Marching Cubes で曲面を確認。境界球の半径が NaN というログは出た。[Surface Nets の試験分岐](https://github.com/sjpt/metaballsWebgl/blob/8d0bbb9ab2700d6f832e9d171a79415b675003c4/marching.js#L1652-L1660)は交点平均と法線を格納するが、この環境でチェックを入れると頂点シェーダーの `#version` 位置でコンパイルに失敗し、形が消えた。追試はまず既定の抽出法で行う。
- [作者の説明](https://github.com/sjpt/metaballsWebgl/tree/8d0bbb9ab2700d6f832e9d171a79415b675003c4)では動く大量の球を毎フレーム再計算する。[密度](https://github.com/sjpt/metaballsWebgl/blob/8d0bbb9ab2700d6f832e9d171a79415b675003c4/marching.js#L1414-L1423)と[セル情報](https://github.com/sjpt/metaballsWebgl/blob/8d0bbb9ab2700d6f832e9d171a79415b675003c4/marching.js#L1604-L1613)を仮に各 100³ 要素の RGBA32F で持つと、2枚で 32,000,000 B。谷で借りたいのは近傍を絞る処理。静止物は距離段階が変わった範囲だけ更新したい。

手軽な対照は [three.js Marching Cubes デモ](https://threejs.org/examples/webgl_marchingcubes.html)（初期描画を確認）。[r180 の `addBall`](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/objects/MarchingCubes.js#L512-L594) は逆二乗型から定数を引く。見た目が似ても、つなぎ目の太さを比較する際は核をそろえる必要がある。

### Blender と Houdini　同じ密度場を作るレシピ

**Blender 5.2.3** の [`densfunc` と場の合計](https://github.com/blender/blender/blob/v5.2.3/source/blender/blenkernel/intern/mball_tessellate.cc#L313-L436)は球なら上式そのもの。物体と材質の組ごとに別のメタボールファミリーを用意し、拡大率1、`threshold=1`、各 `BALL` に `radius=R`、`stiffness=w` を指定する。材質をまたいで混ぜると、谷では別の面になる幹と葉まで融合する。

**Houdini** は [SideFX Metaball SOP の Kernel Function 表](https://www.sidefx.com/docs/houdini/nodes/sop/metaball.html)を参照。`RenderMan` の式 `1−3t²+3t⁴−t⁶` は `(1−t²)³`。`Field Radius` で XYZ 各軸を `R`、`Weight` を `w` とし、各セル中心に複製して同じ部品の中で足す。`Threshold Radius` は単球の表面半径を指定する別のモード。こちらは公式仕様との照合まで。

**Blender での追試**　セル幅を1として原点を移し、球の中心を格子座標に 0.5 を足した位置に置いた。単球と2球に加え、`Valley.cells(g,0)` から十字の本体と、赤い木の幹・葉をそれぞれ独立に投入した。次は評価後のメッシュで得た値。

| 入力 | Blender の標本間隔設定 | 結果 |
| --- | ---: | --- |
| 単球 | 1/32 | 頂点の中心距離 0.499985〜0.500000。理論値 0.5 |
| 2球、中心 (±0.5, 0, 0) | 1/32 | 辺と x=0 平面の交点168個で半径 0.666292〜0.666302。理論値 0.666378 |
| 十字5球、材質12 | 1/8 | 1,376頂点。谷の式で計った密度のずれの95百分位 0.000606 |
| 赤い木の幹・枝など36球、材質1 | 1/2 | 570頂点、同 0.00458 |
| 赤い木の葉154球、材質2 | 1/2 | 1,142頂点、同 0.00543 |

密度のずれは全頂点で `abs(F(p)−1)` を求め、昇順の `ceil(0.95×頂点数)` 番目を取った。長さや見た目の誤差ではない。谷の同じ木は 573＋1,144 頂点。谷には交点・曲率補正や量子化があるので、同じ場から作っても頂点列や陰影まで一致するとは限らない。

<details>
<summary>Blender の最小追試用 Python（空のシーンで実行）</summary>

```python
import bpy, math
R = 1.55
centers = [(-0.5, 0, 0), (0.5, 0, 0)]
mb = bpy.data.metaballs.new("Pair")
mb.resolution = mb.render_resolution = 1/32
mb.threshold = 1
for p in centers:
    e = mb.elements.new(type='BALL')
    e.co, e.radius, e.stiffness = p, R, (1-(0.5/R)**2)**-3
obj = bpy.data.objects.new("Pair", mb)
bpy.context.scene.collection.objects.link(obj)
ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
mesh = ev.to_mesh()
radii = []
for edge in mesh.edges:
    a, b = [tuple(mesh.vertices[i].co) for i in edge.vertices]
    if a[0]*b[0] <= 0 and a[0] != b[0]:
        radii.append(math.hypot(*[(a[i]*b[0]-b[i]*a[0])/(b[0]-a[0]) for i in (1, 2)]))
print(len(radii), min(radii), max(radii))
ev.to_mesh_clear()
```

十字なら `R=1.08`、中心は `(0,2,0),(0,3,0),(0,4,0),(-1,3,0),(1,3,0)` の各軸に 0.5 を足す。断面の試験は2球専用。

</details>

### 同じ「球をなめらかに」でも形が違う例　OpenVDB

[OpenVDB 12 の `rasterizeSmoothSpheres`](https://github.com/AcademySoftwareFoundation/openvdb/blob/v12.0.0/openvdb/openvdb/points/impl/PointRasterizeSDFImpl.h#L486-L529) は同じ三次の重みを使うが、その和で割って中心と半径を平均する。もう一つの [`ParticlesToLevelSet`](https://github.com/AcademySoftwareFoundation/openvdb/blob/v12.0.0/openvdb/openvdb/tools/ParticlesToLevelSet.h#L729-L772) は球の符号付き距離の小さい方を採る。

2球の中央断面で比べると、**球の和集合は半径 0、加重平均は 0.5s、谷の密度加算は約 0.66638s**。同じ半径、両球に重みが届く条件での連続式からの計算。実際の格子化では標本間隔や最小半径にも依存する。枝の膨らみを抑えたい場合、同じ球のリストで加重平均を試す価値がある。谷の形を保存する場合は加算で止める。

## 3　距離で形を変える研究と、歩ける実装

### 最も近い距離切り替えの先例は分子の可視化にある

Parulek・Jönsson・Ropinski・Bruckner・Ynnerman・Viola（2014）[Continuous Levels-of-Detail and Visual Abstraction for Seamless Molecular Visualization](https://doi.org/10.1111/cgf.12349)（[本文4〜5節](https://vis.uib.no/wp-content/papercite-data/pdfs/Parulek-2014-CLV.pdf)）は、近くで溶媒排除面、中距離でガウス密度面、遠くで原子球を表示する。球の集約と陰影の簡略化も扱う。視点からの距離に応じ、境界の帯でだけ二つの関数を計算して混ぜ、遠方では四角の上に球を直接描く。

谷で借りるなら、まず**球の配置を固定し、つなぎ方だけを変える**。近景は `F−1`、遠景は `max_i((r−d_i)/s)` として内側が正になるようそろえ、境界帯で重みを変える。孤立球の表面で勾配の大きさもそろえると、片方の式に偏りにくい。重みを位置ごとに変える場合、法線には重みの勾配も入る。穴の開閉、シルエットの変化と二重評価の負荷を調べ、その後に球の粗密を変える。論文の画素別リスト（A-buffer）の保持量まで谷に適するとは限らない。

| もう一つの問い | 一次資料・実装 | 共通点、違い、借りる部分 |
| --- | --- | --- |
| 近くでも平らな場所は粗くできるか | Ohtake・Belyaev・Alexa・Turk・Seidel（2003）[Multi-level Partition of Unity Implicits](https://home.eps.hw.ac.uk/~ab226/papers/sig03obats.pdf) · [試作と動画の案内](https://home.eps.hw.ac.uk/~ab226/software/mpu_implicits/webpage.html) | 局所二次式を重み付きでつなぎ、誤差の大きい八分木セルだけ分割する。入力は法線付き表面点。谷では内部を含む球中心の代わりに、`F=1` の交点と勾配を使い、岩の平面と枝の股を別の密度にする。 |
| 戻る順が違っても同じ物にできるか | Derzapf・Ganster・Guthe・Klein（2011）[River Networks for Instant Procedural Planets](https://cg.cs.uni-bonn.de/backend/v2/files/publications/derzapf-2011-river/pdf/derzapf_Planets_cd71999d4a.pdf) | 惑星の分割で頂点ごとの乱数種と分割回数を管理する。谷の物体単位の種を、枝の系譜や区画の固定座標まで分ければ、非同期の完成順や途中の枝の省略で別の枝の乱数列が変わるのを防げる。 |
| 画面で必要な解像度だけ扱えるか | Zirr・Dachsbacher（2015）[Memory-Efficient On-The-Fly Voxelization of Particle Data](https://diglib.eg.org/items/7f52b400-0c7f-4c13-8165-96fc87d27594) · [本文、図2](https://cg.ivd.kit.edu/publications/2015/voxelparticlesurfaces/voxelized_particle_surfaces_egpgv2015.pdf) | 粒子を視錐台に沿った二値格子に入れ、画面をタイル処理して奥行き方向の出入りを圧縮する。均質な流体向け。視点依存の結果は使い捨て、材質・裏側・影用の元の世界は別に保つ。 |

### 地形、木、材質まで含めた先例

- **洞窟を歩く**　Mark・Berechet・Mahlmann・Togelius（2015）[Procedural Generation of 3D Caves for Games on the GPU、3節・図9](https://lup.lub.lu.se/record/5464981/file/5464988.pdf)。L-system の経路に変形したメタボールを置き、ボクセルに値を書き、Marching Cubes と三方向からのテクスチャ投影で洞窟を作る。谷は最初に占有マスを決めるため順序が違う。門や小道では先に通れる幅を確保し、凹凸や筋を空間座標で加える設計が参考になる。
- **材質付きの地形からアーチを作る**　Peytavie・Galin・Grosjean・Merillou（2009）[Arches、3.2〜3.3節](https://perso.liris.cnrs.fr/eric.galin/Articles/2009-arches.pdf) · [著者ページ](https://perso.liris.cnrs.fr/apeytavi/website/publication/hal-00463263/)。空気を含む材質の層を柱ごとに持ち、立方体内の材質の体積率が半分になる所を面にする。離散的な材質から連続面を作る点が近い。縦に長く連続する地面や門では、占有ビットと層の長さのどちらが小さいか試せる。球の核を残すなら、格納時だけ層にまとめる。
- **木の枝の付け根**　Galbraith・MacMurchy・Wyvill（2004）[BlobTree Trees](https://cspages.ucalgary.ca/~blob/pdf/2004_cgi_tree_modeling.pdf)。枝の骨格を規則で作り、滑らかな結合と鋭い樹皮の稜を使い分ける。谷では同材質の近い球が一律に混ざる。枝の親子だけを滑らかに結び、たまたま近い別枝には混ざらない識別子を付ける比較ができる。識別子と追加の評価は費用になる。

### 実際に歩けるもの、組み込めるもの

| 例 | 体験・一次資料 | 谷との違いと試せること |
| --- | --- | --- |
| nickelm / Mote | [ブラウザ](https://nickelm.github.io/mote/) · [地形](https://github.com/nickelm/mote/blob/324ef30ec43870a4762de84b60efd9ba311e209c/js/TinyPlanet.js#L113-L152) · [接地](https://github.com/nickelm/mote/blob/324ef30ec43870a4762de84b60efd9ba311e209c/js/SphericalFPSController.js#L139-L153) | 小惑星を歩き、Fで線表示。ノイズと球の和差で編集し、Surface Nets で面を出す。足元も同じ場に問い合わせる。単一解像度で、谷の密度加算や距離切り替えとは異なる。初期地形の描画まで確認。 |
| Cadiboo / NoCubes | [配布](https://modrinth.com/mod/nocubes) · [衝突の説明](https://github.com/Cadiboo/NoCubes#collisions) · [SurfaceNets.java](https://github.com/Cadiboo/NoCubes/blob/38904f71b818a1f4770c5253b9a1dd522201babc/common/src/main/java/io/github/cadiboo/nocubes/mesh/SurfaceNets.java#L34-L74) | Minecraft Java 版のブロックを維持し、表示と近くの衝突に共通の抽出処理を使う。球の場を経由しない。衝突も試すにはクライアントとサーバー双方に導入する。 |
| Zylann / Godot Voxel Tools | [滑らかな地形](https://voxel-tools.readthedocs.io/en/latest/smooth_terrain/) · [実装](https://github.com/Zylann/godot_voxel) · [サンプル](https://github.com/Zylann/voxelgame) | 符号付き距離場と Transvoxel で区画をつなぐ。物体の途中で粗密を変える実装の比較対象。滑らかな地形のサンプルの自由飛行と、接地を伴う歩行は区別する。 |
| Voxel Plugin Legacy 1.2 / Unreal Engine | [Ravines](https://docs.voxelplugin.com/1.2/getting-started/world-generation/world-generators) · [LOD](https://docs.voxelplugin.com/1.2/core-systems/voxelworld/world-size-and-level-of-details) · [衝突](https://docs.voxelplugin.com/1.2/core-systems/voxelworld/collisions-and-navmesh) · [ソース](https://github.com/VoxelPlugin/VoxelPluginFreeLegacy) | 3Dノイズで谷を作る例。進行方向の予測、描画と別に足元の衝突精度を確保する仕組みがある。先読みと見えない衝突用形状にも保持量を割り当てる必要がある。 |

後三者は資料・ソースの比較で、インストール試験はしていない。谷の [`Paths.move`](docs/valley/walk.js#L15-L28) は水平位置を半径14.9 m内に収め、円形の障害物を避ける。手動歩行の高さは地表を追わない。**面を滑らかに描けることと、起伏に沿って歩けることは別の試験になる。** 谷なら足元だけ一定の精度を保ち、上下に `F−1` の符号変化を探して二分する。地面固有の高さ補正を含め、前の高さから届く上向きの面を選ぶ。門の屋根への飛び移りや、表示切り替えで足が浮く現象を検査する。

## 4　面を持つか、その場で交点を求めるか

### 面を残す場合の系譜

1. **Surface Nets**　Gibson（1998、[MERL 技術報告 1999、図4](https://www.merl.com/publications/docs/TR99-24.pdf)）は二値の医用画像から境界セルごとに節点を作り、セル内に拘束して反復緩和する。谷の交点平均により近いのは Lysenko（2012）[Smooth Voxel Terrain, Part 2](https://0fps.net/2012/07/12/smooth-voxel-terrain-part-2/) の [JavaScript 実装](https://github.com/mikolalysenko/mikolalysenko.github.com/blob/master/Isosurface/js/surfacenets.js#L68-L188)。頂点索引表を2断面で循環させる。谷では解析勾配を使った Hermite 補正、細枝の縮みを抑える補正、対角の一部で頂点を分ける処理も残したい。断面を使い回して減るのは生成中の作業領域。
2. **同じ解像度で分割**　[fast-surface-nets 0.2.1 の Rust 実装](https://docs.rs/fast-surface-nets/0.2.1/src/fast_surface_nets/lib.rs.html#282-340) は16³の区画に両側1層ずつ足した18³の例と、境界の面を片側だけが出す規則を持つ。谷でも同じ球集合と標本位置で小分けし、境界の標本を作るためにさらに `R` 先までの球を読む。隣の区画を捨てても境界の法線と陰影が再現するか確認する。
3. **粗密の境界をつなぐ**　Ju・Losasso・Schaefer・Warren（2002）[Dual Contouring of Hermite Data、3〜4節](https://people.eecs.berkeley.edu/~jrs/meshpapers/JuLosassoSchaeferWarren.pdf) は交点と法線で局所誤差を評価し、八分木の最小の符号変化辺を基準に面を張る。Lengyel（2010）[Transvoxel](https://transvoxel.org/) の [遷移表](https://github.com/EricLengyel/Transvoxel/blob/main/Transvoxel.cpp#L371-L495) は Marching Cubes 系で解像度比2対1、境界9標本の512通りを扱う。谷は段階ごとに球が変わり、偶数 `n` の標本も半刻みずれ、粗い標本が細かい標本の部分集合にならない。表だけを移植してもつながらない。まず同じ場と共通の標本座標を定める。

### メッシュを保存しない場合の系譜

- **球の寄与が切り替わる場所で分ける。** Kanamori・Szego・Nishita（2008）[GPU-based Fast Ray Casting for a Large Number of Metaballs、3〜4節・付録](https://kanamori.cs.tsukuba.ac.jp/projects/metaball/eg08_metaballs.pdf) は、視線が影響球に出入りする位置を集め、区間ごとに Bézier clipping で交点を解く。谷の式も寄与する球が一定の区間では視線パラメーターの高々6次式。論文の画素別のリストを持たず、谷の規則格子を手前から一マスずつたどる案が考えられる。
- **安全に進める距離を求める。** Galin・Guérin・Paris・Peytavie（2020）[Segment Tracing Using Local Lipschitz Bounds、3.2節](https://doi.org/10.1111/cgf.13951) · [著者の実装](https://github.com/aparis69/Segment-Tracing)。[実験03B](EXPERIMENT_03B.md) は球の符号付き距離を丸めながら合成する。04の `F−1` は密度差で、メートルとして視線を進めると飛び越す。長さ `ε` の区間で方向微分の絶対値が `L` 以下なら、`L>0` のとき `min(ε, abs(F−1)/L)` まで進める。接線付近の収束や回数上限での取りこぼしは別途検査する。
- **実装の対照。** [Microsoft の DXR サンプル（2018）](https://github.com/microsoft/DirectX-Graphics-Samples/blob/750d71b6501e522cb497498c6d92ac8aea45596e/Samples/Desktop/D3D12Raytracing/src/D3D12RaytracingProceduralGeometry/VolumetricPrimitives.hlsli#L124-L198) は影響球で探索区間を絞り、密度を固定分割で調べる。少数球用で核も別。長い区間で固定回数だけ調べると細い枝を失う。

**どこまで既知か。** マスから場を作る、球の密度を加算する、曲面を抽出・直接描画する、距離に応じて表現を混ぜる、種から作り直す、の各要素には先例がある。谷で研究として比較しやすいのは、**同じ離散的な配置を共通入力にして、十字の腕、枝の隙間、門の通り抜け、戻ったときの模様を、どの表現なら瞬間ごとの容量制約下で守れるか**。今回の資料から、この組合せの世界初や、他方式に対する優位は言えない。

## 5　補足実験　いまの谷で何が容量を使うか

[予算の定義](BUDGET.md)に合わせ、1 KB ＝ 1,000 B。無音のため視覚 500,000 B を各瞬間に判定する。以下は論文の数値と区別して、この谷で測った値と計算した値を示す。

### 公開版の実測

公開ページから取得した HTML・CSS・JS 計10ファイルは調査対象の [docs/valley](docs/valley/) とバイト単位で一致した。新規プロファイルの最初のナビゲーションとページ側の Resource Timing で、本文の `encodedBodySize` 合計 **32,035 B**、`decodedBodySize` 合計 **76,485 B**。ヘッダーや Worker 内部の `importScripts` の再取得を含む総通信量は未測定。配信ファイルに含まれる種とシェーダーは、圧縮前のコードに含めて一度数える。

| 状態 | 占有マス（地面の繰り返し込み） | 球の形状 B | 仕上げの形状 B |
| --- | ---: | ---: | ---: |
| 入口を直接開く | 53,066 | 137,242 | 5,686,118 |
| 赤い木のそばを直接開く | 54,773 | 142,363 | 6,876,794 |
| 「赤い木を往復」中に観測した最大 | 64,774 | 171,214 | 7,742,558 |
| 同じ道から入口に戻る | 56,145 | 145,327 | 6,033,946 |

直接開いた値は [既存の集計](tests/valley-census.cjs)を再実行。往復時の形状は公開版の `bufferData` と `deleteBuffer` を計測側で記録した有効バイト数。往復のマス数は `Paths.tour(i/200)`（i=0〜200）で各段階の直前の LOD を引き継ぎ、即座に生成が終わるとして別集計した。この計算の最大・帰着時の形状量はブラウザの値と一致した。赤い木は粗→中→細→中→粗に戻る。帰着時に他の8グループが初回と異なるのは、近づく時と離れる時の境界が違うため。[再訪テスト](tests/valley.test.cjs)では同じ段階の赤い木の球と頂点・索引が再接近時にも一致した。異なる端末間のビット一致は未検証。

**入口の41.43倍の内訳**　地面は64区画を格子幅別に3形状で共有する。球は実体45,706個の座標各3 Bと共通の四角124 Bで `45,706×3＋124`。補間面は頂点219,241個（位置3、法線3、陰影1を各2 B）と索引1,308,372個（各2 B）で `219,241×14＋1,308,372×2`。入口の主描画は球95,914三角形、仕上げ421,904三角形。最初の影の描画はさらに各84,622、388,628三角形。描画に送る数と保持する形状量は別に数えた。

| 入口の視覚データ | 球 B | 仕上げ B | 根拠 |
| --- | ---: | ---: | --- |
| コード・UI | 76,485 | 76,485 | 圧縮前、共通ファイルは1回 |
| WebGL 形状 | 137,242 | 5,686,118 | 上記の実測 |
| 模様と地面の画像 | 699,048 | 699,048 | RGBA8、256²〜1²を2枚。割当寸法から算出 |
| 影 | 12,582,912 | 12,582,912 | 2048² × 深度24ビットの名目値。物理配置は別 |
| **ここまでの小計** | **13,495,687** | **19,044,563** | **両方とも超過** |

[renderer.js](docs/valley/renderer.js) は球表示でも画像と影を確保する。タッチ優先の 1024² でも影だけで名目 3,145,728 B。表に未算入の保持物に、物体表・材質・障害物・モデル管理・Worker 側で再生成する表・核のキャッシュなどがある。同じ実体を共有する分は1回、CPU と GPU の両方に残す分や切替中の新旧併存は両方数える。現行の `install` は対象の旧形状を先に解放し、[Worker](docs/valley/worker.js) は配列を転送する。最終出力の色・深度、生成中だけの作業領域、ブラウザやドライバーの実確保量は別枠。

### 時間と作業領域

- **観測条件**　Chrome 159 ヘッドレス、Apple M4、ANGLE Metal、1320×854、DPR 1。公開版の仕上げで2往復、球で1往復。石の門の初期描画と、十字での4表示の切り替えも確認した。計測用の呼び出し記録を含む単一環境の値。
- **描画**　描画命令を出した animation frame の間隔を記録。初回と操作待ちを含む400 ms以上の間隔を除くと仕上げ2,039件、球1,021件で、ともに中央値・95百分位は約16.7 ms。最大は66.6 / 16.8 ms。更新周期の制限を受ける。GPU 単体時間、全端末での性能、二方式の同速性は判断できない。
- **生成**　仕上げで Worker に渡した214件。`ValleyBuild.make` 内の経過時間は中央値1.1、95百分位7.9、最大27.9 ms。送信から受信までの95百分位8.5 ms。細かい赤い木は27.9、24.7 ms。生成は描画と並行するためフレーム間隔とは足し合わせない。
- **一時配列の試算**　細かい赤い木の大きい方の部品で、密度・勾配・マスク・索引表など主要配列の割当量の和が約10.8 MB。`M` を余白込み標本数、`E` を符号変化辺数、`V` を頂点数とすると [`skin`](docs/valley/kernel.js) で `21M＋24E＋32×ceil(4E/3)＋28V` B。ほかに球配列、転送前のパックなどがある。メモリの同時ピークを測った値ではない。

## 6　球の軽さで滑らかな面を描くための比較

| 方法 | 入口での効果 | 追加の費用・限界 |
| --- | --- | --- |
| 現行メッシュのうち描画に送る物体だけ残す | 主描画分 4,993,016 B。影を落とす物体も含めると 5,571,722 B | [集計用 WebGL](tests/valley-view.cjs)で主描画と影の頂点配列を別々に記録し、共有分を重複除去。現在の左右・前後判定での集計。上下・遮蔽・物体内部の選別は含まない。 |
| 近い物体だけ面にする | 主描画対象で水平原点距離4 m未満、地面を除く6群だけでも 1,680,922 B | 細かい赤い木一本が 676,790 B。遠景を消しても足りず、大きな物体の内部を分割する必要がある。 |
| 頂点や標本を減らす | 索引を維持し仮に頂点を8 Bにしても 4,370,672 B。別試験で地面・看板を維持し他を `n=1` にすると 1,493,568 B | 前者は便宜上の試算。[Cigolle ほか、2014](https://jcgt.org/published/0003/02/01/paper.pdf) の八面体法による法線圧縮に加え位置や陰影も詰める必要がある。後者は `Kernel.skin` の再集計。枝、穴、陰影の等価性は未検証。 |
| 球の占有表から密度面を直接引く | 配置・索引 29,696 B、区間を飛ばす候補表込み 62,464 B | CPU で符号化・復号と部分的な交点検査を実施。GPU 描画、地面の補正、影、陰影の再現は別途必要。 |

### 占有を1マス1ビットで持てる範囲

物体・材質ごとの最小の直方体を取り、各マスに球があるかを1ビットで記録した。球の半径と位置は格子から分かる。入口の直方体は合計148,604マス、部品ごとに32ビット境界まで詰めると **19,148 B**。物体247件×20 B（原点・格子幅・先頭部品・部品数・段階）と部品335件×16 B（最小座標・材質・寸法・核の種類・オフセット2個）を加え、幅256の R32UI を想定し末尾を1,024 B単位に切り上げた。

| CPU 上の配置試験、単位 B | 入口 | 赤い木のそば |
| --- | ---: | ---: |
| 直方体のビット列と索引 | 29,696 | 32,768 |
| 空の4³区画を省き、16ビットの区画索引を持つ案 | 34,816 | 38,912 |
| 直方体に、面を含み得るマスの表を追加 | 62,464 | 70,656 |

この谷では小さな物体が多く、空の区画を省く節約より索引と余白が高くついた。候補表は各軸に前後1マスを足し、各球からマスまでの最短距離で評価した寄与の上限の和が `1−10⁻⁶` 以上なら1を立てる。さらに外の層では最寄りの中心まで最低 `1.5s`、寄与できるのは最大1球で上限は0.001未満。実際に場を計算するときは2マス隣の寄与も捨てない。通常は周囲3³個と各軸の±2の6個、計33個までを調べればよい。斜めの2マス先は最短でも `√(2.5) × s > 1.55s`。

**位置による増加の上限を試算した。** 同じ種、自動 LOD、更新が完了した静止時、隙間なく詰め直せる条件で、配置のみ 50,176 B、候補表込み 108,544 B 以下。水平の x, z 各 −15〜15 m の範囲を各軸0.25 m刻みの121×121点で覆い、最寄りの点からの誤差 `0.25/√2 m` を各物体の離脱距離に加えた。各点で取り得る段階の最大費用を物体ごとに足し、地面は3段階全てを1回ずつ計上して最大を取った。手動固定・非同期で残った旧段階・断片化を含む上限ではない。

**再現性の落とし穴**　両地点で復号した全マスの座標と材質の集合は一致した。しかし部品順を保ち、内部だけをビット順（x最速、次にy、z）で再度面にすると、入口で 219,241 頂点中468、木のそばで 265,039 頂点中517に量子化1段の差が出た。索引列は一致。位置は最大 1/512 m、法線・陰影は最大 1/32767。既存の照合値は座標の順にも依存し、浮動小数の加算順も変わる。旧版との完全一致には元の走査順を再生する。新方式なら順序を仕様化し、集合の一致、同じ実装での再訪一致、異なる実装の画質差を分ける。

### 小試験　ビット列だけから面が見つかるか

独立した CPU 計算で、十字、枝、葉、門を材質ごとに正面から平行投影し、ビット列から最初の密度面を探した。区間内で各球が取り得る最大寄与を足し、1に届かない区間を捨て、残りを手前から二分した。これと、一定間隔で `F≥1` を探す簡易法を比べた。

| 部品 | 基準で面に当たった視線 | 刻み s/2 で全て見落とす | s/4 | s/8 |
| --- | ---: | ---: | ---: | ---: |
| 十字・粗・材質12 | 296 | 0 | 0 | 0 |
| 赤い木の幹・細・材質1 | 15,128 | 49 | 13 | 0 |
| 赤い木の葉・細・材質2 | 42,456 | 4 | 1 | 0 |
| 門・細・材質6 | 69,916 | 21 | 4 | 1 |

条件は各部品の最小箱に全方向2マスの余白、1マス幅に8画素、画素中心から −Z 方向。箱の手前端から刻み始める。基準は区間長 `10⁻⁶s` 未満まで分け、端点で内部を確認。倍精度での数値比較で、全ての接線を保証するものではない。表は奥の別の面を拾った場合を見落としに含めない。刻み `s/2` では幹でさらに13本が最初の面より1刻みを超えて奥に進んだ。**十字だけの成功では細枝や門を保証できない。**

同じ投影で、量子化済みの三角形を表裏とも画素中心で検査すると、幹では密度面だけに当たる視線87本、三角形だけに当たる視線16本。両方に当たる視線の手前の奥行き差は95百分位で約 `0.103s`（約1.65 cm）。直接評価で同じ式を守っても、今の面の近似や補正とは差が出る。これは一方向の形状比較で、画面全体の画質や GPU 速度の評価は含まない。

<details>
<summary>手元で入口と赤い木の容量を再集計する</summary>

調査対象のリポジトリ直下、Node.js 22.23.4。既存テストは8件とも通過した。下の追加計算は箱ごとのビット数から必要な配列長を求める。描画はしない。

```sh
node tests/valley-census.cjs
node --test tests/valley*.test.cjs
node <<'JS'
const {Valley:V, Paths:P} = require('./tests/valley-view.cjs')
for (const camera of [P.start, P.tree]) {
  const soil = new Set()
  let bytes = 20 * V.groups.length, mask = 0
  for (const g of V.groups) {
    const l = V.level(g, camera.x, camera.z)
    if (g.kind === 'soil') {
      if (soil.has(l)) continue
      soil.add(l)
    }
    for (const {vox} of V.cells(g, l).parts) {
      const d = [0, 1, 2].map(k => {
        const v = vox.filter((_, i) => i % 3 === k)
        return Math.max(...v) - Math.min(...v) + 1
      })
      const size = r => 4 * Math.ceil(d.reduce((a, x) => a * (x + 2*r), 1) / 32)
      bytes += 16 + size(0)
      mask += size(1)
    }
  }
  console.log([bytes, bytes + mask].map(n => 1024 * Math.ceil(n / 1024)))
}
// [29696, 62464]  [32768, 70656]
JS
```

</details>

## 7　この谷で最初に試すこと

**最優先は、同じ球のまま、つないだ面を直接描く小さな比較実験。** 最初から谷全体の実装を替える必要はない。

1. **形の基準を固定する（小）。** 単球、2球、十字、赤い木の幹、石の門を選ぶ。種 `20261224`、材質、球の配置、カメラ、光、[今の空間模様](docs/valley/material.js)を固定し、現行 Surface Nets、連続場の CPU 基準、WebGL 2 直接描画を比較する。まずLODは固定。孤立半径、中央断面、輪郭の差、最前面の深度、法線、門の貫通、細枝の本数を記録する。
2. **影まで含めて描く（中〜大）。** 部品の箱を影響半径まで広げ、占有ビットを整数テクスチャから引く。区間上限で空間を飛ばし、最初の交点で深度と勾配法線を出す。光からも同じ面を調べる。現行の頂点の陰影は別に近似が必要。地面は上向き面の選択と縁の固定があるので、最初は現行タイルを共用する。画素負荷が高ければ、投影面積が大きく毎フレーム高価な部分だけに容量上限付きで小さなメッシュを残す。
3. **距離切り替えと接地を検査する（中）。** 分子可視化の方法で狭い距離帯だけ球と曲面を混ぜる試験と、球の大きさを変える試験を分ける。入口から赤い木を2往復、門の下を通過、急旋回、逆順で再訪。赤い木では進入時の 9 / 4 m と離脱時の 4.6 / 9.85 m をまたぎ、同一段階に戻したときの配置、模様の滑り、足元の跳び、影の消失を比較する。
4. **採否を判断する。** 同じ解像度でCPU生成・待ち・転送・GPU主描画・影の時間を分け、各95百分位と最悪フレームを記録する。例として60 Hzなら16.7 msを目安にし、携帯端末も別測定。画質を守れた条件ごとに、新旧併存を含む各瞬間の保持量が 500,000 B 以下か判定する。見落としや穴の閉塞があれば速度にかかわらず原因を特定する。

**予算案の感度**　例えば配置 50,176 B、現行の地面3種 135,690 B、64角の RGBA8 と RG8 を縮小段階込みで 32,766 B、256角の深度16ビットで 131,072 B、コードに仮に 96,000 B を置くと **445,704 B**。配置表には地面の元の球も残す。残り 54,296 Bで管理表、CPU に残るコピー、描画補助、切替を賄えるかは未検証。候補表込みの上限 108,544 B に替えると **504,072 B** で既に枠を超す。影は同じ50 m幅なら1画素が約2.4 cmから19.5 cmになり、木漏れ日が失われ得る。`garden` は読み出す2成分に絞れるが、解像度を落とせば道や根元の陰影も変わる。影の範囲を狭める案も同じ視点で比べたい。

この試算が示すのは、球から曲面を再構成するための入力は小さく持てることと、面を使わない方式では描画時間と木漏れ日の品質が次の判断材料になること。現行デモは比較の基準として残す。
