import { reservationLabel } from '../scripts/lib/reservation.mjs';
import { shortFee } from '../scripts/lib/fee-label.mjs';
// Revenue UX regression: keep editorial navigation helpful and sponsored links intact.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderedCheerio as cheerio } from "./rendered-vc.mjs";
import { runInNewContext } from "node:vm";
import { STAY_BANNERS } from "../scripts/lib/stay-banners.mjs";

const read = (p) => readFileSync(p, "utf8");

export function monetizationUxTests({ ok, section, OUT, build }) {
  section("収益化UX: スマホトップ・広島県の月別導線");
  const home = cheerio.load(read(join(OUT, "index.html")));
  const css = read("scripts/style.css");
  ok(home(".home-find").length === 0 &&
    home(".home-search-link").length === 0 && home(".discovery-prefs").length === 0,
    "検索入口の重複(「日付・場所で詳しく探す」・上部の都道府県リンク)を置かない");
  ok(home(".home-hero").next().is(".cover-search") && home(".cover-search #home-pref").length === 1, "日付と地域の入口は画像の下の一つのフォームにする");
  ok(home(".periods a[href='/weekend.html']").length === 1 && home(".periods a[href='/this-month.html']").length === 1 && !home(".quick").length, "定期公演を含む週末・今月のリンクを残す");
  ok(home(".home-hero .copy h1").text().includes("神話を受け継ぐ") &&
    home(".hero-art img").attr("src") === "/hero-pc.webp" &&
    home(".hero-art source").attr("srcset") === "/hero-sp.webp",
    "元の縦書き見出しとPC・スマホの絵をそのまま残す");
  ok(css.includes("main .home-hero{--hh:calc((100vw - 32px)*1.25 + 76px);--lift:calc(var(--hh)*.14);min-height:calc(var(--hh) - var(--lift))}") &&
    css.includes("html:not([lang=en]) .hero-art{top:calc(var(--lift)*-1);bottom:auto;height:var(--hh)}"),
    "スマホの絵は元の大きさのまま、高さの14%ぶん上へずらし、枠を同じだけ低くする(2026-11-16 運営者の依頼「人が上に来るように」)");
  ok(!css.includes(".home-find{") &&
    !css.includes("main .home-hero{min-height:clamp(") &&
    !css.includes(".pref-month-nav") && !css.includes(".viewing-preparation") &&
    !css.includes(".home-search-link") && !css.includes(".discovery-prefs"),
    "置かなくなった入口(.home-find・.home-search-link・.discovery-prefs・広島県の「開催月から探す」「観覧前に確認」)の CSS を残さない");

  const h = cheerio.load(read(join(OUT, "pref/広島県.html")));
  ok(h("title").text().startsWith("広島県の神楽スケジュール") &&
    h("h1").text().trim() === "広島県の神楽" &&
    (h('meta[name="description"]').attr("content") || "").includes("公式情報をご確認ください"),
    "広島のスケジュールを示すmetadataと既存H1・公式情報への案内");
  { // 2026-11-15 運営者の依頼: 県のページの冒頭の説明は、その県の代表的な神楽と特徴の概要(3行程度。調べた参考つき)。data/pref-leads.json
    const leads = JSON.parse(read("data/pref-leads.json"));
    const badData = Object.entries(leads).filter(([, l]) => !(typeof l.text === "string" && (l.text.match(/。/g) || []).length >= 2 && (l.text.match(/。/g) || []).length <= 4 && l.text.endsWith("。") && Array.isArray(l.refs) && l.refs.length >= 1 && l.refs.every((r) => r.name && /^https?:\/\//.test(r.url)))).map(([p]) => p);
    const pages = readdirSync(join(OUT, "pref")).filter((f) => f.endsWith(".html")).map((f) => [f.replace(/\.html$/, ""), cheerio.load(read(join(OUT, "pref", f)))]);
    const badPage = pages.filter(([p, $$]) => leads[p] && !($$("main p.lead").length === 1 && $$("main p.lead").text() === leads[p].text && $$("main p.lead a").toArray().every((a) => /^\/kagura\//.test($$(a).attr("href"))) && leads[p].refs.every((r) => $$(`a[href="${r.url}"]`).length >= 1))).map(([p]) => p);
    ok(Object.keys(leads).length > 0 && badData.length === 0 && pages.some(([p]) => leads[p]) && badPage.length === 0, "県のページの冒頭は、その県の代表的な神楽と特徴の概要(2〜4文。参考の出典つき。神楽の種類の名前は種類のページへのリンク)", [...badData, ...badPage].join(" "));
  }
  const months = h(".pref-month");
  // 2026-11-15 運営者の依頼: 「開催月から探す」の目次は削除(月別の見出しのまとまりは残す)
  const ids = months.map((_, s) => h(s).find("h2").first().attr("id")).get();
  ok(h(".pref-month-nav").length === 0 && h("main").text().indexOf("開催月から探す") === -1 &&
    months.length > 0 && new Set(ids).size === ids.length && months.toArray().every((node) => h(node).find(".card").length > 0),
    "広島: 「開催月から探す」の目次は置かず、月別の見出しのまとまり(重複しない・空でない)は残す");
  ok(months.toArray().every((node) => {
    const section = h(node);
    const key = section.find("h2").attr("id").replace("hiroshima-", "");
    const reciprocal = section.find(`a[href='/month/${key}.html']`);
    return section.find("h2").text().endsWith("の開催予定") && reciprocal.length === 1 &&
      reciprocal.text() === section.find("h2").text().replace("の開催予定", "の全国日程を見る");
  }), "広島の各開催予定から同じ月の全国日程へ移動できる");
  const november = cheerio.load(read(join(OUT, "month/2026-11.html")));
  ok(november(`.month-regions a.chip[href='/pref/${encodeURIComponent("広島県")}.html']`).length === 1 &&
    h(".pref-month a[href='/month/2026-11.html']").length === 1,
    "2026年11月は月別ページと広島県ページを相互に案内する");
  ok(h(".pref-month h2").toArray().every((node) => h(node).text().includes("開催予定")) &&
    h(".pref-month h2").toArray().every((node) => !h(node).text().includes("終了")),
    "県ページの月別区分は終了済みを混ぜず、開催予定と明記する");
  ok(h(".pref-month .card").length > 0 &&
    h(".pref-month .card").length === h(".pref-month .card a").closest(".card").length,
    "公演カードへのリンクと月別一覧を保持する");
  ok(h(".pref-month .event-facts").length === h(".pref-month .card").length &&
    h(".event-facts").toArray().every((node) => {
      const rows = h(node).children("div").map((_, row) => h(row).text()).get();
      return rows.length >= 1 && rows.length <= 3 && rows[0].startsWith("会場:") && rows.every((r) => /^(会場|料金|予約要否):/.test(r)) &&
        !rows.join("").includes("要確認") && !/出典|確認日|取得日/.test(rows.join(""));
    }), "一覧カードは会場を必ず出し、料金・予約要否は分かっているときだけ出す(出典・確認日は開催ページで)");
  ok(h(".event-facts a").toArray().every((node) =>
    /^https?:\/\//.test(h(node).attr("href")) && h(node).attr("rel").includes("noopener")),
    "出典には安全な外部リンクを使用する");
  ok(css.includes(".event-facts a{position:relative;z-index:1}"),
    "出典リンクがカード全体の詳細リンクに遮られない");
  ok(h("#hiroshima-stay .aff").length === 0,
    "広告設定がない場合は宿探しの枠を表示しない");

  const other = cheerio.load(read(join(OUT, "pref/宮崎県.html")));
  ok(other(".pref-month-nav,.pref-month").length === 0 && other(".event-facts").length === other(".card").length &&
    other("h2").filter((_, n) => other(n).text() === "開催予定").length === 1,
    "広島以外も同じ公演比較情報を表示し、独自の月別目次は追加しない");
  ok(home(".event-facts").length === home(".card").length, "トップの開催・定期公演も会場・料金・予約を比較できる");
  for (const path of ['month/2026-11.html','weekend.html','this-month.html','kagura/石見神楽.html']) {
    const page = cheerio.load(read(join(OUT,path)));
    ok(page('.event-facts').length === page('.card').length, `${path}: 公演比較情報が各カードに1回表示される`);
  }

  section("観覧前に確認の案内は置かない");
  // 2026-11-15 運営者の依頼: 広島県の一覧の「観覧前に確認」も削除した
  ok(h(".viewing-preparation").length === 0 && other(".viewing-preparation").length === 0 && home(".viewing-preparation").length === 0 && h("main").text().indexOf("観覧前に確認") === -1,
    "県の一覧(広島を含む)とトップに、観覧前に確認の案内を置かない");
  // 公演のページには、観覧前に確認・ガイドへの案内を置かない(2026-10-30 運営者の判断。広島県の一覧の案内は残す)
  const mapped = cheerio.load(read(join(OUT, "events/t-timeunknown.html")));
  ok(mapped(".viewing-preparation").length === 0 && mapped("a[href='#venue-access'],#venue-access").length === 0 &&
    mapped(".keyinfo a.tomap[href*='google.com/maps']").length === 1,
    "広島の公演詳細では、地図・経路は要点の会場の欄から(観覧前に確認は置かない)");
  ok(mapped("main a[href^='/guide.html']").length === 0,
    "広島の公演詳細に、ガイドへの案内を置かない");
  const noMap = cheerio.load(read(join(OUT, "events/t-minimal.html")));
  ok(noMap(".viewing-preparation").length === 0 && noMap("a[href='#venue-access'],#venue-access,.keyinfo a.tomap").length === 0,
    "地図データがない公演には空の地図リンクを出さない");
  const outside = cheerio.load(read(join(OUT, "events/t-full.html")));
  ok(outside(".viewing-preparation,#venue-access").length === 0 &&
    outside("main a[href^='/guide.html']").length === 0,
    "広島以外の公演詳細も、ガイドへの案内を置かず、地図配置を維持する");

  // ビルドと同じ関数を単独で検証。公演データや外部サイトには書き込まない。
  const source = read("scripts/build.mjs");
  const declarations = ["HTTP_URL", "esc", "jpDate"].map((name) =>
    source.split("\n").find((line) => line.startsWith(`const ${name} =`))).join("\n");
  const factsCode = source.slice(source.indexOf("const cardFacts ="), source.indexOf('const card ='));
  const facts = (event) => runInNewContext(`${declarations}\n${factsCode}\ncardFacts(event)`, { event, reservationLabel, shortFee });
  // 一覧のカードの料金: 長いものだけを短くし、金額や言葉の途中では切らない。省いたら「ほか」を付ける
  ok(shortFee("大人1,000円(小学生以下無料)") === "大人1,000円(小学生以下無料)" && shortFee("") === "", "短い料金は、そのまま出す");
  const longFee = "全席指定 SS席5,500円・S席5,000円・A席4,000円・B席2,000円(当日は各500円増。3歳未満は膝の上で無料)";
  ok(shortFee(longFee) === "全席指定 SS席5,500円・S席5,000円・A席4,000円・B席2,000円 ほか", "長い料金は、かっこ書きを外して「ほか」を付ける", shortFee(longFee));
  const cutFee = shortFee("前売 高校生以上2,000円・小中学生1,000円/当日 高校生以上2,500円・小中学生1,300円(障がい者割引で各300円引き)");
  ok(cutFee.endsWith("円 ほか") && cutFee.length <= 48, "かっこを外しても長い料金は、金額の区切りで切る", cutFee);
  const missing = cheerio.load(facts({}));
  ok(missing(".event-facts").text() === "会場:未確認" && !/無料|不要|確認日/.test(missing(".event-facts").text()),
    "未登録を無料・予約不要・確認済みに置き換えず、分からない料金・予約は出さない");
  const automatic = cheerio.load(facts({ auto: true, lastSeen: "2026-10-19", source: "取得元", sourceUrl: "https://example.org/source", url: "https://example.org/event" }));
  ok(!/取得日|出典|未登録/.test(automatic(".event-facts").text()) && automatic("a").length === 0,
    "一覧カードには出典・取得日を出さない(開催ページの出典で見せる)");
  const known = cheerio.load(facts({ venue: "<会場>", fee: "無料（条件あり）", reservation: "事前予約制", checked: "2026-10-10", source: "観光情報誌", sourceUrl: "javascript:alert(1)", url: "https://example.org/event" }));
  ok(known(".event-facts").text().includes("会場:<会場>") && known("会場").length === 0 &&
    known(".event-facts").text().includes("料金:無料（条件あり）") &&
    known(".event-facts").text().includes("予約要否:事前予約制") &&
    known("a").length === 0 &&
    !known(".event-facts").text().includes("公式"),
    "登録値をエスケープし、分かっている会場・料金・予約要否を出す");

  const built = build("tests/fixtures/events.test.json", "dist-test-revenue-ux", {
    TEST_AFF_TRAVEL: "1", TEST_GA: "G-TEST123456", TEST_CB: "test-consent-id"
  });
  ok(built.status === 0, "実際のアフィリエイト設定を模したビルドが成功", built.stderr);
  if (built.status === 0) {
    const a = cheerio.load(read("dist-test-revenue-ux/pref/広島県.html"));
    const links = a("#hiroshima-stay .trip-option > [data-goatcounter-click]");
    ok(a(".pref-month-nav").length === 0 &&
       a("#hiroshima-stay").length === 1,
       "広告を設定すると宿探しの枠を出す(月の目次は 2026-11-15 に削除)");
    ok(links.length === 2 &&
       links.toArray().every((x) => { const link=a(x).is("a")?a(x):a(x).find("a"); return link.length===1 && link.attr("rel")?.includes("sponsored") && link.attr("rel")?.includes("noopener") && (!a(x).is("[data-vc-ad]") || link.attr("rel")?.includes("nofollow")); }),
       "じゃらん・楽天トラベルの広告リンクとPR属性を維持する");
    ok(links.map((_, x) => a(x).attr("data-goatcounter-click")).get().sort().join() ===
       "aff-jalan/t-timeunknown,aff-rakuten/r-weekly",
       "地域検索は対象公演ごとに計測");
    ok(a("#hiroshima-stay .pr").length === 1 &&
       a('script[data-require-statistics-consent]').length === 1,
       "広告のPR表記とGA4の同意制御を維持する");
  }

  section("宿の画像バナー(楽天トラベル・じゃらんnet)");
  const bn = STAY_BANNERS;
  if (built.status === 0) {
    const ev = cheerio.load(read("dist-test-revenue-ux/events/t-full.html"));
    const links = ev(".d-side .stay .trip-option > [data-goatcounter-click]");
    ok(links.length === 2 && ev(".d-side .stay h3").length === 1 && !ev(".d-side .stay-banners, .d-side .staylinks").length, "開催ページの宿の入口は各予約先1件");
    const rk = links.filter("a"), jl = links.filter("[data-vc-ad]").find("a");
    const issued = JSON.parse(read("data/rakuten-stay-issued.json"));
    ok(issued.some(x=>x.href===rk.attr("href")) && jl.attr("href")?.includes("//ck.jp.ap.valuecommerce.com/servlet/referral?"), "楽天は発行済みの検索URL、じゃらんはバリューコマース");
    ok([rk,jl].every(link=>/sponsored/.test(link.attr("rel")) && /noopener/.test(link.attr("rel")) && link.attr("target")==="_blank" && link.text().includes("高千穂町")), "両方ともリンク属性と開催地を明示");
    ok(links.map((_, x) => ev(x).attr("data-goatcounter-click")).get().join() === "stay-rakuten/t-full,stay-jalan/t-full", "検索リンクの計測は予約先と開催ID");
    const fallback = cheerio.load(read("dist-test-revenue-ux/events/t-timeunknown.html"));
    const banner = fallback(".stay a.stay-banner");
    ok(banner.length===1 && banner.attr("href")===bn.rakuten.url && banner.find("img").attr("alt")==="楽天トラベルの宿泊予約" && banner.attr("data-goatcounter-click")==="banner-rakuten/t-timeunknown" && fallback(".stay [data-vc-ad=stay]").length===1, "未発行の楽天だけ公式バナーで補う");
    const csp = cheerio.load(read("dist-test-revenue-ux/weekend.html"))('meta[http-equiv="Content-Security-Policy"]').attr("content");
    const imageSources=csp.split(";").find(d=>d.trim().startsWith("img-src ")).trim().split(/\s+/).slice(1);
    ok(imageSources.includes("https:") && /img-src[^;]*hbb.afl.rakuten.co.jp/.test(csp) && /img-src[^;]*ba.afl.rakuten.co.jp/.test(csp), "CSP: バナーのあるページだけ、画像の配信元(楽天の転送先を含む)を許可する");
    ok(ev("script[src*='valuecommerce']").length===0 && !ev("noscript").toArray().some(x=>/valuecommerce/.test(ev.html(x))) && ev(".trip-option [data-vc-ad] img[src*='gifbanner'][border='0']").length===1, "公式非JSタグ(バナーの画像)を保持し、外部JSタグは導入しない");
    const wk = cheerio.load(read("dist-test-revenue-ux/weekend.html")), tm = cheerio.load(read("dist-test-revenue-ux/this-month.html"));
    ok(wk(".d-side .trip-band .stay-banner").length === 2 && wk(".trip-band .pr").length >= 1 && wk(".d-top .card").length > 0 && wk(".d-side").prev().hasClass("d-top"), "今週末: 宿のバナー(PR表示つき)は右の列(スマホでは一覧の後)");
    ok(tm(".trip-band .stay-banner").map((_, x) => tm(x).attr("data-goatcounter-click")).get().join() === "banner-rakuten/this-month,banner-jalan/this-month", "今月: 宿のバナーのクリックは、ページ名で数える");
    const pf = cheerio.load(read("dist-test-revenue-ux/pref/広島県.html"));
    ok(pf("#hiroshima-stay .trip-option").length === 2 && !pf("#hiroshima-stay .stay-banner").length, "県の宿は掲載地の検索を優先する");
  }
  const off = cheerio.load(read(join(OUT, "events/t-full.html")));
  ok(off(".stay-banner").length === 0, "提携IDが未設定なら、バナーを出さない");
  ok(off(".d-side .side-box a.search-link").length===0 && off(".d-side .side-box").length===0,"未発行の本/返礼品は通常検索枠を省略");

  section("開催ページ: 見やすさ(開催までの日数・右の列の要点・共有の位置)");
  ok(/^開催まで あと\d+日$|^(本日|明日)開催$/.test(off(".hero .until").text()), "見出しの下に、開催までの日数を出す", off(".hero .until").text());
  // 2026-11-15 運営者の依頼: 右の列の、日時・会場と「公式情報を見る」の枠はやめた(公式情報のボタンは説明の下の1つだけ)
  ok(off(".side-summary,[data-official-side]").length === 0 && off("[data-official-link]").length === 1, "右の列に、日時・会場と公式情報のボタンの枠を置かない(公式情報のボタンは1つ)");
  // 2026-11-14 運営者の依頼: 共有のボタンは、公演内容(要点の枠)の下、周辺体験の上
  { const h = off("main").html(); ok(off(".d-top > .share").length === 1 && off(".d-rest .share").length === 0 && h.indexOf('class="share"') > h.indexOf('class="keyinfo"') && h.indexOf('class="share"') < h.indexOf("planning-links"), "共有のボタンは、公演内容の枠の下、周辺体験の上に置く"); }
  ok(off(".desc-lead").length === 1 && off(".d-lead .share").length === 0, "説明文のまとまりには、共有ボタンを置かない");
  const ended = cheerio.load(read(join(OUT, "events/t-past.html")));
  ok(ended(".until,.side-summary").length === 0, "終了した開催には、日数と右の列を出さない");
}
