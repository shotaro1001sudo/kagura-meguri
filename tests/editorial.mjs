// 編集・言葉づかいの決まりのテスト(編集者・UXライターの目線の点検で決めたこと)
//  - 言葉の統一: 主催者向けは「主催者の方へ」「掲載の依頼」、探し方は「〜で探す」、定期公演は「毎週・毎晩の定期公演」
//  - 開催ページ: 曜日つきの日時、所在地、1日複数回、同じ公演のほかの日程、あわせて観たい神楽(日付順・重複なし)
//  - 検索結果に出る文の文法、データの正確さ(季節だけの公演日)
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { renderedCheerio as cheerio } from "./rendered-vc.mjs";
import { regularOn } from "../scripts/lib/dates.mjs";
import { REGIONS } from "../scripts/lib/util.mjs";

const read = (p) => readFileSync(p, "utf8");

export function editorialTests({ ok, section, OUT, build }) {
  const page = (p, dir = OUT) => cheerio.load(read(join(dir, p)));
  const h2s = ($) => $("main h2:not(.sr)").map((_, h) => $(h).text().trim()).get();

  section("編集: 言葉の統一");
  const home = page("index.html");
  // 2026-12-20 運営者の依頼: 都道府県のリンクは、上の検索欄(地域)と重なるので、開閉式の枠をやめてページ下の「ほかの探し方」にまとめる
  ok(home(".browse-more summary").text().includes("定期公演") && !home(".browse-more summary").text().includes("都道府県") && home(".home-links .home-prefs a").length > 0 && home('.top a[href="/kagura/"]').length===1 && !home("main").text().includes("いつでも観られる"), "定期公演は開閉式、都道府県はページ下の「ほかの探し方」、種類はメニューに置く");
  ok(!/カレンダーで探せます/.test(home('meta[name="description"]').attr("content")) && /日付・会場・キーワードや地図で探せます/.test(home('meta[name="description"]').attr("content")), "トップの説明文に、なくなった「カレンダー」を書かない");
  ok(home(".copy .sub").length === 0 && home(".copy p").length === 0 && home(".copy h1").length === 1, "トップの絵の上の文字は、縦書きの見出しだけ(副題・説明の1行は外した)");
  const flinks = home("footer a").map((_, a) => home(a).attr("href")).get();
  ok(flinks.join() === "/about.html,/contact.html,/en/,/terms.html,/privacy.html,/disclaimer.html" && home("footer .fnav a").toArray().every((a) => home(a).children("svg.fi[aria-hidden=true]").length === 1 && home(a).children("span").text()) && home("footer .flinks").length === 0,
    "フッターは、サイトについての6つだけ(運営者情報・お問い合わせ・English・利用規約・プライバシーポリシー・免責事項。アイコン付き。2026-11-16 運営者の依頼)", flinks.join());
  const org = page("organizers.html"), sub = page("submit.html");
  ok(org("h1").text() === "主催者の方へ" && org('main a[href="/submit.html"].btn').first().text() === "掲載を依頼する(無料)" && sub("h1").text() === "掲載の依頼" && sub("legend").last().text() === "2. ご依頼者について", "主催者向けの言葉: 「主催者の方へ」「掲載を依頼する」「掲載の依頼」にそろえる");
  const allText = ["index.html", "organizers.html", "submit.html", "contact.html", "guide.html"].map((p) => page(p)("main").text() + page(p)("footer").text()).join("");
  ok(!/開催情報を送る|開催情報を投稿する|開催情報を掲載する\(無料\)|投稿フォーム|投稿された方/.test(allText), "古い言い方(開催情報を送る・投稿する・投稿フォームなど)が残っていない");
  ok(page("map.html")("h1").text() === "地図で探す" && page("kagura/index.html")("h1").text() === "神楽の種類" && page("kagura/石見神楽.html")(".crumbs li").eq(1).text() === "神楽の種類", "地図・種類のページの名前は、メニューと同じ「地図で探す」「神楽の種類」");
  ok(page("weekend.html")("main").text().includes("地図で探す") && !page("weekend.html")("main").text().includes("地図から探す"), "ほかの探し方も「地図で探す」");
  ok(/^開催予定 \d+件$/.test(page("month/2026-11.html")(".hero p").text()) && !page("month/2026-11.html")("main").text().includes("‹"), "月別: 件数は「開催予定 N件」の形。前後の月は「ほかの月」にまとめる", page("month/2026-11.html")(".hero p").text());
  const cardDate = home(".card .date").first().find("small").map((_, x) => home(x).text()).get();
  ok(cardDate.length === 2 && /^\d+月$/.test(cardDate[0]) && /^[日月火水木金土]曜$/.test(cardDate[1]), "一覧の日付: 「10月 / 18 / 日曜」(曜日を日付と紛れない形で)", cardDate.join("/"));

  const rg = page("calendar.html")("#range").text().replace(/\s+/g, "");
  ok(rg === "からまで" && page("calendar.html")("#range label").first().children().first().is("input#from"), "日付の指定は「[日付] から [日付] まで」の並び", rg);

  section("編集: 開催ページ・定期公演ページ");
  const full = page("events/t-full.html");
  ok(full("table.info th").map((_, x) => full(x).text()).get().join() === "日時,会場,料金,予約要否", "開催ページの欄名は「日時・会場・料金・予約要否」(所在地は、会場の欄にまとめる)");
  { // 所在地と地図(旧「会場の場所」)は、会場の欄にまとめる。地図・経路は Google マップで見る
    const cell = full("table.info th").filter((_, x) => full(x).text() === "会場").next();
    ok(cell.find(".addr").text().startsWith(full(".hero a.tag[href^='/pref/']").text()) && cell.find("a.tomap[href^='https://www.google.com/maps/search/'][target='_blank']").length === 1 && full("#map,.routebtn").length === 0,
      "会場の欄に、所在地(都道府県から)と「地図・経路を見る」(Googleマップ)がある");
    ok(!full("main").text().includes("会場の場所") && full("h2.maph").length === 0, "「会場の場所」の見出しは出さない(会場の欄と重ねない)");
  }
  ok(full(".stay").length===0,"未設定では宿条件の案内も省略");
  ok(!full("main").text().includes("夜の公演です。"),"未設定の宿泊誘導文を省略");
  const src = full("main").text();
  ok(!src.includes("情報の出典:"), "出典の文を短くする(「出典: 〇〇(日付確認)」)");
  const reg = page("regular/r-weekly.html");
  ok(reg(".aff").length===0 && !/🏨|📚/.test(read(join(OUT,"regular/r-weekly.html"))),"未設定の定期公演宿枠を省略・絵文字なし");
  const pf = page("pref/広島県.html");
  ok(pf(".aff").length===0,"未設定の県別宿枠を省略");
  const rdesc = reg('meta[name="description"]').attr("content");
  ok(/の定期公演です。公演日時: /.test(rdesc) && !/上演に観られる|に観られる/.test(rdesc), "定期公演の説明文: 文として成り立つ形(「…の定期公演です。公演日時: …」)", rdesc);

  section("編集: 検索結果に出る文");
  const wdesc = page("weekend.html")('meta[name="description"]').attr("content");
  ok(/の開催情報を掲載しています。/.test(wdesc) && /日時・会場と公式情報を確認できます。/.test(wdesc), "今週末の説明文: 地名の羅列ではなく、掲載内容と確認できる情報を文で示す", wdesc);
  const tdesc = page("this-month.html")('meta[name="description"]').attr("content");
  ok(/を載せています。|開催情報がないときは/.test(tdesc) && !/公演日。/.test(tdesc), "今月の説明文: 「…の公演日を載せています。」", tdesc);
  ok(!page("pref/広島県.html")('meta[name="description"]').attr("content").includes("これからの開催"), "県の説明文に、古い言い方「これからの開催」を使わない");

  section("編集: 並び・一覧");
  const PREF_ORDER = REGIONS.flatMap(([, ps]) => ps);
  const homePrefs = home(".home-links .home-prefs a").map((_, a) => home(a).text()).get();
  ok(homePrefs.length > 1 && homePrefs.every((p, i) => i === 0 || PREF_ORDER.indexOf(homePrefs[i - 1]) < PREF_ORDER.indexOf(p)), "都道府県は北から南の順", homePrefs.join(","));
  const kq = page("kagura/index.html"), kTag = kq(".card .tagline").map((_, p) => kq(p).text()).get();
  ok(kTag.length > 0 && kTag.length === kq(".card").length && kTag.every((t) => /^[^・]+ ・ .+$/.test(t)) && !kq(".card p.meta").length, "種類の一覧: 地域と特徴を1行で(長い紹介文の切れ端は出さない)", kTag.join(" | "));
  const map = page("map.html");
  const venues = map(".venuelist > li > .vjump").map((_, b) => map(b).text()).get();
  ok(venues.length > 0 && new Set(venues).size === venues.length && map(".venuelist .vitems li").length >= venues.length, "地図の会場の一覧は、会場ごとにまとめる(同じ会場をくり返さない)", venues.join(","));
  const g = page("guide.html");
  ok(g(".gcard p").filter((_, p) => g(p).text().includes("ぶっ返り")).find("a[href^='#src']").length >= 1 || /ぶっ返り[^<]*<sup/.test(read(join(OUT, "guide.html"))), "ガイド: 「ぶっ返り」の一文にも出典を付ける");
  ok(['/calendar.html', '/map.html', '/kagura/'].every((h) => g(`main a.btn[href="${h}"]`).length === 1), "ガイドの最後の「神楽を探す」に、メニューと同じ探し方を並べる");
  const c = page("contact.html");
  ok(c(".prose > p").filter((_, p) => c(p).text().includes("お返事できない") && c(p).find('a[href="/submit.html"]').length).length === 0, "お問い合わせ: お返事の注意と、掲載の依頼の案内は、別の段落");
  ok(org("details.tech summary").text().includes("Web担当の方へ") && org("details.tech").text().includes("schema.org") && !org("main").clone().find("details").remove().end().text().includes("schema.org"), "主催者の方へ: 専門用語は「Web担当の方へ」にまとめる");

  section("編集: 1日2回・くり返しの公演・季節だけの公演日");
  const base = JSON.parse(read("tests/fixtures/events.test.json")).find((e) => e.id === "t-full");
  const mk = (id, start, extra = {}) => ({ ...base, id, start, end: undefined, lat: undefined, lng: undefined, ...extra });
  const evs = [
    mk("s-1", "2026-11-08T11:00", { name: "後楽園 定期公演", venue: "鶴鳴館", kagura: "備中神楽", prefecture: "岡山県", city: "岡山市北区", sessions: ["11:00〜12:00", "13:00〜14:00"] }),
    mk("s-2", "2026-12-13T11:00", { name: "後楽園 定期公演", venue: "鶴鳴館", kagura: "備中神楽", prefecture: "岡山県", city: "岡山市北区" }),
    mk("s-3", "2027-01-10T11:00", { name: "後楽園 定期公演", venue: "鶴鳴館", kagura: "備中神楽", prefecture: "岡山県", city: "岡山市北区" }),
    mk("o-1", "2026-12-20T19:00", { name: "高梁の神楽", venue: "紺屋川", kagura: "備中神楽", prefecture: "岡山県", city: "高梁市", end: "2026-12-21T08:00" }),
    mk("o-2", "2026-11-01T13:00", { name: "倉敷の神楽", venue: "公民館", kagura: "備中神楽", prefecture: "岡山県", city: "倉敷市" }),
  ];
  const F = "tests/.tmp-editorial.json", D = "dist-test-editorial";
  writeFileSync(F, JSON.stringify(evs));
  const r = build(F, D);
  ok(r.status === 0, "くり返しの公演を含むデータで、ビルドできる", r.stderr);
  if (r.status === 0) {
    const s1 = page("events/s-1.html", D), o1 = page("events/o-1.html", D), idx = page("index.html", D), o2 = page("events/o-2.html", D);
    ok(s1("table.info td .when").first().text() === "2026年11月8日(日) 11:00〜12:00、13:00〜14:00(1日2回)", "1日2回の公演は、2つの時間を書く", s1("table.info td .when").first().text());
    ok(idx(".card").filter((_, c) => idx(c).text().includes("後楽園")).first().find(".meta").text().includes("11:00〜・13:00〜"), "一覧でも、2つの開始時刻を出す");
    ok(o1("table.info td .when").first().text() === "2026年12月20日(日) 19:00〜12月21日(月) 8:00", "日をまたぐ公演は、終わりの日付も曜日つきで(同じ年なら年は省く)。時刻の先頭の0は付けない", o1("table.info td .when").first().text());
    ok(s1(".dates .chip").map((_, a) => s1(a).text()).get().join() === "12月13日(日),1月10日(日)", "くり返しの公演は、開催ページに、ほかの日程を丸いボタンで出す", s1(".dates").text());
    ok(s1(".d-top .dates").length === 1 && s1(".d-rest .dates").length === 0 && s1(".d-top .keyinfo").nextAll(".dates").length === 1, "ほかの日程は、要点のまとまり(要点の枠のあと)に出す。スマホで、宿や旅の案内の列より先に読める");
    const kr2 = idx(".card").filter((_, c) => idx(c).text().includes("後楽園"));
    ok(kr2.length >= 2 && kr2.find(".rep").length === kr2.length && idx(".card").filter((_, c) => idx(c).text().includes("倉敷")).find(".rep").length === 0, "くり返しの公演には「定例開催」の印。1回だけの開催には付けない");
    const rel = o2("h2").filter((_, h) => o2(h).text() === "あわせて観たい神楽").next("ol").find("li > span > a").map((_, a) => o2(a).text()).get();
    ok(rel.filter((t) => t === "後楽園 定期公演").length === 1 && rel.length === 2, "あわせて観たい神楽: 同じ公演は1件だけ", rel.join(","));
    const relDates = o2("h2").filter((_, h) => o2(h).text() === "あわせて観たい神楽").next("ol").find(".md").map((_, m) => o2(m).text()).get();
    ok(relDates[0]?.includes("11月8日") && relDates[1]?.includes("12月20日"), "あわせて観たい神楽: 日付順", relDates.join(" | "));
    ok(!s1("h2").filter((_, h) => s1(h).text() === "あわせて観たい神楽").next("ol").text().includes("後楽園 定期公演"), "あわせて観たい神楽に、この公演自身のくり返しは入れない(「ほかの日程」に出す)");
    ok(!page("events/o-2.html", D)(".stay").text().includes("夜の公演") , "昼の公演では、夜の一文を出さない");
  }
  rmSync(F, { force: true }); rmSync(D, { recursive: true, force: true });

  section("宿泊案内: 時間帯を推測せず検索条件を維持");
  const plain = (id, start, extra = {}) => mk(id, start, { name: "テスト神楽 奉納", ...extra }); // 夜神楽の名前を外し、時刻だけで推測しないことを確かめる
  const stayCases = [
    plain("stay-day", "2026-11-03T08:45", { end: "2026-11-03T17:00" }),
    plain("stay-before-five", "2026-11-03T10:00", { end: "2026-11-03T16:59" }),
    plain("stay-night", "2026-11-03T20:00", { end: "2026-11-03T21:00" }),
    plain("stay-unknown", "2026-11-03T00:00", { timeUnknown: true }),
    plain("stay-no-end", "2026-11-03T18:00"),
    plain("stay-overnight", "2026-11-03T19:00", { end: "2026-11-04T08:00" }),
    plain("stay-multiday", "2026-11-03T09:00", { end: "2026-11-05T16:00" }),
    JSON.parse(read("data/events.json")).find(e => e.id === "shonai-kagura-matsuri-2026"),
  ];
  writeFileSync(F, JSON.stringify(stayCases));
  const stayBuild = build(F, D, { TEST_AFF_TRAVEL: "1" });
  ok(stayBuild.status === 0, "宿泊広告有効で昼/夜/不明/日またぎ/実庄内をビルド", stayBuild.stderr);
  if (stayBuild.status === 0) for (const e of stayCases) {
    const $ = page(`events/${e.id}.html`, D), stay = $(".stay");
    ok(stay.length === 1 && stay.find("h3").text() === "会場周辺の宿" && !/夜の公演|夜の観覧後|終演後の帰り道/.test(stay.text() + $(".page-notes").text()), `${e.id}: 宿泊枠に時間帯の断定をしない`);
    ok(stay.find(".stay-cond").length === 0 && !/大人2名/.test(stay.text()) && !$(".page-notes").text().includes("泊・大人2名で検索します"), `${e.id}: 宿の枠は見出しと宿のボタンだけ(宿泊日・人数の検索条件は出さない。2026-10-30 運営者の判断)`);
    const rk = stay.find('a.stay-banner[data-banner-partner="rakuten"], .trip-option > a'), jl = stay.find('[data-vc-ad="stay"], [data-banner-partner="jalan"]');
    ok(rk.length === 1 && rk.attr("rel").includes("sponsored") && rk.attr("target") === "_blank" && jl.length === 1 && jl.find("a[rel~=sponsored]").length===1 && stay.find(".staylinks,.stay-btn").length === 0, `${e.id}: 宿の入口は各社1か所。広告リンクの属性を維持`);
    ok($(".stay-note").text().includes(`${e.city.replace(/^.*郡/, "")}周辺で`), `${e.id}: 注意書きに、宿を探す地域(会場の市町村)を書く`);
  }
  rmSync(F, { force: true }); rmSync(D, { recursive: true, force: true });

  section("宿泊案内: 公式の名称・説明が夜神楽・夜通しの公演だけ、泊まりの一文を出す (MON-6)");
  const nightCases = [
    [plain("yk-name", "2026-11-03T18:00", { name: "テスト地区の夜神楽" }), "夜神楽は"],
    [plain("yk-desc", "2026-11-03T11:00", { description: "夕方から翌朝にかけて夜通し舞います。" }), "この神楽は"],
    [plain("yk-flag", "2026-11-03T11:00", { overnightStay: true }), "この神楽は"],
    [plain("yk-off", "2026-11-03T18:00", { name: "テスト地区の夜神楽", overnightStay: false }), ""],
    [plain("yk-late-time", "2026-11-03T19:00", { end: "2026-11-04T08:00" }), ""],
  ];
  writeFileSync(F, JSON.stringify(nightCases.map(([e]) => e)));
  const H = "tests/.tmp-nearby-hotels.json", hotel = (no, extra = {}) => ({ no, name: `テスト旅館${no}`, url: `https://hb.afl.rakuten.co.jp/hgc/test/?pc=https%3A%2F%2Ftravel.rakuten.co.jp%2FHOTEL%2F${no}%2F`, image: `https://img.travel.rakuten.co.jp/image/tr/api/hs/test${no}.jpg`, minCharge: 8800, access: "会場から車で5分", review: 4.25, ...extra });
  const hotelsFor = (fetchedAt) => JSON.stringify({ fetchedAt, byEvent: { "yk-name": [hotel(1), hotel(2), hotel(3, { url: "https://travel.rakuten.co.jp/HOTEL/3/" }), hotel(4)], "yk-off": [hotel(5)], "yk-late-time": [hotel(6)] } });
  writeFileSync(H, hotelsFor("2026-10-08T03:00"));
  const nightBuild = build(F, D, { TEST_AFF_TRAVEL: "1", NEARBY_HOTELS_FILE: H });
  ok(nightBuild.status === 0, "夜神楽の宿泊案内をビルド", nightBuild.stderr);
  if (nightBuild.status === 0) {
    for (const [e, lead] of nightCases) {
      const $ = page(`events/${e.id}.html`, D), stay = $(".stay"), p = stay.find(".stay-lead");
      if (lead) ok(p.length === 1 && p.text().startsWith(lead) && p.text().includes("泊まる") && stay.find("h3").text() === "泊まりで観る・会場周辺の宿" && p.nextAll(".trip-option, .stay-banners").length > 0 && stay.find(".trip-option,.stay-banner").length === 2, `${e.id}: 泊まりが前提の一文を、宿の入口の上に出す`);
      else ok(p.length === 0 && stay.find("h3").text() === "会場周辺の宿" && stay.find(".hotel-card").length === 0, `${e.id}: 時刻だけ・明示の取り消しでは、一文も宿のカードも出さない`);
    }
    const $ = page("events/yk-name.html", D), cards = $(".stay .hotel-card"), html = read(join(D, "events/yk-name.html"));
    ok(cards.length === 3 && cards.toArray().every((a) => $(a).attr("href").startsWith("https://hb.afl.rakuten.co.jp/") && $(a).attr("rel").includes("sponsored") && $(a).attr("target") === "_blank" && $(a).attr("data-goatcounter-click") === "stay-hotel/yk-name"), "宿のカード: 楽天アフィリエイトのリンクだけ・最大3件・PR の属性", cards.length);
    ok(cards.first().find("img").attr("src").startsWith("https://img.travel.rakuten.co.jp/") && cards.first().text().includes("8,800円〜") && cards.first().text().includes("評価 4.3") && $(".stay .hotels").text().includes("10月8日時点") && $(".stay .hotels a[href='https://webservice.rakuten.co.jp/']").text() === "Supported by Rakuten Developers", "宿のカード: 写真・料金(取得日つき)・評価・クレジット");
    ok($(".stay .hotels").nextAll(".trip-option, .stay-banners").length > 0 && $(".stay .pr").length === 0 && $(".trip-pack > .pr.pr-foot").length === 1, "宿のカードは検索の上。PR 表示は「旅の準備」の枠の下に1つ");
    ok(/img-src[^;]*https:\/\/img\.travel\.rakuten\.co\.jp/.test(html) && !/img-src[^;]*img\.travel\.rakuten/.test(read(join(D, "events/yk-desc.html"))), "CSP: 宿の写真があるページだけ、楽天トラベルの画像を許可");
    ok(page("privacy.html", D)("main").text().includes("img.travel.rakuten.co.jp"), "プライバシーポリシー: 宿の写真の配信先を書く");
  }
  rmSync(D, { recursive: true, force: true });
  writeFileSync(H, hotelsFor("2026-10-01T03:00"));
  const staleBuild = build(F, D, { TEST_AFF_TRAVEL: "1", NEARBY_HOTELS_FILE: H });
  ok(staleBuild.status === 0 && page("events/yk-name.html", D)(".hotel-card").length === 0 && page("events/yk-name.html", D)(".stay-lead").length === 1, "宿のデータが4日以上前なら、カードを出さない(料金が古いため)", staleBuild.stderr);
  rmSync(D, { recursive: true, force: true });
  writeFileSync(H, hotelsFor("2026-10-08T03:00"));
  const offBuild = build(F, D, { NEARBY_HOTELS_FILE: H });
  ok(offBuild.status === 0 && page("events/yk-name.html", D)(".hotel-card").length === 0, "楽天アフィリエイトが無効なら、宿のカードを出さない", offBuild.stderr);
  rmSync(F, { force: true }); rmSync(H, { force: true }); rmSync(D, { recursive: true, force: true });

  const hamada ={ weekdays: [6], extra: [{ weekdays: [5], months: [9, 10, 11] }, { dates: ["05-03", "05-04", "05-05"] }], closedDates: ["10-30"] };
  ok(regularOn(hamada, "2026-10-16") && !regularOn(hamada, "2026-12-18") && regularOn(hamada, "2026-12-19") && regularOn(hamada, "2027-05-04") && !regularOn(hamada, "2026-10-30"), "季節だけの公演日(9〜11月の金曜・5月3〜5日)を数える。休演日は除く");
  const real = JSON.parse(read("data/regular.json")).find((x) => x.id === "hamada-yokagura-shusai");
  ok(real?.extra?.some((x) => x.weekdays?.includes(5) && x.months?.join() === "9,10,11"), "本番データ: 浜田の夜神楽は、9〜11月の金曜日も公演日に入る");
  const kr = JSON.parse(read("data/events.json")).filter((x) => /^korakuen-bicchu-/.test(x.id));
  ok(kr.length > 0 && kr.every((x) => x.sessions?.join() === "11:00〜12:00,13:00〜14:00"), "本番データ: 岡山後楽園は1日2回公演");
  ok(/石見神楽公式サイト/.test(JSON.parse(read("data/kagura-info.json"))["石見神楽"].source), "本番データ: 石見神楽の説明の出典は、石見神楽公式サイト");
}
