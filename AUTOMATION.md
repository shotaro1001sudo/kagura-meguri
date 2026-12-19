# 自動化の一覧

このサイトで、人の手を使わずに動いている仕組みの一覧です。時刻はすべて日本時間です。
GitHub Actions の画面: https://github.com/shotaro1001sudo/kagura-meguri/actions

## PDCA(週1回まわる)

自動化は、ばらばらに動くのではなく、**週次の振り返り**を中心に1週間で1周します。

```
Plan  計画     data/weekly-review.json の focus(掲載が少ない地方・時刻未定の開催)
  │            analytics/focus.json(このPC・非公開。検索で求められている題材・未掲載の開催・note の反応)
  │              → note の題材選び・月次の調査の優先順位に使う
  │            data/social-performance.json(SNSのテーマ別の反応)→ SNSで出す順番に使う
  ▼
Do    実行     週次の自動収集(月 4:00)→ 公開(毎日 2:00〜3:00)→ SNS予約(毎晩 21:15 に翌日分)→ note(2日に1回)
  │
  ▼
Check 点検     週次の振り返り(月、収集の直後。GitHub)
  │              掲載数(14/30/60日・地方別)、収集の結果、SNSの予約数(予定の本数との差)・取りこぼし、読み物の残り、
  │              SNSの反応(テーマ別の倍率。実数は公開しない)、好み診断の根拠と対象(docs/quiz.md の「定期メンテ」)、
  │              英語ページの訳の古さ(data/kagura-info-en.json・data/regular-en.json。日本語の本文が変わった種類・定期公演を知らせる)
  │              このPCの仕組みの脈(週次の分析の公開の跡・note の最後の投稿日)、先週の「やること」が何件片付いたか
  │            分析(このPC。1本のタスクが、日付で3つの回を切り替える。比べる期間は7日ずつ)
  │              速報(3日に1回): 売上と KPI、営業の連絡の期限、計測の健全性、直近3日の異常(原因の検索語・ページまで)
  │              週次の深掘り(6日ごと): 上に加えて、前週比・検索語ごとの改善の余地・流入元・前回の改善の効果・収益の施策の効果・仕組みの点検と、
  │                Fable によるマーケターの深掘り(ファネルと目標からの逆算・セグメント・営業・需要と供給・仮説と ICE)。改善案は仮説を確かめる順に出す
  │              月次の方針(毎月2日以降の最初の回): 上に加えて、3〜6か月の推移・来月の方針・季節の準備・四半期の見直し
  ▼
Act   改善     振り返りの Issue に「今週やること」(担当: 人 / Claude)。何週つづいているかを付け、3週つづいたら目立たせる。先週の Issue は閉じ、手書きの未完了は持ち越す
                 SNS は反応のよいテーマを自動で先に出す
                 検索の改善案は ID(SEO-日付-番号)付きで analytics/ に。実施したかと効果を、翌週以降に自動で確かめ、効いた型・効かなかった型を学びとして残す
                 検索されているのに未掲載の開催は、月次の調査を待たず、その週の「Claude に頼めること」に上げる
```

**最終目標と KPI:** 売上(広告・アフィリエイトの報酬と、協賛・有料プランの収入)の月額の目標と期限、そこから作った KPI、収益化の案は、非公開の `analytics/plan.json` にあります。採用・見送り・目標の数・手入力の実績(楽天・AdSense・直接の契約)は、管理者用ページの **「目標・収益」** で決めます。月曜の検索・アクセス分析は、まず売上と KPI の実績を出して(バリューコマース・GA4 は自動。提案・契約の数は営業の台帳から)目標に対する遅れと営業の進み具合(1週の目安に対する提案の数・連絡の漏れ)を点検し、改善案を売上への効果の順に並べます。

**数字の置き場所:** 掲載数などサイトの数字は公開(GitHub)。アクセス数・検索の数字は公開しない(非公開スプレッドシートと、このPCの `analytics/`。git に入らない)。SNS は倍率だけ公開し、実数は Buffer の画面で見る。

**中長期の分析の土台(2026-11-13 から):** 統合管理台帳の 13_計測内訳(検索語・ページ・流入元などの直近28日の内訳)は毎日置き換わるので、3日に1回の分析が読むたびに `node scripts/analytics-history.mjs save` で `analytics/history/<期間の末日>.json` に写して残す(非公開)。`node scripts/analytics-history.mjs trends` は、日ごとの記録(analytics/series.json)と残した内訳から、月ごとの合計・前月比・前年同月比と、検索語・ページを重ならない28日ずつ(直近 / その前 / 約3か月前)比べた伸び縮みを `analytics/trends.json` に書く。週次の振り返りの推移(data/weekly-review.json の history)は、前の年と比べられるよう104週(約2年)残す。

**運営者が毎週すること(月曜)**

1. 9時すぎに届く通知のあと、管理者用ページ(デスクトップのショートカット、または `npm run admin`)を開く。最初に出る **「やること」** に、人が決めること・対応することが、全部のメニューから集まっている。上から順に片付ける
   - 保留中の開催を決める: 公式情報を確かめて「掲載」か「却下」(すぐにサイトに反映)
   - 申請・問い合わせに対応する: 「受信箱」で、掲載・却下・返信
   - 営業の相手に連絡する: 「営業」で、連絡する日が来た相手に連絡し、今週の提案が1週の目安に届くまで候補に送る。送ったら「送った」、返事が来たら「返信があった」を押す(非公開の `analytics/pipeline.json`。提案した数・契約数の目標の数字に自動で入る)
   - Claude に頼む: いちばん上に、「週次の振り返り」Issue の【Claude】の項目が、頼む文つきで出る。「頼む文をコピー」して Claude に貼る(Claude の項目は、頼まれるまで進みません)。その下の、分析が出した「Claude が進められること」も、やるものは同じように頼み、終わったら「済みにする」
   - 振り返りで、自分が行うこと(振り返りの【人】の項目): 確認先のリンクから確かめ、終えたら Issue にチェック
   - 検索・計測の改善案を決める: やるものは「頼む文をコピー」して Claude に貼る(Claude はコミットのメッセージに ID を入れ、実施の確認に使う)。やらないものは「見送る」(同じ案が出なくなる)
   - 目標・収益を決める: 「目標・収益」で、決めていない収益化の案・目標の数字(KPI)を「採用」か「見送る」。先月の楽天・AdSense・直接の契約の実績を「実績を入れる」に入れる
2. 「やること」のいちばん上の3つの信号(サイト・自動の仕組み・サイトへの反映)に「注意」「停止」があれば、押して「動いているか」で確かめる
3. 気づいたことは Issue にコメントするか、`- [ ] やること` を本文に書き足す(来週に持ち越される)


目安(今後30日の掲載30件、保留10件以下など)は [scripts/lib/weekly-review.mjs](scripts/lib/weekly-review.mjs) の `TARGETS` で変えられます。

## 1日の流れ

| 時刻 | 名前 | やること | 詳しく |
|---|---|---|---|
| 2:00〜3:00(毎日) | build-and-deploy | サイトを組み立てて公開。終わった開催の整理、「今週末」「今月」ページの更新。起動は Google 側の Apps Script(下の「深夜の公開」)。GitHub の予定実行(3:00)は予備で、今日すでに公開済みなら何もしない | [deploy.yml](.github/workflows/deploy.yml) / [nightly-deploy-trigger.gs](scripts/apps-script/nightly-deploy-trigger.gs) |
| 4:00(月曜) | weekly-collect | 開催情報を集め、検査に通ったものを掲載。怪しいものは保留にして Issue で確認依頼(先週の確認依頼は閉じる) | [COLLECT.md](COLLECT.md) |
| 収集の直後(月曜) | weekly-review | SNSの反応を集め(data/social-performance.json)、note の最後の投稿日を公開の RSS で読み、週次の振り返り。数字の点検と「今週やること」の Issue。data/weekly-review.json を更新 | [weekly-review.yml](.github/workflows/weekly-review.yml) / [SOCIAL.md](SOCIAL.md) |
| 7:31 ごろ(毎日) | Apps Script(Google 側) | GA4・Search Console の数字を、非公開スプレッドシート(統合管理台帳の 12〜14)に保存 | [docs/analytics-quality.md](docs/analytics-quality.md) |
| 21:15(毎晩)・5:15(毎朝) | post-social | 晩に、翌日のX投稿6本(7時から4時間ごと)を Buffer に予約(GitHub の起動が遅れても朝の枠が飛ばない)。朝は空いた枠だけ埋める | [SOCIAL.md](SOCIAL.md) |

### 深夜の公開(Apps Script から起動、2026-11-17 から)

GitHub の予定実行は 2026-11-08 ごろから毎日3〜7時間遅れ、3:00 のはずの公開が朝〜昼になっていた。Apps Script の時刻の起動は決めた1時間の中で動くので、[nightly-deploy-trigger.gs](scripts/apps-script/nightly-deploy-trigger.gs) が毎日 2:00〜3:00 に公開のワークフローを起動する(`workflow_dispatch`)。

- **予備:** deploy.yml の予定実行(3:00、実際は遅れて朝〜昼)は残してある。日本時間の今日すでに公開が成功していれば、組み立て・公開を飛ばす(`gate`)。Apps Script が動かなかった日も、遅れて公開はされる。
- **鍵:** GitHub の fine-grained token(対象はこのリポジトリだけ、権限は Actions の Read and write だけ)を、Apps Script の Script properties の `KAGURA_GITHUB_DISPATCH_TOKEN` に本人が入れる。ソースや Git には書かない。期限が切れると 401 で止まり、Apps Script の失敗の通知メールが届く(公開は予備が続ける)。新しい token を同じ名前で入れ直せば戻る。
- **有効にする手順(本人):** ① token を作る → ② 統合管理台帳の Apps Script にこのファイルを足し、Script properties に token を入れる → ③ `triggerKaguraNightlyDeploy` を手動で実行し、GitHub の Actions で build-and-deploy が動いたのを確かめる → ④ `installKaguraNightlyDeployTrigger` を手動で実行する。
- **状態:** 2026-11-22 に設定済み(試しの起動で公開が成功し、毎日のトリガーは1件)。token の期限は 2027-11-22。期限の前に、新しい token を作って同じ名前で入れ直す。

## AI役員チーム(クラウド、2026-12-13 から)

毎朝 8:13 ごろと夕方 19:07 ごろ、Claude の「役員チーム」(CEO・データ・編集長・マーケ・営業・エンジニア)が動き、掲載・修正の PR を作ってマージし、夕方に運営者へ報告します。お金と社外への連絡は運営者の承認を取ります。役割と決まりは [docs/ai-team.md](docs/ai-team.md)。

## Claude の定期タスク(このPC)

Claude デスクトップアプリの「定期タスク」で動きます。**このPCが起動していて、Claude アプリが開いているときだけ**動きます。設定は `C:\Users\shota\.claude\scheduled-tasks\` にあります。
どれも、始めに `git fetch` で GitHub 上の最新データ(週次収集の結果と data/weekly-review.json)を読みます。書くのは `analytics/`・NOTE-LOG.md(どちらも git に入らない)と、週次の分析が公開する2つのファイル(`data/media-stats.json`・`data/social-hooks.json`)だけです。

**止まったときの気づき方:** 管理者用ページの「やること」の上の信号と、「動いているか」の信号(週次の分析・Note の投稿・予定タスク)と、週次の振り返りの Issue(分析は `data/media-stats.json` の日付、note は公開の RSS の最後の投稿日で確かめ、止まっていれば【人】の項目に出る)。

| 名前 | いつ | やること | 状態(2026-11-10) |
|---|---|---|---|
| kagurameguri-weekly-analytics(分析。速報・深掘り・月次) | 3日に1回 9:00(毎月1・4・7…日。2026-11-13 から。以前は毎週月曜) | **分析はこの1本にまとめた(2026-11-13)。** 回の種類は日付で決まる: 月の2日以降の最初の回は「月次の方針」、前回の深掘り(state.json の loop.lastDeep)から6日以上なら「週次の深掘り」、それ以外は「速報」(売上・KPI・営業の期限・計測・異常の検知だけ。新しい改善案は出さない)。深掘りは、Agent で Fable に頼み、`analytics/deep-<日付>.md`(ファネルと目標からの逆算・セグメント・営業・需要と供給・チャネル・仮説と ICE・やめること・次の7日/30日)を書かせる。仮説は state.json の hypotheses で検証を続ける。月次の回は、旧「中長期の分析」の内容(`analytics/monthly-<先月>.md`・`longterm.json`・`seasonality.json`)も書く。以下はどの回にも共通の土台: Google Drive のコネクタで非公開スプレッドシート(売上 11・GA4/Search Console 12〜14)を読み(ブラウザは使わない)、目標(analytics/plan.json)に対する売上と KPI、営業の進み具合、前週比・改善案(SEO-ID 付き)・前回の改善の効果・収益の施策の効果・X の書き出し・好み診断を `analytics/weekly-<日付>.md` に。`analytics/state.json`(提案の追跡・学び・仕組みの点検)と `analytics/focus.json`(次の計画)も更新。Claude が進められること(ADV-…、週5件まで)・計測の改善案(MEAS-…、週2件まで)・営業の候補(週3件まで)・収益化の案(週2件まで)を管理者用ページに出す。`data/media-stats.json` と `data/social-hooks.json` だけを commit・push する。要約を通知 | 有効。**無人で最後まで動いた実績は、まだない**(11/09 の定時の実行は、スプレッドシートの読み込みで止まった。11/07・11/10 は手で動かした)。11/16 に、承認なしで通るかを確かめる |
| kagura-meguri-daily-note | 2日に1回 18:00 | note 記事を書き、神楽めぐり(urlname: kagurameguri)で公開。分析の focus.json(題材・検索の需要・記事の反応)と、振り返りの focus の地方を題材選びに使う。記事の反応を `analytics/note-stats.json` に、投稿・時刻の判明・データの食い違いを NOTE-LOG.md に記録。12/03 から、記事は決まった型(リード→目次→見出し→基本情報とリンクカード→おわりに→出典)で書き、`node scripts/note-body.mjs check` で形を点検し(2026-12-12 から、タイトルも NOTE-LOG の直近3本と比べ、同じ書き出しは直す。神楽名・地名を先に、数・意外な事実・うれしい条件のどれかを入れる)、同じスクリプトの `html` で貼り付け用の HTML を作る(utm も自動で付く) | 有効。10/21 のあとは 11/08 の1本だけ(PC やアプリが閉じている・note のログインが切れていると動かない) |
| kagurameguri-monthly-analytics | 毎月2日 10:00 | 中長期の分析。`node scripts/analytics-history.mjs trends` の推移と、plan.json・pipeline.json・state.json・振り返りの history から、先月までの数か月(最終目標までの道のり、営業の流れ、集客、検索語・ページの伸び縮み、効いた施策・効かなかった施策、季節)を `analytics/monthly-<先月>.md` に。来月の方針(力を入れること・前もって用意すること・やめること・学び)を `analytics/longterm.json` に書き、3日に1回の分析が改善案の優先順位に使う。季節の動きは `analytics/seasonality.json` に年つきで残す。1・4・7・10月の回は四半期の見直し(目標の見直し案。決めるのは運営者)。commit はしない。要約を通知 | **停止(2026-11-13)**。上の分析タスクの「月次の方針」の回に統合した。設定フォルダは残してある |
| kagurameguri-monthly-research-2 | 毎月1日 9:00 | 振り返りの focus の地方を優先して掲載候補を調べ、提案する(読むだけ)。自動収集に回せる「収集元の候補」も挙げる | 有効(2026-11-07 登録。初回は 12/1)。番号なしの kagurameguri-monthly-research は、登録前の古い設定フォルダ |
| kagurameguri-measure-check(毎朝の取得の点検。MEAS-20261214-1) | 毎日 9:10 ごろ | Google Drive のコネクタで「14_計測実行」を読み、`node scripts/admin/measure-check.mjs` で、今日の全体の行(ID が日付だけ)が 9:00 を過ぎても無い・success でないかを確かめる。抜け・失敗なら通知し、`analytics/measure-check.json` に書く(管理者用ページの「計測」がその日のうちに「停止」になる)。commit・送信はしない。指示文の例は [docs/analytics-quality.md](docs/analytics-quality.md) の MEAS-20261214-1 | **運営者が登録する**(2026-12-19 に仕組みを用意。Apps Script 側の当日点検 `checkKaguraAnalyticsRunToday` も、貼り替えとトリガーの作成が要る) |
| kagurameguri-kagura-drafts(神楽の解説・開催の説明の下書き) | 毎日 7:40 ごろ | `node scripts/admin/kagura-draft.mjs due` と `node scripts/admin/event-draft.mjs due` で、(A) 掲載した開催の神楽の種類のうち、解説(data/kagura-info.json)がまだないもの、(B) 掲載中の開催(申請・管理者用ページから載せたもの、週次の自動収集のもの)のうち、説明(開催ページの冒頭の概要)がないもの(1回に5件まで。作り直し → これからの開催の近い順 → 終わった開催の新しい順)、と、運営者が作り直しを頼んだものがあるかを見る。なければすぐ終わる。あれば公式の情報(主催・神社・保存会・自治体・文化遺産オンラインなど)を調べ、(A) はほかの種類と同じ形(ひとこと・〇〇とは・歴史・特徴・主な演目・観賞のコツ・出典)、(B) はほかの開催と同じ書き方の説明(料金・終了時刻・予約要否が未確認で、公式に書いてあればそれも)の下書きを `put` で `.admin/kagura-drafts.json`・`.admin/event-drafts.json`(git に入らない)に入れる。**公開はしない**(運営者が管理者用ページの「やること」で読んで「公開する」を押す)。commit・送信もしない | 有効(2026-11-18 登録。同じ日に (B) を足した) |

## 外部サービス

| サービス | やること |
|---|---|
| Buffer | post-social が予約した投稿を、時刻どおりに X へ出す。予約の確認・修正もここで |
| ChatGPT | 以前の X 投稿タスクと「統合運営」(スプレッドシートの分析・SNS記録・社内指示)。**Claude の仕組みに一本化したので止める**(運営者が ChatGPT 側で停止)。ChatGPT が書いていたシート(00〜10・15〜19)は、2026-11-07 に削除した(必要ならスプレッドシートの「変更履歴」から戻せる)。統合管理台帳に残るのは、Apps Script が書く 11(バリューコマース)・12〜14(GA4/GSC)だけ |
| Google Apps Script | GA4・Search Console の数字を毎朝、非公開スプレッドシートに保存。検索・アクセス分析の材料。これは止めない |

## きっかけがあると動くもの

| きっかけ | 名前 | やること |
|---|---|---|
| main へのプッシュ | build-and-deploy | サイトを公開し直す |
| サイトの公開が終わったとき | team-handoff-after-publish | 公開が失敗したときだけ、「【公開処理エラー】」の Issue を立てる(成功時の引継ぎ Issue は 2026-11-07 に廃止。開いていれば自動で閉じる) |
| プルリクエスト | PR checks / Source validation | テスト・ビルド、情報源リストの検査 |

## やめたもの(2026-11-07)

| 名前 | 理由・戻し方 |
|---|---|
| post-x(X API への直接投稿) | Buffer 経由(post-social)に置き換え |
| 公開成功の引継ぎ Issue(【集客引継ぎ・公開処理成功】) | ChatGPT への受け渡し用で、閉じられずにたまっていたため |
| valuecommerce-private-sheets-sync / valuecommerce-readonly-check | 手動専用で使っていなかったため。スクリプトは残してあり、使うときは git の履歴からワークフローを戻す |

## 失敗したとき

ほとんどの仕組みは、失敗すると GitHub に Issue を立てます(メールでも届きます)。Issue に書かれたログのリンクから原因を確かめてください。

| Issue の題 | 意味 |
|---|---|
| 週次の振り返り(日付) | 失敗ではなく、毎週の点検結果。「今週やること」を進める |
| 週次の振り返りが、失敗しました | 振り返りの作成に失敗。ログを確認 |
| 週次の自動収集: 確認が必要な項目があります | 保留の開催がある。管理ページで確認する(新しいものが立つと、古いものは閉じる) |
| SNSの予約投稿(Buffer)が失敗しました | Buffer への予約に失敗。キーの期限・Buffer の予約上限を確認(続けて失敗したら、同じ Issue に追記) |
| 【公開処理エラー】GitHub Actions #… | サイトの公開に失敗。ログを確認 |
| BufferのAPIキーを更新してください | キーの期限が14日以内。[SOCIAL.md](SOCIAL.md) の手順で更新 |

## 秘密情報(GitHub の Secrets)

値はリポジトリに書きません。GitHub → Settings → Secrets and variables → Actions で管理します。

| 名前 | 使う仕組み |
|---|---|
| `BUFFER_API_KEY` | post-social(期限 2027-11-07) |
| `MAIL_TO` ほか、メール送信用 | weekly-collect の通知 |
