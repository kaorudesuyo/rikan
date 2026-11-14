# 利瞰 RIKAN

J-REIT 28投資法人が保有するオフィスビル967棟を、**地図・相場・銘柄・査定**の4つの入口から、一棟ずつの数字で確かめるアプリです。
外部への通信を一切行わない、単一HTMLの静的サイトです（データベース v3.2）。

## 画面

| 画面 | 答える問い | 主な利用者 |
|---|---|---|
| 俯瞰 | 何から見ればよいか（4つの問いから各画面へ） | はじめての人 |
| 地図 | あのビル・あの街はどんな数字か | 金融・営業・コンサル、総務 |
| 相場 | このエリアの賃料・坪単価・利回りはいくらか（エリア×築年） | 総務・経営企画、CRE |
| 銘柄 | この銘柄はどんなビルを持っているか（立地・築年・含み益・PM・費用・認証） | 個人投資家、金融 |
| 査定 | 似たビルはいくらで評価されているか | CRE・経理 |

どの画面からも、ビルを選ぶと同じ「物件カード」が開きます。右上の「探す」は、ビル名・住所・エリア・銘柄名・証券コードに対応します。

## 構成

```
src/01_head.html   スタイル（CSS）
src/02_body.html   画面の骨組み
src/10_core.js     データの展開、指標の計算、統計、DOM生成
src/20_map.js      地図エンジン（境界データを自前で描画。外部タイルなし）
src/30_ui.js       ルーター、検索、シート、物件カード
src/40_views.js    5つの画面
src/data.json      物件・法人・市場指標（tools/build_data.py が生成）
src/map.json       市区町村・都道府県の境界（tools/build_map.cjs が生成）
build.mjs          結合して public/index.html と public/_headers を生成
tests/             正確性・静的検査・座標・操作・ペネトレーションテスト
tools/             データ生成、確認用サーバー
```

**`public/index.html` を直接編集しないでください。** CSPのハッシュが一致しなくなり、画面が表示されなくなります。必ず `src/` を編集して `npm run build` を実行します。

## コマンド

```bash
npm run build         # public/ を生成
npm test              # ビルド＋正確性（DBとの全件突合）＋静的検査＋座標検査（依存パッケージ不要）
npm run serve         # http://127.0.0.1:8080 で確認（本番と同じヘッダーを付与）
npm run test:browser  # 操作試験とペネトレーションテスト（要 playwright：npm i --no-save playwright）
```

ビルド・配信・基本の試験は **Node.js だけで動き、npm パッケージを一つも使いません**。

## 公開（Netlify）

GitHub の main ブランチへ push すると、Netlify が `node build.mjs` を実行して `public/` を公開します。
設定は `netlify.toml`、HTTPヘッダーは `public/_headers`（自動生成）です。

## データを更新するとき

```bash
python3 tools/export.py     <DBのxlsx>              # 分析ビューの数式と全項目を突合しながら work/raw.json を作る
python3 tools/geocode.py    <Geolonia latest.csv>   # 住所 → 町丁目の代表点
node    tools/build_map.cjs <N03-21_210101.json>    # 境界データ（対象の市区町村が変わったときだけ）
python3 tools/build_data.py <DBのxlsx>              # src/data.json と tests/expected.json
npm test
python3 tools/crosscheck.py <DBのxlsx> tests/crosscheck.json   # 画面固有の集計を Excel から独立に再計算して照合
```

## 指標の定義（DB v3.2「分析ビュー」「法人サマリー」と同一）

- 利回りと含み損益は**期末の鑑定評価額**が基準。年換算は「×12÷期間月数」で、期中取得・譲渡などの物件は算定から除外
- 月坪収入単価＝賃貸事業収入÷月数÷賃貸可能面積（坪）。共益費・駐車場・水道光熱費の収入を含み、契約賃料・募集賃料とは異なる
- 銘柄の値は Σ分子÷Σ分母（鑑定評価額または面積による加重）。エリアの相場は物件ごとの値の中央値で、3棟未満は表示しない
- 空欄は「開示なし・未収録」で、0ではない。環境認証・PM会社を収録していない銘柄は「収録なし」と表示する
- 環境認証は DB の認証名称（CASBEE-不動産、CASBEE-ウェルネスオフィス、BELS、DBJ Green Building認証、LEED O+M など）で扱い、「CASBEE」単独では表示しない

## 出典・ライセンス

- 物件データ：各投資法人の決算短信・有価証券報告書・公式サイト（データベース v3.2）
- 境界：国土数値情報（行政区域データ、国土交通省）を加工（スマートニュース メディア研究所の軽量化データを利用）
- 位置：Geolonia 住所データ（CC BY 4.0）。町丁目の代表点であり、番地の位置ではない

情報の整理を目的としたもので、投資判断の助言ではありません。セキュリティの方針と検査結果は `SECURITY.md` を参照してください。
