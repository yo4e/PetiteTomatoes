# 使える道具と実行手順

[README](README.md)　·　[他の環境に持ち出す](PORTING.md)　·　[発想と方針の変遷](HISTORY.md)

デモは [ブラウザだけで試せます](https://yo4e.github.io/PetiteTomatoes/)。下の例はリポジトリを手元に置き、ルートで実行します。Node.js の例は v24.24.0 で確認しました。npm パッケージの追加は不要です。

| やりたいこと | 最初に開くもの | 得られるもの |
| --- | --- | --- |
| 岩を一個作る | [generator.js](docs/generator.js) | 位置・法線・三角形の配列。単独で動作 |
| トマト一個を別のソフトで開く | [tomato.cjs](ptsg/tomato.cjs) と [OBJ 出力手順](PORTING.md) | 標本 T1 の形状ファイル |
| 白樺を一本作る | [birch.js](docs/lake/birch.js) と [呼び出し例](tests/birch-census.cjs) | 幹や枝と葉の配列、葉の数、照合値 |
| 距離に応じて作り直す | [walk.js](docs/lake/walk.js) と [neighbor.js](docs/lake/neighbor.js) | 湖畔での切り替え・再生成の実装例 |
| 器や実の描き方を調べる | [bowl/index.html](docs/bowl/index.html) | 画面・生成・描画を含む単独 HTML |
| 六つの球と果皮の関係を見る | [球の比較画面](https://yo4e.github.io/PetiteTomatoes/bowl-lab/balls.html) と [実験 03A](EXPERIMENT_03A.md) | 球の個別表示、メッシュと直接描画の比較、容量の再計算 |
| ボクセルから球、補間、質感までを追う | [木漏れ日の谷](https://yo4e.github.io/PetiteTomatoes/valley/) と [実験 04](EXPERIMENT_04.md) | 同じ視点で四段階を比較。赤い木への往復、距離別の球数・形状データの計測 |
| 球の配置から別の形を試す | [Smooth Union の比較画面](https://yo4e.github.io/PetiteTomatoes/bowl-lab/union.html) と [実験 03B のコード・作例](experiments/03b/README.md) | 丸め幅と断面の比較、JSON の編集・保存。方式の採用は未定 |
| 湖畔の音を調べる | [ambience.js](docs/lake/ambience.js) | 外部音源を Web Audio で鳴らす実装例 |
| 容量や再現性を確かめる | [テスト一覧](tests) と [計測規則](BUDGET.md) | 配列、輪郭、保持量の比較 |

## デモを手元で開く

Python 3 がある場合は、次のコマンドでローカルの HTTP サーバーを起動できます。

```sh
git clone https://github.com/yo4e/PetiteTomatoes.git
cd PetiteTomatoes
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

WebGL 2 対応ブラウザで [実験一覧](http://127.0.0.1:8000/) を開きます。終了は Ctrl+C。既に取得済みなら最後のコマンドだけで起動できます。画像の生成やビルドは不要です。

- **[岩](docs/rock/index.html)** は `docs/rock/` と、一つ上の階層の `generator.js`、`shaders.js`、`renderer.js`、`viewer.js`、`style.css` を使います。
- **[湖畔](docs/lake/index.html)** は `docs/lake/` 一式に加えて、上の階層の `generator.js` と `shaders.js` を使います。画像や Worker を相対パスで読むので、この配置を保ちます。
- **[器とトマト](docs/bowl/index.html)** は一つの HTML に収まっています。戻り先の実験一覧は別ページです。

## 岩を一個作る

```sh
node -e "require('./docs/generator.js'); const {data,faces}=RockRecipe.mesh(20261224,true,16); console.log(data.length/6, faces.length/3, data.byteLength+faces.byteLength)"
```

結果は `1538 3072 55344`。頂点数、三角形数、二つの配列の合計バイト数です。これは[湖畔の目印の岩](docs/lake/forest.js)の遠景と同じ設定です。

`RockRecipe.mesh(seed, fine, N)` を呼ぶと、`data` には頂点ごとに位置 XYZ と法線 XYZ の 6 個の float32、`faces` には各三角形の頂点番号が 0 始まりで 3 個ずつ入ります。頂点数に応じて索引は 16 または 32 ビットです。

- `seed` は形の細かな違いを決めます。`RockRecipe.version` と、使ったコードの版も記録すると再現しやすくなります。
- `fine` は欠けや削り、起伏を付けるかを切り替えます。解像度だけを比べるときは同じ値にします。
- `N` は立方体の一辺の分割数で、2〜256 の整数です。省略時は `true` で 96、`false` で 42。三角形数は `12 × N²` です。

`generator.js` の読み込みで `globalThis.RockRecipe` が定義されます。`makeSpecimen(fine)` と同梱の Worker は標本の種を使います。任意の種や分割数を渡すときは `mesh` を直接呼びます。

白い鉱脈や細い割れ目には [shaders.js](docs/shaders.js) の `StoneShaders.mineral`、三次元ノイズ、照明などを使います。[単独表示](docs/renderer.js)と[湖畔](docs/lake/scene.js)は同じ岩肌の処理を共有しています。

## 白樺を一本作る

```sh
node -e "require('./docs/generator.js'); require('./docs/lake/birch.js'); require('./docs/lake/world.js'); const w=LakeWorld(20261224,true), t=w.birch, m=birchSpecimen(t.seed,t); console.log(w.trees.length,m.leafCount,m.signature)"
```

最初の二つは **476 本、10,897 枚**。白樺林の配置を作り、ベンチの隣の一本だけを精密に生成します。別の木は `w.trees` から選び、**その木の種と木の情報を一緒に**渡します。高さや個体指定も形に効きます。

- [world.js](docs/lake/world.js) が地形と配置を決め、[forest.js](docs/lake/forest.js) が地面・小石・草花・ベンチなどを組み立てます。[birch.js](docs/lake/birch.js) が木を作ります。`m.batches` の `kind` 7 は幹・枝、8 は葉です。頂点は 10 要素、配置は別の 8 要素です。[読み込み側の定義](docs/lake/renderer.js)と[描画時の変換](docs/lake/scene.js)を参照してください。
- `m.signature` は形状配列の照合に使います。場所や向き、材質、利用者の編集まで同じかは別に確認します。樹皮と葉の画像は全個体で共有します。
- 周囲の木は [grove.js](docs/lake/grove.js) で遠景をまとめ、[neighbor.js](docs/lake/neighbor.js) で原則 3.5 m 以内から一本を選びます。4.6 m まで保持する余裕を設け、もっと近い木へ入れ替える場合もあります。ベンチの隣の一本には別枠があります。
- 基準木と岩は [walk.js](docs/lake/walk.js) の `LakeDetail` で 6 m 以内で作り、8 m を超えると細部を解放します。ページの操作部分は湖畔専用です。この挙動を他の作品に移すときは [切り替えの試験](tests/neighbor.test.cjs)も参考になります。

## 二種類のトマト

**実験 03** では四つの実の曲面を画素ごとに求め、へたと茎は三角形で描きます。[生成部分だけを呼び出す例](tests/bowl.test.cjs)では、`BowlModel(seed)` で本体を作り、その `heights` と細かさ 0〜2 を渡してへたを作ります。HTML を編集したら、容量計算に使う `htmlBytes` と実ファイルのバイト数を一致させます。

**標本 T1** は形態文法 0.1 の別の実験です。`node ptsg/tomato.cjs` で、トマト一個の分割数、必要量、目印の座標が JSON で出ます。コードからは `plan` で必要量を見積もり、`build` で位置と面を作れます。[入力の仕様](ptsg/tomato.md)　·　[作った形を OBJ で開く](PORTING.md)

[形態文法 0.2](PTSG.md) は設計草案です。任意の物の名前や説明文を渡して世界を作る処理は、これらのツールには含まれていません。

## 球の配置を自分で作る

[実験 03B](EXPERIMENT_03B.md) の [単独 HTML](docs/bowl-lab/union.html) を開き、「名前のない形」を選択。下の「球の配置を編集する」で「今の形を読む」を押すと、選んだ球の座標と半径を変更できます。「自作として表示」で試し、「JSON保存」で編集欄の内容を保存します。表示は最大16球です。

[実験用の JavaScript](experiments/03b/petite-union.js) は Node.js でも動きます。[呼び出し例](experiments/03b/README.md)では、同じ視線が穴を通るかを丸め幅を変えて調べます。

## 格子から歩ける谷を作る

[木漏れ日の谷](docs/valley/)は WebGL 2 で動作します。使えない場合は Canvas 2D に切り替わります。仕組みを追うには、[占有マスを決める](docs/valley/world.js) → [球の配置と補間](docs/valley/kernel.js) → [表示用の形を作る](docs/valley/build.js) の順に読みます。[実験 04 の集計](tests/valley-census.cjs)はブラウザを使わず、指定地点の格子と補間面を取り出す例です。

## 画像と音

**画像を作り直す場合だけ**、次の道具を使います。各ソースの冒頭にコマンドがあります。作業用フォルダで変換し、結果を見てから `docs/lake/` の画像と入れ替えます。

| 生成器 | 出力 | 必要なもの |
| --- | --- | --- |
| [bark.py](tools/lake/bark.py) | 樹皮 `bark.webp` | Python 3、NumPy、SciPy、Pillow |
| [lamina.cpp](tools/lake/lamina.cpp) | 葉の輪郭と葉脈 `leaf.webp` | C++17、OpenMP、ImageMagick |
| [grow.cpp](tools/lake/grow.cpp) | 混交林 `atlas.webp`。`-DWHITE_GROVE` で白樺林用にし、出力名を `birches.webp` に変更 | C++17、ImageMagick |
| [sky.cpp](tools/lake/sky.cpp) | 山と空 `sky.webp` | C++17、OpenMP、ImageMagick |

**音は任意**です。初めてオンにしたときに [Stillwater の固定版](https://github.com/yo4e/stillwater/tree/98d3603da0bfd45dfdded6b6d1e3cb87657ee22a/src) から 20 音源を取得します。[再生処理](docs/lake/ambience.js)は岸や足元、木の位置を参照します。音源の準備順や再生時の乱数も影響するため、形の再現試験だけでは音の一致を確かめられません。[浅瀬での検証課題](https://github.com/yo4e/PetiteTomatoes/issues/5)

## 結果を検証する

下のコマンドはそれぞれ独立しています。通常のテストではブラウザを起動しません。

| コマンド | 確かめること |
| --- | --- |
| `node --test tests/*.test.cjs` | 四つのデモ、一覧、距離制御、標本 T1 の回帰試験 |
| [`node --test tests/union-lab.test.cjs`](tests/union-lab.test.cjs) | 実験 03B の球の寄与、穴の開閉、入力順、公開 HTML と作例の一致など |
| [`node tests/valley-census.cjs`](tests/valley-census.cjs) | 実験 04 の配信量、視点ごとの形状、赤い木・十字・門の格子別の球数と照合値 |
| [`node tests/compare.cjs`](tests/compare.cjs) | 岩の輪郭を 144 分割版と四方向から比較。42 分割の行だけは削りも省略 |
| [`node tests/birch-census.cjs`](tests/birch-census.cjs) | 全 476 本を順に精密化し、照合値の種類と容量を集計。時間のかかる処理 |
| [`node ptsg/crosscheck.cjs`](ptsg/crosscheck.cjs) | T1 の JavaScript 版と [Python 版](ptsg/independent.py)を 150 条件で比較。`python3` も必要 |

画面の仕上がり、音の聞こえ方、実機での待ち時間は、対象の端末でも確認してください。[監査の記録と残る課題](ptsg/checks.md)
