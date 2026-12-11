// note の記事の下書き → 貼り付け用 HTML と、形の点検(scripts/note-body.mjs)のテスト。外部へは送らない
import { toNoteHtml, checkDraft, withUtm, parseDraft, dateFromPath, loggedTitles } from "../scripts/note-body.mjs";

const GOOD = `正月の花祭、豊根村の2晩を歩く

お正月の三が日、愛知県のいちばん奥の村で、夜通しの祭りが続きます。
この記事では書かない言い回しを避けつつ、2つの地区の日程と、温泉や道の駅をまとめました。

[目次]

## 花祭のはじまりの地
村の案内によると、花祭は下黒川で始まったとされています。
山伏が伝えた湯立ての祭りが、もとになりました。

## 1月2日 下黒川の花祭

**日時**
2027年1月2日(土)16:00〜3日(日)15:00

**会場**
ほのぼの会館(豊根村下黒川)

[カード] https://kagurameguri.jp/events/a.html

## 1月3日 上黒川の花祭
[画像] note-images/2026-12-03-kumagai.jpg | 雪の熊谷家住宅(写真: 撮影者、Wikimedia Commons、CC BY-SA 4.0)
### 熊野神社の境内で
大きな面の[榊鬼](https://kagurameguri.jp/kagura/b.html)が見どころです。

> 引用の一文

## 寒さにそなえて
- 厚手の上着
- 足元を温めるもの
1. 豊川IC
2. 国道151号

---

日時や会場、料金は変わることがあるので、お出かけ前に主催者の公式情報でご確認ください。

神楽めぐり編集部

## 出典
- [豊根村「祭」](https://www.vill.toyone.aichi.jp/)(確認日: 2026年12月3日)
- 写真: 「熊谷家住宅」撮影者、Wikimedia Commons、CC BY-SA 4.0

タグ: 神楽, 花祭, 豊根村
`;

export function noteBodyTests({ ok, section }) {
  section("note の記事: 下書き → 貼り付け用 HTML と形の点検");
  const date = "2026-12-03";
  ok(dateFromPath("drafts/note-2026-12-03-hanamatsuri.md") === date, "投稿日は、下書きのファイル名から取る");
  ok(withUtm("https://kagurameguri.jp/a.html", "note-20261203") === "https://kagurameguri.jp/a.html?utm_source=note&utm_medium=social&utm_campaign=note-20261203", "サイトへのリンクに utm を付ける");
  ok(withUtm("https://kagurameguri.jp/a.html?x=1#y", "c").endsWith("?x=1&utm_source=note&utm_medium=social&utm_campaign=c#y"), "すでに ? があれば & でつなぎ、# の前に入れる");
  ok(withUtm("https://example.jp/a", "c") === "https://example.jp/a", "ほかのサイトのリンクには付けない");
  ok(withUtm("https://kagurameguri.jp/a?utm_source=x", "c") === "https://kagurameguri.jp/a?utm_source=x", "utm がすでにあるリンクは、そのまま");

  const r = toNoteHtml(GOOD, { date });
  ok(r.title === "正月の花祭、豊根村の2晩を歩く" && r.tags.join() === "神楽,花祭,豊根村", "1行目はタイトル、最後の「タグ:」はハッシュタグ(本文に出さない)", JSON.stringify([r.title, r.tags]));
  ok(!r.html.includes("タグ:") && !r.html.includes("正月の花祭、豊根村の2晩を歩く"), "タイトルとタグの行は、本文の HTML に入れない");
  ok(r.toc && r.html.includes("<p>[目次]</p>"), "[目次] は目印の段落になる(貼ったあと、エディタで目次に置き換える)");
  ok(r.cards.length === 1 && r.cards[0].endsWith("utm_campaign=note-20261203") && r.html.includes(`<p>${r.cards[0].replace(/&/g, "&amp;")}</p>`), "[カード] は utm 付きの URL だけの段落になり、カードの一覧に入る", JSON.stringify(r.cards));
  ok(r.html.includes('<a href="https://kagurameguri.jp/kagura/b.html?utm_source=note&amp;utm_medium=social&amp;utm_campaign=note-20261203">榊鬼</a>'), "[文字](URL) はテキストリンクになり、サイトへのリンクには utm が付く");
  ok(r.html.includes("<h2>花祭のはじまりの地</h2>") && r.html.includes("<h3>熊野神社の境内で</h3>"), "## は大見出し、### は小見出し");
  ok(r.html.includes("<p><strong>日時</strong><br>2027年1月2日(土)16:00〜3日(日)15:00</p><p><strong>会場</strong><br>"), "ラベルの行は、すぐ下の説明と同じ段落に改行でつなぐ(ラベルが上)");
  ok(toNoteHtml("t\n**ラベルだけ**\n## 見出し", { date }).html.startsWith("<p><strong>ラベルだけ</strong></p><h2>"), "下に説明のないラベルは、そのまま1段落");
  ok(r.html.includes("<ul><li>厚手の上着</li><li>足元を温めるもの</li></ul><ol><li>豊川IC</li><li>国道151号</li></ol>"), "箇条書きと番号つきの箇条書き");
  ok(r.html.includes("<blockquote><p>引用の一文</p></blockquote>") && r.html.includes("<hr>"), "引用と区切り線");
  ok(!/<p><\/p>/.test(r.html), "空行は、空の段落にしない");
  ok(toNoteHtml("t\n\na < b & \"c\"", { date }).html === "<p>a &lt; b &amp; &quot;c&quot;</p>", "記号はエスケープする");

  const good = checkDraft(GOOD, { date });
  ok(good.errors.length === 0, "形の整った下書きは、直すところなし", good.errors.join(" / "));

  const errs = (md) => checkDraft(md, { date }).errors.join("\n");
  const without = (s) => GOOD.replace(s, "");
  ok(/\[目次\]/.test(errs(without("[目次]\n"))), "[目次] がないと、直すところになる");
  ok(/最初の ## 見出しより前/.test(errs(GOOD.replace("[目次]\n", "").replace("## 寒さにそなえて", "[目次]\n## 寒さにそなえて"))), "[目次] が見出しのあとにあると、直すところになる");
  ok(/リード/.test(errs(GOOD.replace(/お正月の三が日[^\n]*\n[^\n]*\n/, ""))), "最初の見出しの前にリードがないと、直すところになる");
  ok(/むき出し/.test(errs(GOOD.replace("[カード] https://kagurameguri.jp/events/a.html", "https://kagurameguri.jp/events/a.html"))), "本文にむき出しの URL があると、直すところになる(出典の URL はよい)");
  ok(/カード/.test(errs(without("[カード] https://kagurameguri.jp/events/a.html"))), "サイトのページのカードが1つもないと、直すところになる");
  ok(/ラベル/.test(errs(GOOD.replace("**日時**\n", "**日時**: "))), "「**日時**: …」を1行に書くと、直すところになる");
  ok(/出典/.test(errs(GOOD.replace("## 出典", "## 参考"))), "最後の見出しが「出典」でないと、直すところになる");
  ok(/署名/.test(errs(without("神楽めぐり編集部\n"))), "署名がないと、直すところになる");
  ok(/公式情報の確認/.test(errs(without("日時や会場、料金は変わることがあるので、お出かけ前に主催者の公式情報でご確認ください。\n"))), "変更のおそれの一文がないと、直すところになる");
  ok(/確認できませんでした/.test(errs(GOOD.replace("山伏が伝えた", "時刻は確認できませんでした。山伏が伝えた"))), "書かない言い回しがあると、直すところになる");
  ok(/煽り/.test(errs(GOOD.replace("正月の花祭、豊根村の2晩を歩く", "【完全ガイド】正月の花祭"))), "タイトルの【】や「完全」は、直すところになる");
  ok(/32字/.test(errs(GOOD.replace("正月の花祭、豊根村の2晩を歩く", "あ".repeat(33)))), "長すぎるタイトルは、直すところになる");
  // タイトルを過去の記事と比べる(2026-12-12 から)
  const past = ["石見神楽の面は和紙でできている", "12月の高千穂、集落の夜神楽を観に行く", "12月の由布院、駅から歩いて観る庄内神楽", "正月の花祭、豊根村の2晩を歩く"];
  const t = (title, p) => checkDraft(GOOD.replace("正月の花祭、豊根村の2晩を歩く", title), { date, pastTitles: p });
  ok(/過去と同じ/.test(t("正月の花祭、豊根村の2晩を歩く", past).errors.join()), "過去と同じタイトルは、直すところになる");
  ok(/書き出しが同じ/.test(t("12月の島根・美又温泉、大蛇の夜神楽", past).errors.join()) && !/書き出しが同じ/.test(t("石見神楽の大蛇、胴は竹と和紙の提灯", past).errors.join()), "直近3本と書き出し(4字)が同じタイトルは、直すところになる(4本より前は問わない)");
  ok(/季節や月から/.test(t("12月の島根、大蛇の夜神楽を美又温泉で", []).warnings.join()) && !/季節や月から/.test(t("美又温泉の夜神楽、12月の大蛇を観る", []).warnings.join()), "季節や月から始まるタイトルは、見直しの目安を出す");
  ok(loggedTitles("- 2026-12-09 / 9 / 由布院の庄内神楽 / https://x / 抽選 / c\n- 2026-11-08 / 投稿なし / x\n- 2026-12-11 / 1 / 美又の大蛇 / https://y / 抽選 / c", "2026-12-11").join() === "由布院の庄内神楽", "NOTE-LOG から、その日より前に投稿したタイトルだけを読む");
  ok(/4個以上/.test(errs(GOOD.replace("## 寒さにそなえて", "### 寒さにそなえて").replace("## 1月3日 上黒川の花祭", "### 1月3日 上黒川の花祭"))), "## 見出しが少ないと、直すところになる");
  ok(/タグ/.test(errs(without("タグ: 神楽, 花祭, 豊根村\n"))) && /「神楽」/.test(errs(GOOD.replace("タグ: 神楽, ", "タグ: "))) && /5個まで/.test(errs(GOOD.replace("豊根村\n", "豊根村, a, b, c\n"))), "ハッシュタグは「神楽」を含めて5個まで");
  ok(/メール/.test(errs(GOOD.replace("山伏が伝えた", "info@example.com 山伏が伝えた"))), "メールアドレスは書かない");
  ok(/utm_campaign/.test(errs(GOOD.replace("](https://kagurameguri.jp/kagura/b.html)", "](https://kagurameguri.jp/kagura/b.html?utm_source=note&utm_campaign=note-20991231)"))), "ほかの日の utm_campaign が付いたリンクは、直すところになる");
  const warns = checkDraft(GOOD.replace("山伏が伝えた湯立ての祭りが、もとになりました。", "一文目です。二文目です。三文目です。四文目です。五文目です。"), { date }).warnings.join("\n");
  ok(/段落が長め/.test(warns) && /文末/.test(warns), "長い段落や、同じ文末が3回続くのは、見直しの目安として出す", warns);
  ok(parseDraft("t\n- a\n\n- b").blocks.length === 1, "空行をはさんだ箇条書きは、1つのリストにまとめる");

  // 本文の写真: 目印の段落と、入れる写真の一覧
  ok(r.images.length === 1 && r.images[0].marker === "[画像1]" && r.images[0].path === "note-images/2026-12-03-kumagai.jpg" && r.images[0].caption.startsWith("雪の熊谷家住宅") && r.html.includes("<p>[画像1]</p>"), "[画像] は目印の段落になり、ファイルとキャプションの一覧に入る", JSON.stringify(r.images));
  ok(/キャプション/.test(errs(GOOD.replace(" | 雪の熊谷家住宅(写真: 撮影者、Wikimedia Commons、CC BY-SA 4.0)", ""))), "キャプションのない写真は、直すところになる");
  ok(/note-images/.test(errs(GOOD.replace("note-images/2026-12-03-kumagai.jpg", "C:/x.jpg"))), "写真は note-images/ のファイルだけ");
  ok(/写真がありません/.test(checkDraft(GOOD.replace(/\[画像\][^\n]*\n/, ""), { date }).warnings.join()), "本文に写真がないときは、見直しの目安を出す");
  ok(/リードの1文目/.test(checkDraft(GOOD.replace("お正月の三が日、", "あ".repeat(70)), { date }).warnings.join()), "リードの1文目が長いと、見直しの目安を出す(説明文で切れるため)");
  ok(/テキストリンク/.test(checkDraft(GOOD.replace("[豊根村「祭」](https://www.vill.toyone.aichi.jp/)", "豊根村「祭」 https://www.vill.toyone.aichi.jp/"), { date }).warnings.join()), "出典のむき出しの URL は、テキストリンクにするよう目安を出す");
  ok(/公式ページ1個/.test(checkDraft(GOOD.replace("[カード] https://kagurameguri.jp/events/a.html", "[カード] https://kagurameguri.jp/events/a.html\n[カード] https://a.example.jp/\n[カード] https://b.example.jp/"), { date }).warnings.join()), "ほかのサイトのカードは、1個までを目安に");
  ok(/3〜5個/.test(checkDraft(GOOD.replace("タグ: 神楽, 花祭, 豊根村", "タグ: 神楽"), { date }).warnings.join()), "ハッシュタグが2個以下なら、見直しの目安を出す");
}
