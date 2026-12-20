import { eventFeeSchema } from '../scripts/lib/event-fee-schema.mjs';
import { performerOf, regularEventsLd } from '../scripts/lib/event-ld.mjs';
import { titleYears } from '../scripts/lib/dates.mjs';
// SEOテスト: 検索エンジンが「読める・たどれる・理解できる」条件を、機械的に検査する
//  - インデックスの指示(index / noindex)とサイトマップの整合
//  - タイトル・説明文・canonical・OGP・構造化データ
//  - 内部リンクの到達性(トップから、全ページに、たどり着けるか)
//  - 見出しの階層・パンくず・本文量
//  - フィード(Atom)・カレンダー購読(ICS)・共有画像
import { readFileSync, existsSync, readdirSync, statSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { spawnSync } from "node:child_process";
import * as cheerio from "cheerio";
import vm from "node:vm";

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const read = (p) => readFileSync(p, "utf8");
const kaguraInfoKeys = new Set(Object.keys(JSON.parse(read("data/kagura-info.json").replace(/^﻿/, ""))));
// 申請から掲載した神楽など、紹介情報(kagura-info.json)がない神楽のページは、運営が個別に確認するので、文字数の基準を外す
const noInfoKagura = (p) => /^\/kagura\/./.test(p) && p !== "/kagura/index.html" && !kaguraInfoKeys.has(decodeURIComponent(p.slice("/kagura/".length, -".html".length)));

function checkSite({ ok, section, dir, label, base, strictText }) {
  section(`SEO: ${label}`);
  const htmls = walk(dir).filter((f) => f.endsWith(".html"));
  const rel = (f) => "/" + relative(dir, f).replace(/\\/g, "/");
  const toFile = (u) => { let p = decodeURIComponent(u.split("#")[0].split("?")[0]); if (p.endsWith("/")) p += "index.html"; return join(dir, p); };
  const pages = new Map(htmls.map((f) => [rel(f), cheerio.load(read(f))]));
  const isNoindex = ($) => /noindex/.test($('meta[name="robots"]').attr("content") ?? "");

  // --- サイトマップ ---
  const sm = cheerio.load(read(join(dir, "sitemap.xml")), { xmlMode: true });
  const entries = sm("url").map((_, e) => ({ loc: sm(e).find("loc").text(), lastmod: sm(e).find("lastmod").text() })).get();
  const smPaths = new Set();
  for (const { loc, lastmod } of entries) {
    const u = new URL(loc); smPaths.add(decodeURIComponent(u.pathname));
    ok(loc.startsWith(base), `サイトマップ: ${loc} が自サイトのURL`);
    ok(/^\d{4}-\d{2}-\d{2}$/.test(lastmod) && !Number.isNaN(Date.parse(lastmod)), `サイトマップ: ${u.pathname} の lastmod が日付`, lastmod);
    const f = toFile(u.pathname);
    ok(existsSync(f), `サイトマップ: ${u.pathname} に実体がある`);
    const $ = pages.get(rel(f.endsWith("index.html") ? f : f));
    if ($) {
      ok(!isNoindex($), `サイトマップ: ${u.pathname} は noindex ではない(載せるなら index)`);
      ok($('link[rel="canonical"]').attr("href") === loc && $('meta[property="og:url"]').attr("content") === loc, `${u.pathname}: canonical と og:url が、サイトマップのURLと一致`);
    }
  }
  ok(new Set(entries.map((e) => e.loc)).size === entries.length, "サイトマップ: URLが重複していない");
  for (const [p, $] of pages) if (!isNoindex($) && p !== "/404.html") ok(smPaths.has(p.endsWith("/index.html") ? p.slice(0, -"index.html".length) : p), `${p}: index されるページは、サイトマップに載っている`);

  // --- 各ページのメタ情報 ---
  const descs = new Map();
  for (const [p, $] of pages) {
    const idx = !isNoindex($);
    if (!idx) { ok(/noindex,follow/.test($('meta[name="robots"]').attr("content")), `${p}: noindex でもリンクはたどらせる(follow)`); continue; }
    ok(/index,follow/.test($('meta[name="robots"]').attr("content") ?? ""), `${p}: index,follow と明示`);
    const title = $("title").text(), desc = $('meta[name="description"]').attr("content") ?? "";
    // 英語のページは、1文字の幅が狭く、検索結果に出る長さが違う(説明はおよそ160字、題はおよそ60字まで)
    const en = p.startsWith("/en/");
    const key = p.startsWith("/events/") || p.startsWith("/regular/") ? "detail" : /^\/(kagura|pref|month)\//.test(p) || ["/index.html", "/map.html", "/calendar.html"].includes(p) ? "list" : "static";
    if (key !== "static") {
      if (!(strictText && noInfoKagura(p))) ok(desc.length >= 80 && desc.length <= 125, `${p}: 説明文が、検索結果で中身の伝わる長さ(80〜125字)`, `${desc.length}字`);
      ok(!descs.has(desc), `${p}: 説明文が他ページと重複しない`, desc);
      descs.set(desc, p);
    } else ok(desc.length >= 80 && desc.length <= (en ? 160 : 125), `${p}: 説明文が、中身の分かる長さ(80〜${en ? 160 : 125}字)`, `${desc.length}字`);
    ok(title.length <= (en ? 60 : key === "detail" ? 75 : 55), `${p}: タイトルが長すぎない`, `${title.length}字: ${title}`);
    ok(title.endsWith(base.includes("example") ? "" : $('meta[property="og:site_name"]').attr("content")), `${p}: タイトルの末尾にサイト名`);
    if (/^\/pref\//.test(p)) ok(title.includes($("h1").text().replace("の神楽", "")), `${p}: タイトルに都道府県名`);
    if (/^\/kagura\/./.test(p) && p !== "/kagura/index.html") ok(title.includes($("h1").text()), `${p}: タイトルに神楽の種類名`);
    if (/^\/month\//.test(p)) ok(title.includes($("h1").text().replace("の神楽", "")), `${p}: タイトルに年月`);
    if (p === "/pref/広島県.html") {
      ok(/^広島県の神楽スケジュール\d{4}(〜\d{4})?｜日程・会場一覧 \| /.test(title) && !title.includes("広島神楽"), "広島県: 「広島県の神楽スケジュール」と掲載年を、タイトルの先頭に(SEO-20261107-1。「広島神楽」は系統の名前ではないので、2026-11-26 に題から外した)", title);
      const years = [...new Set($(".pref-month h2").map((_, e) => $(e).text().slice(0, 4)).get())].sort();
      if (years.length) {
        ok(title.includes(years.length > 1 ? `${years[0]}〜${years.at(-1)}｜` : `${years[0]}｜`), "広島県: タイトルの年が月別一覧の範囲と一致");
        ok(desc.includes("月別スケジュール") && desc.includes("県内すべての公演ではありません") && desc.includes("確認できた情報"), "広島県: 既存の月別一覧と掲載範囲を説明");
        ok(/^広島県の神楽\(ひろしま神楽\)のスケジュール。\d{1,2}月の開催\d+件・\d{1,2}月\d+件/.test(desc), "広島県: 説明文の先頭に、今月・来月の開催件数", desc);
      }
    } else if (/^\/pref\//.test(p)) {
      ok(title.startsWith(`${$("h1").text()} 日程【`), `${p}: 他県のタイトル形式は維持`);
    }
    // OGP・共有
    ok((p.startsWith("/en/") ? /^https:\/\/.+\/og-en\.jpg$/ : /^https:\/\/.+\/og\.jpg$/).test($('meta[property="og:image"]').attr("content") ?? "") && $('meta[name="twitter:card"]').attr("content") === "summary_large_image", `${p}: 共有画像(og:image / twitter:card)`);
    ok($('meta[property="og:title"]').attr("content") === title && $('meta[property="og:description"]').attr("content") === desc, `${p}: OGPのタイトル・説明が、ページと一致`);
    // 本文量
    const main = $("main").clone(); main.find("script,style").remove();
    const chars = main.text().replace(/\s+/g, "").length;
    if (strictText && key !== "static" && !noInfoKagura(p)) ok(chars >= (key === "detail" ? 250 : 150), `${p}: 本文が薄すぎない`, `${chars}字`);
    // 見出しの階層(h1の次に h3 が来る、のような飛びがない)
    const hs = $("main h1,main h2,main h3,main h4").map((_, e) => +e.tagName[1]).get();
    let skip = false; for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i - 1] > 1) skip = true;
    ok(hs[0] === 1 && !skip, `${p}: 見出しの階層に飛びがない`, hs.join(""));
    // 構造化データ
    const lds = $('script[type="application/ld+json"]').map((_, e) => JSON.parse($(e).text())).get().flat();
    const types = lds.map((x) => x["@type"]);
    if (p !== "/index.html" && p !== "/en/index.html") { // トップ以外の、検索に出るページには、すべてパンくず(画面と構造化データ)がある
      ok(types.includes("BreadcrumbList"), `${p}: パンくずの構造化データ`);
      const bc = lds.find((x) => x["@type"] === "BreadcrumbList");
      const crumbItems = $("nav.crumbs li").map((_, e) => $(e).text().trim()).get();
      ok(crumbItems.length === bc.itemListElement.length && crumbItems.every((t, i) => t === bc.itemListElement[i].name), `${p}: 見えるパンくずと、構造化データのパンくずが一致`, crumbItems.join(">"));
      ok($("nav.crumbs li[aria-current=page]").length === 1, `${p}: 現在のページが aria-current`);
      for (const it of bc.itemListElement) if (it.item) ok(existsSync(toFile(new URL(it.item).pathname)), `${p}: パンくずのリンク先が存在する`, it.item);
    }
    // 例年の日程で載せた開催(日時の欄に .date-basis)は、その年の発表がまだなので、Event の構造化データを出さない(tests/annual-date.mjs)
    if (p.startsWith("/events/") && $(".keyinfo .date-basis").length) ok(!types.includes("Event"), `${p}: 例年の日程の開催は Event の構造化データを出さない`);
    else if (p.startsWith("/events/")) {
      const ev = lds.find((x) => x["@type"] === "Event");
      ok(ev && ev.name && ev.startDate && ev.location?.name && ev.image?.length && ev.eventStatus, `${p}: Event に name / startDate / location / image / eventStatus`);
      ok(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}\+09:00)?$/.test(ev.startDate), `${p}: startDate の形式`, ev.startDate);
      ok(!ev.offers, `${p}: 未確認の販売状態・券種価格・販売URLを構造化データへ作らない`);
    }
    // 定期公演のページ: これからの公演日ごとの Event(SEO-20261220-1)。8件まで・このページのURL・開始の時刻つき・販売情報なし・日時の順
    if (p.startsWith("/regular/")) {
      const evs = lds.filter((x) => x["@type"] === "Event"), canon = $('link[rel="canonical"]').attr("href");
      ok(evs.length <= 8 && evs.every((ev) => ev.url === canon && ev.name && ev.location?.name && ev.image?.length && ev.eventStatus && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\+09:00$/.test(ev.startDate) && (!ev.endDate || ev.endDate > ev.startDate) && !ev.offers), `${p}: 定期公演の Event は8件まで・ページのURL・開始の時刻つき・販売情報なし`, JSON.stringify(evs.map((e) => e.startDate)));
      ok(evs.every((ev, i) => i === 0 || ev.startDate >= evs[i - 1].startDate), `${p}: 定期公演の Event は日時の順`);
    }
    // 出演(performer)は PerformingGroup で、ページに名前が書かれている団体だけ(SEO-20261220-2)
    for (const ev of lds.filter((x) => x["@type"] === "Event" && x.performer)) ok(ev.performer.every((pf) => pf["@type"] === "PerformingGroup" && pf.name && $("main").text().includes(pf.name)), `${p}: 出演の団体は、ページに書かれた名前`, JSON.stringify(ev.performer));
    if (["/index.html", "/map.html"].includes(p) || /^\/(kagura|pref|month)\/./.test(p)) {
      const il = lds.find((x) => x["@type"] === "ItemList");
      if (il) for (const it of il.itemListElement) ok(existsSync(toFile(new URL(it.url).pathname)), `${p}: ItemList のリンク先が存在する`, it.url);
      ok(!il || il.itemListElement.every((x, i) => x.position === i + 1), `${p}: ItemList の順番`);
    }
  }
  // --- 内部リンクの到達性(トップから、何クリックで、全ページにたどり着けるか) ---
  const seen = new Map([["/index.html", 0]]); const queue = ["/index.html"];
  while (queue.length) {
    const cur = queue.shift(); const $ = pages.get(cur); if (!$) continue;
    $("a[href]").each((_, a) => {
      const h = $(a).attr("href"); if (!h.startsWith("/") || h.startsWith("//")) return;
      let t = decodeURIComponent(h.split("#")[0].split("?")[0]); if (t.endsWith("/")) t += "index.html"; if (!t.endsWith(".html")) return;
      if (!seen.has(t) && pages.has(t)) { seen.set(t, seen.get(cur) + 1); queue.push(t); }
    });
  }
  for (const [p, $] of pages) if (!isNoindex($)) ok(seen.has(p), `${p}: トップからリンクでたどり着ける(孤立していない)`);
  const deepest = Math.max(...[...seen.entries()].filter(([p]) => !isNoindex(pages.get(p))).map(([, d]) => d));
  ok(deepest <= 3, "どのページも、トップから3クリック以内", `最大 ${deepest} クリック`);

  // --- フィード・ICS・画像 ---
  const feed = cheerio.load(read(join(dir, "feed.xml")), { xmlMode: true });
  ok(feed("feed > title").length === 1 && feed("feed > updated").length === 1 && feed("entry").length >= 1 && feed("entry").length <= 30, "Atomフィードの形式(title / updated / entry)");
  feed("entry").each((_, e) => { const u = new URL(feed(e).find("link").attr("href")); ok(existsSync(toFile(u.pathname)) && /^\d{4}-\d{2}-\d{2}T/.test(feed(e).find("updated").text()), `フィード: ${u.pathname} が存在し、日付が正しい`); });
  ok(pages.get("/index.html")('link[rel="alternate"][type="application/atom+xml"]').attr("href") === "/feed.xml", "フィードを、各ページの <head> で知らせる");
  const ics = read(join(dir, "events.ics"));
  ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n") && !/[^\r]\n/.test(ics), "events.ics の形式(CRLF)");
  // カレンダーのページ: 全開催の登録は、Googleカレンダーへの追加だけを案内する(購読 = 新しい開催も反映される)
  const cal = pages.get("/calendar.html");
  const g = cal('main a[href^="https://calendar.google.com/"]');
  const gu = g.length === 1 ? new URL(g.attr("href")) : null;
  const cfgDomain = JSON.parse(read("config.json").replace(/^﻿/, "")).domain;
  ok(gu && gu.pathname === "/calendar/render" && gu.searchParams.get("cid") === `webcal://${cfgDomain}/events.ics` && g.attr("rel")?.includes("noopener") && g.text().includes("Googleカレンダー"), "カレンダー: 「Googleカレンダーに追加」は、本番の日程ファイル(events.ics)の購読を開く", g.attr("href"));
  ok(cal('main a[href="/events.ics"], main a[href="/feed.xml"]').length === 0, "カレンダー: 日程ファイル・フィードへの直接のリンクは出さない(Googleカレンダーだけにする)");
  ok(ics.includes(`X-WR-CALNAME:`) && ics.includes("X-WR-TIMEZONE:Asia/Tokyo"), "events.ics: Googleカレンダーで表示される名前と、時区がある");
  const evCount = (ics.match(/BEGIN:VEVENT/g) ?? []).length; ok(evCount === (ics.match(/END:VEVENT/g) ?? []).length && (ics.match(/^UID:/gm) ?? []).length === evCount, `events.ics: VEVENT が対になり、UID がある(${evCount}件)`);
  // 共有用の画像: JPEG の大きさ(SOF の縦横)を読む
  const jpegSize = (b) => { for (let i = 2; i + 9 < b.length;) { const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len; } return null; };
  for (const f of ["og.jpg", "og-en.jpg"]) {
    const jpg = readFileSync(join(dir, f));
    ok(jpg.slice(0, 2).toString("hex") === "ffd8" && String(jpegSize(jpg)) === "1200,630", `${f}: JPEG・1200x630`, String(jpegSize(jpg)));
  }
  for (const f of ["washi.svg", "washi-dark.svg"]) { const svg = read(join(dir, f)); ok(svg.startsWith("<svg") && /stitchTiles="stitch"/.test(svg), `${f}: 和紙の質感(SVG・つなぎ目なく繰り返せる)`); }
  ok(/:root\{--paper:url\(\/washi\.svg\)\}/.test(read(join(dir, "index.html"))) && /--paper:url\(\/washi-dark\.svg\)/.test(read(join(dir, "index.html"))), "背景: 和紙の質感を、明るい配色・暗い配色の両方で敷く");
  const ogOf = (p) => pages.get(p)?.('meta[property="og:image"]').attr("content") ?? "";
  ok(ogOf("/index.html").endsWith("/og.jpg") && ogOf("/en/index.html").endsWith("/og-en.jpg") && pages.get("/index.html")('meta[name="twitter:image"]').attr("content") === ogOf("/index.html"), "共有用の画像: 日本語は og.jpg、英語は og-en.jpg を使う", `${ogOf("/index.html")} / ${ogOf("/en/index.html")}`);
  ok(/^Sitemap: https:\/\/.+\/sitemap\.xml$/m.test(read(join(dir, "robots.txt"))) && !/Disallow: \/\s*$/m.test(read(join(dir, "robots.txt"))), "robots.txt: サイトマップを知らせ、全面禁止していない");
  return { pages, seen };
}

export function seoTests({ ok, section, OUT, build }) {
  section("SEO: 料金自由記述を販売情報と混同しない");
  for (const fee of ['無料','参加無料','観覧無料','入場無料','無料(事前申込不要)','無料（申込不要）']) ok(eventFeeSchema(fee).isAccessibleForFree===true, `明示的な無料: ${fee}`);
  for (const fee of ['',null,'要確認','有料(後日発表)','1,000円','学生500円・一般1,200円','前売1,200円・当日1,700円','2,000円〜10,000円','無料(レシート提示が必要)','無料(別途入園料500円)','小学生無料','無料ではありません','無料(奉納金を持参)']) ok(Object.keys(eventFeeSchema(fee)).length===0, `料金条件/不明は推測しない: ${fee}`);

  checkSite({ ok, section, dir: OUT, label: "テスト用データのサイト", base: "https://", strictText: false });
  // 本番データ: テスト用の指定を外してビルドし、実際のサイトの状態を検査する
  const env = { ...process.env, OUT_DIR: "dist-test-seo", BUILD_NOW: "2026-10-09T12:00" }; delete env.EVENTS_FILE; delete env.REGULAR_FILE;
  const r = spawnSync("node", ["scripts/build.mjs"], { env, encoding: "utf8" });
  ok(r.status === 0, "SEO検査用に、本番データでビルドできる", r.stderr);
  const cfg = JSON.parse(read("config.json").replace(/^﻿/, ""));
  checkSite({ ok, section, dir: "dist-test-seo", label: "本番データのサイト", base: cfg.baseUrl, strictText: true });
  const weekend = cheerio.load(read('dist-test-seo/weekend.html'));
  const regions = weekend('.weekend-regions a').map((_,a)=>weekend(a).text()).get();
  ok(regions.length>0 && new Set(regions).size===regions.length, '週末の掲載地域は重複しない');
  ok(regions.slice(0,3).every(p=>weekend('meta[name=description]').attr('content').includes(p)), '週末の説明文と冒頭の掲載地域が一致');
  ok(weekend('.weekend-regions a').toArray().every(a=>existsSync(join('dist-test-seo',decodeURIComponent(weekend(a).attr('href'))))), '県の全日程へのリンク先が存在');
  ok(weekend('.weekend-regions').text().includes('各県の全日程'), 'リンク先を週末だけの一覧と誤認させない');
  // 月別ページ: 本番データで、開催のある月だけが作られる
  section("SEO: 月別ページ・種類別の紹介文");
  const months = walk("dist-test-seo/month").map((f) => f.replace(/.*month[\\/]/, "").replace(".html", ""));
  ok(months.length >= 3 && months.every((m) => /^\d{4}-\d{2}$/.test(m)), "月別ページが作られる", months.join(","));
  for (const m of months) {
    const $ = cheerio.load(read(`dist-test-seo/month/${m}.html`));
    ok($("main .card").length >= 1 && $("main h1").text().includes(`${+m.slice(5)}月`), `月別ページ ${m}: 開催が1件以上あり、見出しに月がある`);
  }
  const info = JSON.parse(read("data/kagura-info.json").replace(/^﻿/, ""));
  for (const [k, v] of Object.entries(info)) {
    ok(v.intro.length >= 60 && !!v.source, `紹介文 ${k}: 60字以上で、出典がある`);
    const f = `dist-test-seo/kagura/${k}.html`;
    if (existsSync(f)) { const $ = cheerio.load(read(f)); ok($(".about p:not(.naming)").first().text() === v.intro && $(".about h2").text() === `${k}とは`, `神楽ページ ${k}: 「とは」の紹介文が出る`); }
  }

  section("SEO: 検索語に合わせた神楽ページ(SEO-20261107-1〜3)");
  const kpage = (k) => cheerio.load(read(`dist-test-seo/kagura/${k}.html`));
  const kdescs = walk("dist-test-seo/kagura").map((f) => cheerio.load(read(f))('meta[name="description"]').attr("content") ?? "");
  ok(kdescs.every((d) => !/(\d{4}年\d{1,2}月)〜\1の/.test(d)), "開催が同じ月だけなら、「2026年12月〜2026年12月」と重ねず「2026年12月」と書く", kdescs.find((d) => /(\d{4}年\d{1,2}月)〜\1の/.test(d)));
  { const $ = kpage("花祭"), towns = $(".town-group h3").map((_, e) => $(e).text().replace(/の花祭$/, "")).get();
    // SEO-20261208-1(2026-12-19): 題と説明文の先頭を「東栄町・豊根村の花祭り 日程2026〜2027」の語に合わせる
    ok(towns.length >= 1 && new RegExp(`^${towns.join("・")}の花祭り 日程20\\d\\d〜20\\d\\d｜地区ごとの開催一覧`).test($("title").text()), "花祭: 開催のある町の名前と「花祭り 日程(今季の年)」をタイトルの先頭に(開催のない町の名前は出さない)", $("title").text());
    ok($(".town-group .card h4").length > 0 && `開催予定 ${$(".town-group .card").length}件` === $(".hero p").text().split(" ・ ")[0], "花祭: 開催予定を町ごとの見出しに分ける");
    ok(new RegExp(`^${towns.join("・")}の花祭り 日程20\\d\\d〜20\\d\\d。これからの開催は、${towns[0]}: \\d{1,2}/\\d{1,2} `).test($('meta[name="description"]').attr("content")), "花祭: 説明文の先頭に、題と同じ語と、町ごとの地区と日付", $('meta[name="description"]').attr("content"));
    // 地区ごとの日程の表: 「花祭とは」の下。今季の開催を町ごとに(済んだ地区は「済み」、これからは開催ページへ)。休止は公式に書かれた地区だけ
    const dt = $(".district-schedule"), html = read("dist-test-seo/kagura/花祭.html");
    ok(dt.length === 1 && dt.closest(".supplement").length===1 && html.indexOf('id="k-districts"') > html.indexOf('id="k-about"') && /^花祭の日程 20\d\d〜20\d\d\(地区ごと\)$/.test(dt.find("h2").text()), "花祭: 地区ごとの日程の表を、概要のあとに置く", dt.find("h2").text());
    ok(dt.find('tbody th[scope="rowgroup"]').length >= 1 && dt.find("td a[href^='/events/']").length === $(".town-group .card").filter((_, c) => towns.some((t) => $(c).closest(".town-group").find("h3").text().startsWith(t))).length && dt.find("td a").toArray().every((a) => $(a).text() === "これから"), "花祭: 表のこれからの地区は、開催ページへのリンク(町ごとの見出しの件数と同じ)");
    ok(dt.find("tr.dt-done").toArray().every((r) => /済み|—/.test($(r).find("td").last().text())) && dt.find("td[colspan]").toArray().every((c) => $(c).text() === "今季は休止") && /出典: .*確認\)/.test(dt.find(".meta").text()), "花祭: 済んだ地区・休止の地区を分けて書き、出典と確認日を添える"); }
  ok(kpage("遠山の霜月祭")("title").text().startsWith("遠山の霜月祭(霜月祭り)20") && kpage("遠山の霜月祭")("title").text().includes("の日程｜12月の各神社の開催一覧"), "遠山の霜月祭: 「霜月祭り」と年をタイトルに");
  { const $i = kpage("石見神楽"), heads = $i("main h2").filter((_, h) => !$i(h).closest("aside").length).map((_, h) => $i(h).text()).get();
    ok(!$i(".schedule-hub").length && heads.slice(0, 6).join() === "石見神楽とは,歴史,特徴,主な演目,観賞のコツ,開催予定", "スケジュールの入口のない神楽ページも、冒頭に要約(〇〇とは)、その下に歴史〜開催予定の折り畳み(2026-11-15 運営者の依頼で、開催予定は最後)");
    // 同日「各神楽のページも、県のページと同じ並びに」: 概要 → 一覧 → 宿 → 体験
    const sum = $i("main .kagura-summary"), aff = $i("main aside.aff:not(.aff-exp)").first(), exp = $i("main aside.aff-exp"), folds = $i("main .kagura-folds"), all = $i("main *");
    ok(sum.length === 1 && aff.length === 1 && folds.length === 1 && all.index(sum) < all.index(folds) && all.index(folds) < all.index(aff) && (!exp.length || aff.next().is(".aff-exp")) && aff.children("h2").text() === "島根県の宿", "種類のページは解説・開催予定を宿・体験より先に出す"); }
  section("SEO: 神楽門前湯治村の公演日程(SEO-20261107-5)");
  { const reg = JSON.parse(read("data/regular.json").replace(/^﻿/, "")).find((x) => x.id === "tojimura-kagura");
    const dates = reg?.program?.map((p) => p.date) ?? [];
    ok(dates.length > 0 && dates.every((d, i) => i === 0 || d > dates[i - 1]), "湯治村: 日程表は日付の昇順で、同じ日の重複がない");
    ok(reg.program.every((p) => !p.time.startsWith("夜") || [5, 6].includes(new Date(`${p.date}T00:00:00Z`).getUTCDay())), "湯治村: 夜の公演は金曜・土曜だけ(公式の「金・土 夜の公演」と合う)");
    ok(reg.program.every((p) => /神楽団$/.test(p.troupe) && ["神楽ドーム", "かむくら座"].includes(p.hall)), "湯治村: 出演は神楽団名、会場は神楽ドームかかむくら座");
    const $ = cheerio.load(read("dist-test-seo/regular/tojimura-kagura.html"));
    ok($("title").text().startsWith("神楽門前湯治村") && $("title").text().includes("スケジュール") && $("title").text().includes("神楽ドーム"), "湯治村: 検索語(湯治村・スケジュール・神楽ドーム)をタイトルに", $("title").text());
    const future = reg.program.filter((p) => p.date >= "2026-10-09").length;
    ok($(".program-table tbody tr").length === future && $(".program h2").text().includes("公演日程"), "湯治村: ページに、今日以降の公演日程を表で出す", String($(".program-table tbody tr").length)); }
  section("SEO: サイト全体の見直し(SEO-20261124-2〜5)");
  { // 種類の一覧: 説明文の先頭で「一覧」と種類の数を答え、例は掲載の多い神楽から(北の端の神楽ではなく)
    const $ = cheerio.load(read("dist-test-seo/kagura/index.html")), d = $('meta[name="description"]').attr("content");
    const n = $("main .card h3 a").length;
    ok(d.startsWith("神楽の種類一覧。") && d.includes(`など${n}種類の`), "種類の一覧: 説明文の先頭に「神楽の種類一覧」と種類の数", d);
    // 種類のページ → 県のページ: どの種類のページも、少なくとも1つの県のページへつながり、リンク先がある
    const kfiles = walk("dist-test-seo/kagura").filter((f) => !/index\.html$/.test(f) && !read(f).includes('http-equiv="refresh"')); // やめた種類の、案内だけのページは除く
    const prefLinks = (f) => { const $k = cheerio.load(read(f)); return $k("main .taglist a.tag").map((_, a) => $k(a).attr("href")).get().filter((h) => h.startsWith("/pref/")); };
    const missing = kfiles.filter((f) => !prefLinks(f).length);
    ok(!missing.length, "どの種類のページにも、県のページへのリンクがある", missing.join(" "));
    ok(kfiles.flatMap(prefLinks).every((h) => existsSync(join("dist-test-seo", decodeURIComponent(h)))), "種類のページから県のページへのリンク先は、すべてある");
    // 高千穂神楽: 「予約」で来た人を、予約の答えのある定期公演のページへ(題・説明の役は「日程」。予約は定期公演のページが受け持つ)
    const $t = kpage("高千穂神楽"), rb = $t("main .kagura-summary .reg-box");
    ok(rb.find('a[href="/regular/takachiho-jinja-kagura.html#booking-flow-h"]').length === 1, "高千穂神楽: 冒頭の段に、高千穂神社の神楽の予約の流れへの近道");
    ok($t("title").text().startsWith("高千穂神楽の日程20") && $t("title").text().includes("夜神楽"), "高千穂神楽: 題は「日程」と「夜神楽」", $t("title").text());
    // 運営者の構造化データ: 同じ名前で発信しているアカウント(sameAs)
    const $h = cheerio.load(read("dist-test-seo/index.html")), lds = $h('script[type="application/ld+json"]').map((_, s) => JSON.parse($h(s).html())).get();
    const pub = lds.flat().find((x) => x["@type"] === "WebSite")?.publisher;
    ok(Array.isArray(pub?.sameAs) && pub.sameAs.some((u) => /^https:\/\/note\.com\/[a-z0-9_]+$/.test(u)) && pub.sameAs.some((u) => /^https:\/\/x\.com\/[A-Za-z0-9_]+$/.test(u)), "トップの運営者に sameAs(X と note のアカウント)", JSON.stringify(pub));
    ok(/^@[A-Za-z0-9_]+$/.test($h('meta[name="twitter:site"]').attr("content") ?? ""), "X のカードにサイトのアカウント(twitter:site)"); }
  section("404: URL の後ろにくっついた「)にまとめています」などを外して、もとのページへ");
  { const $n = cheerio.load(read("dist-test-seo/404.html"));
    const code = $n("main script, body script").map((_, s) => $n(s).html()).get().find((s) => s.includes("location.replace")) ?? "";
    const go = (path) => { let to = null; const loc = { pathname: encodeURI(path), search: "", hash: "", replace: (u) => { to = u; } }; vm.runInNewContext(code, { location: loc, decodeURIComponent, encodeURI }); return to; };
    ok(code.length > 0, "404 のページに、移す処理がある");
    ok(go("/sponsor.html)にまとめています。") === "/sponsor.html", "「/sponsor.html)にまとめています。」→ /sponsor.html");
    ok(go("/kagura/花祭.html）") === encodeURI("/kagura/花祭.html") && go("/)を運営している") === "/" && go("/events/a.html、") === "/events/a.html", "全角のかっこ・読点、トップの「/)」も");
    ok(go("/nothing-here.html") === null && go("/old/page") === null && go("/sponsor.htmlx") === null, "後ろにくっついた文字がないときは移さない(ふつうの 404)");
    ok(go("//evil.test/a.html)") === null, "「//」で始まる別のサイトへは移さない"); }
  section("宿の枠: 県・種類のページから、泊まりがけになる開催のページへ(ADV-20261124-1)");
  { const pages = [...walk("dist-test-seo/pref"), ...walk("dist-test-seo/kagura")].filter((f) => !/index\.html$/.test(f));
    const withList = pages.map((f) => ({ f, $: cheerio.load(read(f)) })).filter(({ $ }) => $('aside[data-aff-box="travel_block"] .stay-events').length);
    const anyAff = pages.some((f) => read(f).includes('data-aff-box="travel_block"'));
    ok(!anyAff || withList.length > 0, "宿の枠のある県・種類のページのうち、泊まりがけの開催のあるページに一覧が出る");
    for (const { f, $ } of withList) {
      const links = $('aside[data-aff-box="travel_block"] .stay-events a').map((_, a) => $(a).attr("href")).get();
      const targets = links.map((h) => join("dist-test-seo", h));
      const dates = $('aside[data-aff-box="travel_block"] .stay-events .md').map((_, s) => $(s).text()).get();
      ok(links.length >= 1 && links.length <= 3 && links.every((h) => /^\/events\/[A-Za-z0-9_-]+\.html$/.test(h)) && targets.every((t) => existsSync(t)), `${f}: 3件まで、開催のページへ(リンク先がある)`, links.join(" "));
      ok(targets.every((t) => cheerio.load(read(t))('aside.stay h3').text().startsWith("泊まりで観る")), `${f}: リンク先は、泊まりがけの案内のある開催のページ`);
      ok(dates.length === links.length && $('aside[data-aff-box="travel_block"] .stay-events-note').length === 1, `${f}: 日付と、開催のページで宿を探せる案内`);
    } }
  section("SEO: 定期公演の公演日ごとの Event・出演の団体・題の年(SEO-20261220-1〜3)");
  { // 出演の団体: 名前の最後のかっこが、社中・神楽団などの団体名のときだけ
    ok(performerOf("美又温泉 夜神楽定期公演(追原神楽社中)").join() === "追原神楽社中" && performerOf("新春奉納神楽 三隅神社(石見神楽河内奏楽中)").join() === "石見神楽河内奏楽中" && performerOf("広島市森林公園 神楽鑑賞(綾西神楽團)").join() === "綾西神楽團" && performerOf("角田八幡神社 秋祭 神楽奉納（中村神楽保存会）").join() === "中村神楽保存会", "出演: 名前の最後のかっこの社中・神楽団・保存会(全角のかっこも)");
    ok(["花祭(東栄町 小林)", "銀鏡神楽(銀鏡神社大祭の夜神楽)", "名野川磐門神楽(二所神社)", "神楽会館 11月一般公演(御嶽神楽)", "道の駅舞ロードIC千代田 秋の大感謝祭(1日目)", "日本石見神楽大会", "共演大会(A神楽団・公民館)"].every((n) => performerOf(n).length === 0), "出演: 会場・地区・神社・回の名前のかっこや、団体でないものが混ざるかっこは使わない");
    ok(performerOf("共演大会(A神楽団・B社中)").join() === "A神楽団,B社中", "出演: かっこに団体が並ぶときは、それぞれ");
    // 定期公演の公演日ごとの Event
    const R = { id: "t", name: "テスト夜神楽", kagura: "石見神楽", prefecture: "島根県", city: "浜田市", venue: "三宮神社", address: "相生町1", schedule: "毎週土曜 20:00〜21:00(受付19:00〜20:30)", weekdays: [6], closedDates: ["12-26"], fee: "無料", description: "説明", lat: 34.89, lng: 132.09, geoPrecision: "area" };
    const L = (r, o = {}) => regularEventsLd(r, { today: "2026-12-20", baseUrl: "https://x.test", image: "https://x.test/og.jpg", ...o });
    const d10 = (evs) => evs.map((e) => e.startDate.slice(0, 10)).join();
    let ev = L(R);
    ok(ev.map((e) => e.startDate).join() === "2027-01-02T20:00+09:00,2027-01-09T20:00+09:00,2027-01-16T20:00+09:00" && ev.every((e) => e.endDate === e.startDate.replace("T20:00", "T21:00")), "定期公演: 30日先までの公演日(休演日を除く)。時刻はかっこの前の「20:00〜21:00」(受付の時刻は使わない)", JSON.stringify(ev.map((e) => [e.startDate, e.endDate])));
    ok(ev[0].url === "https://x.test/regular/t.html" && ev[0].name === "テスト夜神楽" && ev[0].isAccessibleForFree === true && !ev[0].offers && ev[0].location.geo.latitude === 34.89 && ev[0].location.address.streetAddress === "相生町1" && ev[0].description === "説明" && !ev[0].performer, "定期公演: ページのURL・会場・位置・説明。無料は isAccessibleForFree、販売情報(Offer)は作らない。出演は書かない");
    ok(d10(L(R, { events: [{ start: "2027-01-09T18:30", kagura: "石見神楽", city: "浜田市", venue: "三宮神社" }, { start: "2027-01-16T20:00", kagura: "石見神楽", city: "浜田市", venue: "美又温泉会館", lat: 34.91, lng: 132.25, geoPrecision: "area" }] })) === "2027-01-02,2027-01-16", "定期公演: 同じ日・同じ会場の開催ページがある日は除く。同じ市の別の会場の公演は除かない");
    ok(d10(L(R, { events: [{ start: "2027-01-02T19:00", kagura: "石見神楽", city: "浜田市", venue: "三宮神社 神楽殿", lat: 34.8905, lng: 132.0905 }] })) === "2027-01-09,2027-01-16" && d10(L(R, { events: [{ start: "2027-01-02T19:00", kagura: "石見神楽", city: "浜田市", venue: "三宮神社 神楽殿", lat: 34.8905, lng: 132.0905, geoPrecision: "city" }] })) === "2027-01-02,2027-01-09,2027-01-16", "定期公演: 会場名が違っても300m以内なら同じ会場。市の中心の位置どうしは比べない");
    ok(L({ ...R, schedule: "毎週土曜(時刻は公式サイトで)" }).length === 0, "定期公演: 時刻が書かれていなければ Event を出さない");
    ok(L({ ...R, schedule: "毎週土曜 19:30開演(21:00ごろ終演の予定)" }).every((e) => e.startDate.endsWith("T19:30+09:00") && !e.endDate), "定期公演: 「ごろ終演」のような目安は終わりの時刻にしない");
    ok(L({ ...R, weekdays: [0, 1, 2, 3, 4, 5, 6], closedDates: ["12-31", "01-01"] }).length === 8 && L({ ...R, until: "2027-01-05" }).length === 1, "定期公演: 8件まで。終わりの日(until)より先は出さない");
    ev = L({ ...R, weekdays: undefined, program: [{ date: "2026-12-19", time: "夜 20:30〜", troupe: "A神楽団" }, { date: "2026-12-20", time: "昼 12:30〜・14:30〜", troupe: "B神楽団" }, { date: "2027-02-01", time: "夜 20:30〜", troupe: "C神楽団" }] });
    ok(ev.map((e) => e.startDate).join() === "2026-12-20T12:30+09:00,2026-12-20T14:30+09:00" && ev.every((e) => e.performer?.length === 1 && e.performer[0]["@type"] === "PerformingGroup" && e.performer[0].name === "B神楽団"), "定期公演の日程表: 今日〜30日先の回ごと(昼の2回はそれぞれ)。出演は日程表の神楽団", JSON.stringify(ev.map((e) => e.startDate)));
    // 題の年
    ok(titleYears(["2027-01-09T19:00"], "2026-12-20T09:00") === "2026〜2027年" && titleYears(["2027-03-14"], "2026-10-01T09:00") === "2026〜2027年", "題の年: 10〜12月に、次の開催が翌年の1〜3月なら、今年〜翌年");
    ok(titleYears(["2027-01-09"], "2027-01-05T09:00") === "2027年" && titleYears(["2027-06-16"], "2026-12-20T09:00") === "2027年" && titleYears(["2027-02-01"], "2026-09-30T09:00") === "2027年" && titleYears(["2028-01-09"], "2026-12-20T09:00") === "2028年", "題の年: 翌年の4月以降・9月まで・翌々年は、開催の年だけ");
    ok(titleYears(["2026-12-26", "2027-01-09"], "2026-12-20T09:00") === "2026〜2027年" && titleYears([], "2026-12-20T09:00") === "2026年", "題の年: 年をまたぐ開催はそのまま、開催がなければ今年");
    // 本番データ(2026-10-09 に組み立てたサイト): 定期公演のページの Event は、その日から30日先まで
    for (const f of walk("dist-test-seo/regular")) {
      const $r = cheerio.load(read(f)), evs = $r('script[type="application/ld+json"]').map((_, s) => JSON.parse($r(s).html())).get().flat().filter((x) => x["@type"] === "Event");
      ok(evs.every((e) => e.startDate >= "2026-10-09" && e.startDate < "2026-11-09"), `${f}: 定期公演の Event は、組み立てた日から30日先まで`, JSON.stringify(evs.map((e) => e.startDate)));
    }
    const $t = cheerio.load(read("dist-test-seo/regular/takachiho-jinja-kagura.html")), tev = $t('script[type="application/ld+json"]').map((_, s) => JSON.parse($t(s).html())).get().flat().filter((x) => x["@type"] === "Event");
    ok(tev.length === 8 && tev[0].startDate === "2026-10-09T20:00+09:00" && tev[0].endDate === "2026-10-09T21:00+09:00", "高千穂神社の毎晩の神楽: 今日から8晩分の Event(20:00〜21:00)", JSON.stringify(tev.map((e) => e.startDate)));
    const reg = JSON.parse(read("data/regular.json").replace(/^﻿/, "")).find((x) => x.id === "tojimura-kagura");
    const $j = cheerio.load(read("dist-test-seo/regular/tojimura-kagura.html")), jev = $j('script[type="application/ld+json"]').map((_, s) => JSON.parse($j(s).html())).get().flat().filter((x) => x["@type"] === "Event");
    ok(jev.length > 0 && jev.every((e) => reg.program.some((p) => p.date === e.startDate.slice(0, 10) && p.troupe === e.performer?.[0]?.name)), "湯治村: Event は日程表の日と、その日の神楽団", JSON.stringify(jev.map((e) => [e.startDate, e.performer?.[0]?.name]))); }
  rmSync("dist-test-seo", { recursive: true, force: true });
}
