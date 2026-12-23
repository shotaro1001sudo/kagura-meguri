// 客席で開くページ(/program/): 演目の順番・あらすじ・見どころ(scripts/lib/program.mjs・data/programs.json)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as cheerio from "cheerio";
import { JSDOM } from "jsdom";
import { loadPrograms, programPath } from "../scripts/lib/program.mjs";

const read = (p) => readFileSync(p, "utf8");

export function programTests({ ok, section, build }) {
  section("客席で開くページ(演目の順番・あらすじ)");
  const data = JSON.parse(read("data/programs.json")), events = JSON.parse(read("data/events.json"));

  // データ: 出典のない話を載せない・日本語と英語をそろえる
  for (const [key, p] of Object.entries(data.plays)) {
    const texts = [p.story, p.storyEn, p.look, p.lookEn];
    ok(texts.every(Boolean) ? p.refs.length > 0 : texts.every((x) => !x), `演目「${key}」: あらすじ・見どころは日英がそろい、出典がある(なければ全部空)`);
    ok(p.refs.every((r) => r.name && /^https:\/\//.test(r.url)), `演目「${key}」: 出典の名前と URL がある`);
    ok(!p.story || p.story.length <= 150, `演目「${key}」: あらすじは30秒ほどで読める長さ(150字まで)`, String(p.story?.length));
  }
  ok(data.programs.every((p) => p.refs.length && /^\d{4}-\d{2}-\d{2}$/.test(p.checked)), "演目の順番に、出典と確認日がある");

  // 開催が一覧から外れたら載せないだけで、サイトの公開は止めない。演目名の書き間違いは止める
  const warn = console.warn; console.warn = () => {};
  ok(loadPrograms(data, []).length === 0, "開催が一覧から外れた演目表は、ページを作らない");
  console.warn = warn;
  let thrown = false;
  try { loadPrograms({ plays: {}, programs: [{ event: "x", items: [{ play: "ない演目" }] }] }, [{ id: "x" }]); } catch { thrown = true; }
  ok(thrown, "plays にない演目名があれば、組み立てを止める");

  // 共通のテスト用サイトは開催データが別なので、本番の開催データで組み立てて確かめる
  const OUT = "dist-test-program", r = build("data/events.json", OUT);
  ok(r.status === 0, "本番の開催データで組み立てられる", (r.stderr ?? "").slice(0, 300));
  if (r.status) return;
  const sitemap = read(join(OUT, "sitemap.xml"));
  const published = data.programs.filter((p) => events.some((e) => e.id === p.event && e.status === "published"));
  for (const p of published) {
    const path = programPath(p.event), html = read(join(OUT, path)), $ = cheerio.load(html), pg = $(".pg");
    ok($(".pg-item").length === p.items.length && $(".pg-no").map((_, n) => +$(n).text()).get().every((n, i) => n === i + 1), `${p.event}: 演目が発表の順番どおりに並ぶ`);
    ok(p.items.every((i, n) => $(".pg-item").eq(n).find('summary [data-l="ja"]').text().includes(data.plays[i.play].title + (data.plays[i.play].kana ?? "") + i.group)), `${p.event}: 演目名・読み・団体名が出る`);
    ok(p.items.every((i, n) => data.plays[i.play].story ? true : $(".pg-item").eq(n).text().includes("あらすじは確認中")), `${p.event}: 出典のない演目は「確認中」と出す`);
    ok(pg.find('[data-l="en"]').length === pg.find('[data-l="ja"]').length && pg.find('[data-l="en"]').get().every((n) => n.attribs.hidden !== undefined && n.attribs.lang === "en"), `${p.event}: 英語は日本語と同じ数だけあり、はじめは隠れている`);
    ok($('meta[name="robots"]').attr("content") === "noindex,follow" && !sitemap.includes(path), `${p.event}: 試作のあいだは検索に出さない`);
    ok(!/data-vc-ad=|adsbygoogle|rail-banner|rel="[^"]*sponsored/.test($("body").html()), `${p.event}: 客席用のページに広告を出さない`);
    const ev = cheerio.load(read(join(OUT, `events/${p.event}.html`)));
    ok(ev(`.pg-link a[href="${path}"]`).length === 1, `${p.event}: 開催ページに入口がある`);
  }

  // ボタンの動き: 英語への切り替えと、画面を暗くする
  if (published.length) {
    const dom = new JSDOM(read(join(OUT, programPath(published[0].event))).replace(/<script(?![^>]*ld\+json)[\s\S]*?<\/script>/g, ""), { url: `https://example.com${programPath(published[0].event)}`, runScripts: "outside-only" });
    const { window: w } = dom, d = w.document;
    w.matchMedia = () => ({ matches: false });
    w.eval(read("scripts/client/program.js"));
    ok(!d.querySelector(".pg-tools").hidden, "ボタンは、スクリプトが動く環境でだけ出る");
    d.querySelector("[data-pg-lang]").click();
    ok([...d.querySelectorAll('.pg [data-l="ja"]')].every((n) => n.hidden) && [...d.querySelectorAll('.pg [data-l="en"]')].every((n) => !n.hidden) && w.location.hash === "#en", "English を押すと、本文が英語だけになり、アドレスに #en が付く");
    d.querySelector("[data-pg-lang]").click();
    ok([...d.querySelectorAll('.pg [data-l="en"]')].every((n) => n.hidden) && w.location.hash === "", "もう一度押すと、日本語に戻る");
    d.querySelector("[data-pg-dark]").click();
    ok(d.documentElement.classList.contains("pg-dark") && d.querySelector("[data-pg-dark]").getAttribute("aria-pressed") === "true", "「画面を暗くする」で、暗い配色になる");
    w.close();
  }
  // 暗い配色は、サイトの暗い配色と同じ色を使う(片方だけ直して、ずれないように)
  const style = read("scripts/style.css").match(/@media\(prefers-color-scheme:dark\)\{:root\{(--bg:[^}]+)\}/)[1], lib = read("scripts/lib/program.mjs");
  ok(lib.includes(style), "「画面を暗くする」の色は、サイトの暗い配色と同じ");
  const sw = read(join(OUT, "program/sw.js"));
  ok(sw.includes("kagura-program-v1") && read("scripts/client/program.js").includes("kagura-program-v1"), "端末への保存の置き場の名前が、ページと Service Worker でそろっている");
}
