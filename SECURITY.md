# セキュリティ方針と検査結果

対象：利瞰 RIKAN v2.1（静的サイト。GitHub → Netlify で配信）　検査日：2026年11月14日

## 1. このシステムに「ないもの」

攻撃される面を持たないことを、最も強い対策としています。

| ないもの | その結果、成立しない攻撃 |
|---|---|
| サーバー側のプログラム（PHP・Node・データベース・API・関数） | リモートコード実行、SQLインジェクション、サーバー乗っ取り |
| ログイン・Cookie・ブラウザ保存（localStorage など） | セッション乗っ取り、CSRF、認証回避、個人情報の漏えい |
| 外部への通信（CDN・フォント・解析・地図タイル） | 供給網攻撃、利用者の閲覧情報の第三者送信 |
| npm パッケージ（ビルド・配信・基本試験は Node.js のみ） | 悪意あるパッケージの混入、インストール時スクリプトの実行 |
| フォーム送信、外部リンク | フィッシングへの誘導、オープンリダイレクト |

## 2. PHPの脆弱性（PHP2Shell：CVE-2026-109618／CVE-2026-109619、関連 CVE-2026-115560）について

2026年10月21日に修正版（PHP 8.5.12／8.4.27／8.3.36／8.2.35）が公開された脆弱性で、PHP-FPM・mod_php・php-cgi など
**PHPでWebリクエストを処理するサーバー**が対象です。

**本システムは対象外です。** 根拠は次のとおりです。

- リポジトリと配布物に PHP のファイル・設定が存在しない（`tests/static.test.cjs` が毎回検査）
- 配信は Netlify の静的ファイル配信のみで、PHP の実行環境がない。Functions・Edge Functions も使っていない
- `/index.php`・`/phpinfo.php`・`/wp-login.php`・`/xmlrpc.php` などへの要求は、すべて 404 を返す（`tests/pentest.test.cjs` で確認。`netlify.toml` でも `*.php` を一律 404 に固定）

**本システムの外側で、ご自身での確認が必要な点**（こちらからは確認できません）

1. 独自ドメインを使う場合、同じドメインやサブドメインが、以前のレンタルサーバー（PHP・WordPress など）を指したまま残っていないか。残っていれば、そちらが PHP2Shell の対象になりえます。使っていないDNSレコードは削除してください
2. Netlify の管理画面で、Functions・Edge Functions・ビルドプラグインが無効（0件）であること
3. お使いのルーター・NAS・VPN機器など、管理画面にPHPを内蔵する機器のメーカー告知

## 3. 多層防御（仮にコードに欠陥があっても、ブラウザ側で止める）

- **Content-Security-Policy**：`default-src 'none'`。実行できるのはハッシュが一致する5本のスクリプトだけ。`unsafe-inline`・`unsafe-eval` は不使用。
  スタイルもハッシュ指定で、`style` 属性は禁止。`connect-src 'none'` により外部送信は全面禁止
- **Trusted Types**（`require-trusted-types-for 'script'`、ポリシーなし）：`innerHTML` など、HTML文字列をDOMへ流し込む操作そのものをブラウザが拒否
- **DOM生成**：コード中に `innerHTML`・`eval` などは一切なく、表示はすべて `textContent`／属性設定（ビルド時と試験時に検査）
- **URL**：ハッシュは正規表現で形式を限定し、IDは収録データに存在するものだけを受理
- **HTTPヘッダー**：HSTS（2年・preload）、`X-Frame-Options: DENY`＋`frame-ancestors 'none'`、`nosniff`、`Referrer-Policy: no-referrer`、
  COOP／COEP／CORP、Permissions-Policy（カメラ・位置情報などを全拒否）
- **CI**：権限は読み取りのみ、`npm install` なし、生成物とソースの一致を検査

## 4. ペネトレーションテストの結果（`npm run test:browser`）

本番と同じヘッダーを返すローカルサーバーに対し、Chromium から実際に攻撃を行いました。**成立した攻撃は0件**です。

| 攻撃 | 内容 | 結果 |
|---|---|---|
| URLへの注入 | 13種のXSSペイロード×7箇所、プロトタイプ汚染、10万文字、NULバイト、別オリジン誘導、300回の連続遷移 | 不成立。画面は正常に応答 |
| 入力欄への注入 | 検索欄・査定フォームへのXSS、上限解除した長大入力、`1e309`・`NaN` などの不正数値、選択肢の改ざん | 不成立。文字列としてのみ表示 |
| データの汚染 | 物件名・住所・PM会社・注記・法人名などに `<img onerror>` を混入させ、全画面と検索結果を表示 | 不成立。文字列としてのみ表示 |
| 注入口があったと仮定 | `innerHTML`／`insertAdjacentHTML`／`document.write`、`eval`／`Function`、スクリプト要素・イベント属性・style の注入 | すべてブラウザが拒否 |
| 情報の持ち出し | `fetch`・画像ビーコン・`sendBeacon`・WebSocket・Worker・iframe・フォーム送信で外部へ送信 | 外部への要求は0件 |
| クリックジャッキング | 別オリジンのページから iframe で埋め込み | 表示されない |
| 探索・パストラバーサル | PHP・WordPress・`.env`・`.git`・ソース類など36パス、`../` の符号化違い11種 | すべて 404／400 |
| HTTPメソッド | POST・PUT・DELETE・PATCH・TRACE・OPTIONS | すべて 405（確認用サーバー） |

この過程で見つけて直したもの

- 旧版の確認用サーバー（`npm run serve`）は、`../` で `public/` の外のファイルを読める作りでした（開発時のみ・本番には無関係）。作り直しました
- 旧版のCSPは `style-src 'unsafe-inline'` を許していました。ハッシュ指定に改め、`style` 属性も禁止しました
- 旧版はDOMの一部を HTML 文字列で組み立てていました。全面的に廃止し、Trusted Types で再発を防いでいます

## 5. 残るリスクと、運用で守ること

コードでは守れない部分です。

1. **GitHub・Netlify のアカウント**が乗っ取られると、内容を書き換えられます。両方で二要素認証（できればパスキー）を有効にし、
   GitHub は main ブランチの保護（直接 push の禁止、レビュー必須）を設定してください
2. Netlify の「Asset optimization（HTMLの後加工）」は無効のままにしてください（`netlify.toml` で無効化済み。有効にすると画面が表示されなくなります）
3. 公開後に `curl -sI https://<公開URL>/` で、上記のヘッダーが付いていることを一度確認してください
4. Trusted Types に対応していない古いブラウザでは、その層だけが働きません（CSPとDOM生成の方式による防御は有効です）
5. 物理面：公開・更新に使う端末の画面ロックとディスク暗号化、公共の場での覗き見・無人放置への注意

脆弱性を見つけた場合は、公開の Issue ではなく、リポジトリの「Security」→「Report a vulnerability」から連絡してください。
