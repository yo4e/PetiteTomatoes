# 他の環境で使う

[README](README.md)　·　[使える道具と実行手順](TOOLS.md)　·　[発想と方針の変遷](HISTORY.md)

まず岩やトマトを一個、手元の作品に置いてみたいなら **OBJ** が近道です。近づくと欠けが見え、離れると細部を解放するところまで試したい場合は、生成器と、作品側で細かさを切り替える処理が要ります。

| 環境 | 入口 | このリポジトリでの確認範囲 |
| --- | --- | --- |
| WebGL 2 | [実験一覧](https://yo4e.github.io/PetiteTomatoes/) | 公開デモの実行環境。岩の形と材質のコードを二つの場面で共用 |
| Godot | [OBJ を読み込む](https://docs.godotengine.org/en/stable/tutorials/assets_pipeline/importing_3d_scenes/available_formats.html) | 4.8 stable で下の二つを Mesh として読み込み、三角形数を確認 |
| Blender | Wavefront OBJ をインポート | 4.3.2 で同じ二つの頂点数と面数を確認 |
| Unity | [標準形式の OBJ](https://docs.unity3d.com/6000.0/Documentation/Manual/3D-formats.html) を読み込み、作品の材質を指定する | 応用案。Unity 上での動作は未検証 |
| Three.js | 岩の配列を [BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html) に渡す | 応用案。専用アダプターは未提供 |

[実験 03B の Smooth Union](EXPERIMENT_03B.md) は、球の配列と丸め幅を [JavaScript または GLSL ES 3.00](experiments/03b/README.md) で評価する試作です。下の OBJ 出力は標本 T1 用です。03B の OBJ 出力や他のエンジンへの移植は未検証です。

[実験 04 の谷](EXPERIMENT_04.md)では、[生成処理](docs/valley/build.js)から球の中心と半径、または補間面の頂点と索引を取り出せます。座標は物ごとの原点を基準にします。補間面の位置は 512 で割ってメートルに戻し、原点を足します。谷の他エンジンへの移植は未検証です。

## 形を取り出す

Node.js を使い、リポジトリのルートで実行します。以下は Linux / macOS のシェルでの例です。出力先に同名のファイルがないことを確認してから試してください。

### トマト一個

```sh
node ptsg/tomato.cjs '{"variant":"B","pixels":320}' --obj > T1-B.obj
```

[標本 T1](ptsg/tomato.md) の実とへたを一つの OBJ に書き出します。`B` は付け根に浅いくぼみがある案、`320` は実の見かけの直径をピクセルで指定した値です。中心が原点、へた側が +Y、基準半径が 1。ファイルに入るのは位置と三角形です。UV、法線、材質は含みません。

ブラウザの[実験 03](EXPERIMENT_03.md) は別の描き方を使っています。器や水滴、四つの実をまとめて書き出すコマンドはありません。

### 岩一個

[既存の生成器](docs/generator.js)の配列を OBJ の行に変換する例です。以下をルートに `export-rock.cjs` として保存し、`node export-rock.cjs` を実行します。`rock.obj` が既にあるときは書き込みを中止します。

```js
const fs = require('node:fs')
require('./docs/generator.js')
const { data, faces } = RockRecipe.mesh(20261224, true, 16)
const lines = ['o Rock']
for (let i = 0; i < data.length; i += 6) {
  lines.push('v ' + data.slice(i, i + 3).join(' '))
  lines.push('vn ' + data.slice(i + 3, i + 6).join(' '))
}
for (let i = 0; i < faces.length; i += 3) {
  const ids = Array.from(faces.slice(i, i + 3), n => n + 1)
  lines.push('f ' + ids.map(n => n + '//' + n).join(' '))
}
fs.writeFileSync('rock.obj', lines.join('\n') + '\n', { flag: 'wx' })
```

この例は湖畔で遠景に使う 16 分割の岩です。最後の引数を 96 にすると精密な形を取り出せます。岩の形を見比べるときは種と `true` をそろえます。位置、法線、三角形を出力し、石英の白い筋や錆色は含みません。岩は中心から各方向に一つの表面を求める作りです。貫通穴や洞窟の内部を直接生成する用途は未検証です。

## 読み込みを確かめる

| 出力 | OBJ の頂点数 | Godot の三角形数 | Blender の面数 |
| --- | ---: | ---: | ---: |
| `T1-B.obj` | 3,178 | 6,232 | 6,232 |
| `rock.obj` | 1,538 | 3,072 | 3,072 |

2026年12月25日、[検証したソース](https://github.com/yo4e/PetiteTomatoes/tree/11c794545d2643d8094e4cc37d910ade235c5dc0) と Node.js 24.24.0 で出力。Godot は空のプロジェクトでヘッドレスインポート後に `get_faces().size() / 3`、Blender はバックグラウンドで読み込み後に `len(mesh.polygons)` を確認しました。実機の見栄えや速度、特定のゲームへの統合は未確認です。

### Godot で一個置く

1. テスト用プロジェクトの `res://` 以下に OBJ をコピーし、インポートを待ちます。ここでは Mesh として読み込みます。
2. 3D シーンに `MeshInstance3D` を置き、インポート済みのリソースを `Mesh` に指定します。ライトを置き、既存の材質を割り当てます。
3. 大きさと向きを合わせ、表裏から観察します。T1 のへたは薄い一枚の面です。裏側が消える場合は材質のカリングを無効にして確認します。実とへたを別々に着色するには、面のグループ分けなどを追加します。
4. プレイヤーが触れる場合は、ゲーム側で当たり判定を用意します。装飾を増減しても、通れる幅や足元の高さが意図せず変わらないか確認します。

### Blender で形を調べる

OBJ のインポートで前方を −Z、上を Y にして読み込みます。編集モードでへたの付け根や岩の欠けを確認し、必要に応じて面の向き、法線、UV や材質を整えます。別の形式に変換しても、元の JavaScript の生成規則は付いてきません。

## 動きや質感まで移す場合

静止した形を読み込めたら、次に何を再現したいかで作業を選びます。

| 欲しい振る舞い | 参考にするコード | 移植先で行うこと |
| --- | --- | --- |
| 種から形を作る | [岩の配列の仕様](TOOLS.md#岩を一個作る) | JavaScript のある環境では生成器を呼ぶ。ほかの環境では制作時に書き出すか、規則を移植する |
| 岩を回しても白い筋が動かない | [StoneShaders.mineral](docs/shaders.js) と [湖畔での利用](docs/lake/scene.js) | 物体の局所座標で鉱脈や粒子を計算する。三次元ノイズや照明を移植するか、表面に焼き付ける |
| 再訪時に同じ枝に会う | [白樺](docs/lake/birch.js) と [木の選択](docs/lake/neighbor.js) | 種、個体の情報、生成規則の版、配置を保存。編集を残すなら部位の識別子と差分も管理する |
| 近くでだけ精密にする | [LakeDetail](docs/lake/walk.js) と [描画資源の解放](docs/lake/renderer.js) | 粗い形を残し、近景の生成と解放に違う距離を使う。離れた後に届いた計算結果を採用しない |

**配列を直接使う場合。** Three.js なら岩の 6 要素を位置と法線の各 3 要素に分け、`position`、`normal`、頂点番号を対応付けます。Godot の [ArrayMesh](https://docs.godotengine.org/en/stable/classes/class_arraymesh.html) に直接渡す場合は、座標変換後の三角形が手前から見て時計回りになるか確認します。上の OBJ 読み込みとは別の手順です。

**動作確認の順番。** 最初に一個だけ置き、目印を一つ決めます。正面と裏から形を確認し、いったん離れてから同じ位置に戻ります。目印と配置が戻ること、実際に不要なデータを解放できたこと、移動中に入力が止まらないことを別々に確認します。近景と遠景を両方読み込んで片方を隠すだけでも見た目は変わるため、[保持量](BUDGET.md)も測ります。

## コードと素材の扱い

ソースを取り込む場合は [MIT License](LICENSE) の著作権表示と許諾文を一緒に保管してください。湖畔の音源は [Stillwater 側のファイル](https://github.com/yo4e/stillwater/tree/98d3603da0bfd45dfdded6b6d1e3cb87657ee22a/src)です。音源を同梱するときは参照先の条件も確認してください。
