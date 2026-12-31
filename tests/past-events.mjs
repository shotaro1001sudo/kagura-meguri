// 終わった開催・開催予定のない種類と県のページを、検索に残すかどうか(scripts/lib/past-events.mjs と build.mjs)
// - 終わった開催: 説明があり、終わってから400日以内で、同じ催しの次の回がなければ検索に残す(サイトマップにも入れる)
// - 次の回があれば noindex にして、冒頭から次の回のページへ案内する。説明のない・古い開催も noindex
// - 開催予定が0件の種類・県のページ: 直近1年の開催の記録と解説があれば検索に残し、「これまでの開催」と近くの開催予定を出す
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as cheerio from "cheerio";
import { JSDOM } from "jsdom";
import { editionName, editionKey, nextEdition, keepPastIndexed, recentPast, PAST_KEEP_DAYS } from "../scripts/lib/past-events.mjs";

const read = (p) => readFileSync(p, "utf8");

export async function pastEventsTests({ ok, section, build }) {
  section("終わった開催の決まり(past-events.mjs)");
  ok(editionName("第20回千代田まつり") === "千代田まつり" && editionName("第61回 大朝神楽競演大会") === "大朝神楽競演大会", "回の番号を外して、同じ催しにまとめる");
  ok(editionName("令和8年度 テスト神楽大会") === "テスト神楽大会" && editionName("2026 テスト神楽（大会）") === "テスト神楽(大会)", "年・年度と全角かっこをそろえる");
  const a = { id: "a", name: "第1回 テスト祭", prefecture: "岡山県", city: "岡山市", start: "2025-11-01T10:00", description: "説明" };
  const b = { ...a, id: "b", name: "第2回テスト祭", start: "2026-11-01T10:00" };
  const other = { ...a, id: "c", city: "倉敷市", start: "2026-11-02T10:00" };
  ok(editionKey(a) === editionKey(b) && editionKey(a) !== editionKey(other), "県・市区町村・回を除いた名前が同じなら、同じ催し");
  ok(editionKey({ ...a, series: "s1" }) === "series:s1", "series があれば、それで見分ける");
  ok(nextEdition(a, [a, b, other])?.id === "b" && nextEdition(b, [a, b, other]) === null, "次の回は、同じ催しの後の回");
  ok(keepPastIndexed(a, { today: "2026-10-09", next: null }) === true, "説明があり、次の回がなく、400日以内なら検索に残す");
  ok(keepPastIndexed(a, { today: "2026-10-09", next: b }) === false, "次の回があれば検索に載せない");
  ok(keepPastIndexed({ ...a, description: " " }, { today: "2026-10-09", next: null }) === false, "説明がなければ検索に載せない");
  ok(keepPastIndexed(a, { today: "2026-12-10", next: null }) === false && PAST_KEEP_DAYS === 400, "終わってから400日を過ぎたら検索に載せない");
  const isUp = (e) => e.start >= "2026-10-09";
  ok(recentPast([a, b, { ...a, id: "d", start: "2026-09-01T10:00" }, { ...a, id: "old", start: "2025-09-01T10:00" }], { today: "2026-10-09", isUpcoming: isUp }).map((e) => e.id).join() === "d,a", "これまでの開催は、直近1年の終わった開催(新しい順)");

  section("終わった開催のページ・開催予定のない種類と県のページ(検索に残すか・案内)");
  const dir = mkdtempSync(join(tmpdir(), "past-events-")), out = "dist-test-past-events";
  try {
    const base = { venue: "テスト会場", fee: "無料", url: "https://example.com/p", status: "published" };
    const evs = [
      { ...base, id: "pe-ended", name: "第5回 テスト庄内の祭り", kagura: "庄内神楽", prefecture: "大分県", city: "由布市", start: "2026-09-05T10:00", end: "2026-09-05T15:00", description: "終わった開催のテスト。" },
      { ...base, id: "pe-y1", name: "第1回 テスト年次神楽まつり", kagura: "備中神楽", prefecture: "岡山県", city: "岡山市", start: "2025-11-01T10:00", end: "2025-11-01T15:00", description: "去年の回。" },
      { ...base, id: "pe-y2", name: "第2回 テスト年次神楽まつり", kagura: "備中神楽", prefecture: "岡山県", city: "岡山市", start: "2026-11-01T10:00", end: "2026-11-01T15:00", description: "今年の回。" },
      { ...base, id: "pe-thin", name: "テスト説明なし神楽", prefecture: "鳥取県", city: "鳥取市", start: "2026-09-20T10:00", end: "2026-09-20T12:00" },
      { ...base, id: "pe-ancient", name: "テスト古い神楽", kagura: "テスト古神楽", prefecture: "沖縄県", city: "那覇市", start: "2025-07-01T10:00", end: "2025-07-01T12:00", description: "古い開催。" },
      { ...base, id: "pe-hiro-ended", name: "テスト広島の終了公演", prefecture: "広島県", city: "広島市", start: "2026-09-10T10:00", end: "2026-09-10T12:00", description: "終了した公演。" },
      { ...base, id: "pe-hiro-upcoming", name: "テスト広島の別公演", prefecture: "広島県", city: "広島市", start: "2026-11-22T10:00", end: "2026-11-22T12:00", description: "開催予定。" },
      // 開催予定のない種類のページ(庄内神楽・大分県)の「近くで観られる神楽」に出る、同じ地方の開催予定
      { ...base, id: "pe-near", name: "テスト近くの夜神楽", kagura: "高千穂神楽", prefecture: "宮崎県", city: "高千穂町", start: "2026-11-20T19:00", end: "2026-11-21T09:00", description: "近くの開催。" },
    ];
    const evFile = join(dir, "events.json");
    writeFileSync(evFile, JSON.stringify(evs));
    const r = build(evFile, out);
    ok(r.status === 0, "ビルドが通る", (r.stderr ?? "").slice(0, 300));
    if (r.status) return;
    const page = (p) => cheerio.load(read(join(out, p)));
    const robots = (p) => page(p)('meta[name="robots"]').attr("content") ?? "";
    const locs = [...read(join(out, "sitemap.xml")).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodeURIComponent(m[1]));
    const inSm = (p) => locs.some((u) => u.endsWith(p));

    const ended = page("events/pe-ended.html");
    ok(/^index,follow/.test(robots("events/pe-ended.html")) && inSm("/events/pe-ended.html"), "説明があり次の回のない終わった開催は、検索に残し、サイトマップに入れる");
    ok(/に開かれ、終了しました。$/.test(ended(".d-top .ended-note strong").first().text()) && ended(".ended-note p").eq(1).text() === "下記の日時や料金などは、そのときの情報です。" && ended(".ended-note").text().includes("ほかの開催は、"), "冒頭で、開かれた日と終了を一文で知らせ、当時の情報だと段落を分けて書き、ほかの開催へ案内する");
    ok(ended(".ended-next").length === 0 && !ended(".ended-note").text().includes("次の回"), "次の回がまだ載っていないときは、次の回のことを書かない(載るかどうか分からないため)");
    ok(ended(".ended-note a[href='/kagura/%E5%BA%84%E5%86%85%E7%A5%9E%E6%A5%BD.html']").length === 1 && ended(".ended-note a[href='/pref/%E5%A4%A7%E5%88%86%E7%9C%8C.html']").length === 1, "同じ種類・同じ県の日程へ案内する");
    ok(ended('meta[name="description"]').attr("content").includes("で開催された") && !ended('meta[name="description"]').attr("content").includes("で開催される"), "説明文は過去形");
    ok(ended(".tocal").length === 0 && ended(".d-side").length === 0, "終わった開催には、カレンダー登録・宿の列を出さない");

    ok(ended('[data-goatcounter-click="ended-pref"]').length === 0, "県内の掲載予定がなければ、新しい日程を約束しない");
    const pastHiro = page("events/pe-hiro-ended.html");
    ok(pastHiro('.ended-note a.btn[data-goatcounter-click="ended-pref"][href="/pref/%E5%BA%83%E5%B3%B6%E7%9C%8C.html"]').length === 1, "次回が未掲載で県内の予定があれば、終了告知の直下から県の日程へ案内する");

    const y1 = page("events/pe-y1.html");
    ok(robots("events/pe-y1.html") === "noindex,follow" && !inSm("/events/pe-y1.html"), "次の回がある終わった開催は、検索に載せない");
    ok(y1(".ended-note a.btn[href='/events/pe-y2.html']").length === 1 && y1(".ended-note").text().includes("2026年11月1日"), "次の回のページへ、日付とボタンで案内する");
    ok(/^index,follow/.test(robots("events/pe-y2.html")) && inSm("/events/pe-y2.html"), "次の回(開催前)は検索に載る");
    ok(page("events/pe-y2.html")(".ended-note").length === 0, "開催前のページには終了の案内を出さない");

    ok(robots("events/pe-thin.html") === "noindex,follow" && !inSm("/events/pe-thin.html"), "説明のない終わった開催は、検索に載せない");
    ok(robots("events/pe-ancient.html") === "noindex,follow" && !inSm("/events/pe-ancient.html"), "終わってから400日を過ぎた開催は、検索に載せない");

    const k = page("kagura/庄内神楽.html");
    ok(/^index,follow/.test(robots("kagura/庄内神楽.html")) && inSm("/kagura/庄内神楽.html"), "開催予定のない種類のページも、これまでの開催と解説があれば検索に残す");
    ok(k("#k-past").length === 1 && k(".past-list a[href='/events/pe-ended.html']").length === 1 && k(".ended-note").text().includes("現在の開催予定はありません") && !k(".ended-note").text().includes("確かめ次第") && !k('meta[name="description"]').attr("content").includes("確かめ次第"), "これまでの開催を出し、次の日程を載せるとは約束しない(載るかどうか分からないため)");
    ok(k("#k-schedule[open] #k-past").length === 1, "これまでの開催は、開いた「開催予定」の欄の中に入れる");
    // 2026-11-18 運営者の依頼「近くで観られる神楽、これまでの開催もカード形式に」: 開催予定と同じカード(見出しは欄の見出し h3 の下の h4)
    ok(k(".near-list .card:not(.past) h4 a[href='/events/pe-near.html']").length === 1 && k(".near-list .card .tag").text() === "高千穂神楽" && k(".near-list .event-facts").text().includes("料金"), "近くで観られる神楽は、開催予定と同じカード(種類の札・会場・料金)");
    const kPast = k(".past-list .card.past");
    ok(kPast.length === 1 && kPast.find("h4 a[href='/events/pe-ended.html']").length === 1 && kPast.find(".past-note").text() === "2026年の開催(終了)" && kPast.find(".event-facts").text().includes("テスト会場") && !kPast.find(".event-facts").text().includes("料金") && kPast.find(".tag").length === 0, "これまでの開催もカード(年と終了を書き添え、会場だけ。種類のページでは種類の札を出さない)", kPast.text().slice(0, 120));
    ok(k("#k-schedule .monthlist").length === 0, "種類のページの開催予定の欄に、日付と名前だけの行の一覧は残さない");
    ok(k(".hero p").text().trim() === "開催予定はありません", "見出しの下の件数の文は変えない");
    ok(robots("kagura/テスト古神楽.html") === "noindex,follow" && !inSm("/kagura/テスト古神楽.html"), "解説も直近の記録もない種類のページは、検索に載せない");

    ok(/^index,follow/.test(robots("pref/大分県.html")) && inSm("/pref/大分県.html") && page("pref/大分県.html")("#pref-past").length === 1, "開催予定のない県のページも、直近の記録と解説があれば検索に残す");
    ok(robots("pref/鳥取県.html") === "noindex,follow" && !inSm("/pref/鳥取県.html"), "解説も説明つきの記録もない県のページは、検索に載せない");
    ok(robots("pref/沖縄県.html") === "noindex,follow" && !inSm("/pref/沖縄県.html"), "直近1年の記録がない県のページは、検索に載せない");
    const ok2 = page("pref/岡山県.html");
    ok(ok2(".ended-note").length === 0 && ok2("#pref-past").length === 0, "開催予定のある県のページには、開催予定なしの案内を出さない");
    ok(ok2("details.past-more a[href='/events/pe-y1.html']").length === 1 && !ok2("details.past-more").attr("open"), "開催予定のある県のページでも、これまでの開催はたたんで載せる(終了ページへのリンクが切れない)");
    ok(ok2("details.past-more .past-list .card.past h3 a[href='/events/pe-y1.html']").length === 1 && ok2("details.past-more .past-note").text() === "2025年の開催(終了)" && ok2("details.past-more .card.past .tag").text() === "備中神楽", "たたんだ「これまでの開催」もカード(県のページでは種類の札を出す)");
    const oita = page("pref/大分県.html");
    ok(oita(".past-list .card.past h3 a[href='/events/pe-ended.html']").length === 1 && oita(".near-list .card h3 a[href='/events/pe-near.html']").length === 1, "開催予定のない県のページも、近くの開催・これまでの開催をカードで出す(見出し h2 の下の h3)");

    // 日付・地域で探す: 終わった開催だけの県(大分県・鳥取県・沖縄県)は、「終了した開催も含める」のときだけ選べる
    // (2026-11-18 運営者の指摘「終了した開催にチェックしても、長崎県が出てこない」)
    {
      const evJson = read(join(out, "events.json"));
      const open = (url) => new JSDOM(read(join(out, "calendar.html")), { runScripts: "dangerously", url, beforeParse(w) { w.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(evJson)) }); } });
      const cd = open("https://kagurameguri.jp/calendar.html");
      await new Promise((r) => setTimeout(r, 30));
      const C = cd.window.document, pf = C.getElementById("pref"), rg = C.getElementById("region"), box = C.getElementById("past");
      const opt = (sel, v) => [...sel.options].find((o) => o.value === v);
      const usable = (sel, v) => !!opt(sel, v) && !opt(sel, v).hidden && !opt(sel, v).disabled;
      const titles = () => [...C.querySelectorAll("#results li.card h3 a")].map((a) => a.getAttribute("href"));
      ok(opt(pf, "大分県")?.dataset.past === "1" && !usable(pf, "大分県") && usable(pf, "岡山県") && usable(pf, "宮崎県") && !opt(pf, "岡山県").dataset.past, "終わった開催だけの県は、初めは選べない(開催予定のある県は、これまでどおり選べる)");
      box.checked = true; box.dispatchEvent(new cd.window.Event("change"));
      ok(usable(pf, "大分県") && usable(pf, "鳥取県"), "「終了した開催も含める」にすると、終わった開催だけの県も選べる");
      pf.value = "大分県"; pf.dispatchEvent(new cd.window.Event("change"));
      ok(titles().join() === "/events/pe-ended.html" && rg.value === opt(pf, "大分県").dataset.r && /pref=%E5%A4%A7%E5%88%86%E7%9C%8C/.test(cd.window.location.search), "選んだ県の終わった開催が出る(地方もその県の地方になる)", titles().join());
      box.checked = false; box.dispatchEvent(new cd.window.Event("change"));
      ok(pf.value === "" && !usable(pf, "大分県") && !/pref=/.test(cd.window.location.search), "チェックを外すと、終わった開催だけの県の選択は外れる");
      cd.window.close();
      const rd = open("https://kagurameguri.jp/calendar.html?pref=" + encodeURIComponent("大分県") + "&past=1");
      await new Promise((r) => setTimeout(r, 30));
      ok(rd.window.document.getElementById("pref").value === "大分県" && [...rd.window.document.querySelectorAll("#results li.card h3 a")].length === 1, "共有・戻る: URL の pref と past=1 から、終わった開催だけの県の検索を戻す");
      rd.window.close();
      const nd = open("https://kagurameguri.jp/calendar.html?pref=" + encodeURIComponent("大分県"));
      await new Promise((r) => setTimeout(r, 30));
      ok(nd.window.document.getElementById("pref").value === "", "past=1 のない URL では、終わった開催だけの県は選ばない");
      nd.window.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }

  section("年末年始: 終わった開催とトップから、お正月の神楽のページへ");
  const dir2 = mkdtempSync(join(tmpdir(), "past-ny-")), out2 = "dist-test-past-ny";
  try {
    const base = { venue: "テスト会場", fee: "無料", url: "https://example.com/p", status: "published", description: "テスト。" };
    const evs = [
      { ...base, id: "ny-ended", name: "テスト12月の神楽", kagura: "備中神楽", prefecture: "岡山県", city: "岡山市", start: "2026-12-12T10:00", end: "2026-12-12T15:00" },
      { ...base, id: "ny-new", name: "テスト元旦の神楽", kagura: "石見神楽", prefecture: "島根県", city: "浜田市", start: "2027-01-01T10:00", end: "2027-01-01T12:00" },
    ];
    const evFile = join(dir2, "events.json");
    writeFileSync(evFile, JSON.stringify(evs));
    for (const [now, on] of [["2026-12-21T08:00", true], ["2026-12-10T08:00", false]]) {
      const r = build(evFile, out2, { BUILD_NOW: now });
      ok(r.status === 0, `ビルドが通る(${now})`, (r.stderr ?? "").slice(0, 300));
      if (r.status) continue;
      const ended = cheerio.load(read(join(out2, "events/ny-ended.html"))), home = cheerio.load(read(join(out2, "index.html")));
      const btn = ended('.ended-note a.btn[href="/shogatsu.html"][data-goatcounter-click="ended-shogatsu"]');
      ok(on ? btn.length === 1 && btn.text().includes("1件") && home('.home-links a[href="/shogatsu.html"]').length === 1 : btn.length === 0 && home('.home-links a[href="/shogatsu.html"]').length === 0,
        on ? "12/15〜1/3 は、終わった開催の終了告知とトップの「ほかの探し方」から、お正月の神楽へ案内する" : "12/15 より前は、お正月の神楽への入口を出さない");
    }
    // 正月特集の日付ジャンプ: 実在する開始日だけ、県別リンクの前に置き、リンク先の錨が1つずつある
    {
      const evs2 = [...evs, { ...base, id: "ny-new2", name: "テスト元旦の神楽2", kagura: "石見神楽", prefecture: "島根県", city: "浜田市", start: "2027-01-01T18:00", end: "2027-01-01T20:00" },
        { ...base, id: "ny-jan3", name: "テスト3日の神楽", kagura: "石見神楽", prefecture: "島根県", city: "浜田市", start: "2027-01-03T10:00", end: "2027-01-03T12:00" }];
      writeFileSync(evFile, JSON.stringify(evs2));
      const r = build(evFile, out2, { BUILD_NOW: "2026-12-31T08:00" });
      ok(r.status === 0, "ビルドが通る(日付ジャンプ)", (r.stderr ?? "").slice(0, 300));
      if (!r.status) {
        const $ = cheerio.load(read(join(out2, "shogatsu.html")));
        const links = $('nav[aria-label="日付へ移動"] a.chip').map((_, a) => $(a).attr("href")).get();
        ok(links.join() === "#d-2027-01-01,#d-2027-01-03" && links.every((h) => $(`[id="${h.slice(1)}"]`).length === 1) && $('nav[aria-label="日付へ移動"]').nextAll('nav[aria-label="お正月に開催のある県"]').length === 1,
          "正月特集の日付チップは、実在する日だけで、錨が1つずつあり、県別リンクの前に並ぶ");
      }
    }
  } finally {
    rmSync(dir2, { recursive: true, force: true });
    rmSync(out2, { recursive: true, force: true });
  }
}
