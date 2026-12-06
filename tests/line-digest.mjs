// LINE公式アカウントの配信: 文面・送る日の判断・サイトの入口のテスト(外部へは送らない)
import { readFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import * as cheerio from "cheerio";
import { composeDigest, digestEvents, shouldSend, retryKey, followUrl, TEXT_LIMIT } from "../scripts/lib/line-digest.mjs";
import { send } from "../scripts/line-digest.mjs";

export async function lineDigestTests({ ok, section, build }) {
  section("LINEの配信: 文面と送る日");
  const base = "https://kagurameguri.jp";
  const ev = (id, start, pref = "島根県", extra = {}) => ({ id, name: `神楽${id}`, start, prefecture: pref, city: "某市", status: "published", ...extra });
  const today = "2026-12-10"; // 木曜
  const events = [ev("a", "2026-12-10T19:00"), ev("b", "2026-12-11T10:00", "宮崎県"), ev("c", "2026-12-24T10:00"), ev("d", "2026-12-25T10:00"), ev("e", "2026-12-12T10:00", "島根県", { status: "withdrawn" }), ev("f", "2026-12-12T10:00", "青森県")];
  ok(digestEvents(events, today).map((e) => e.id).join() === "b,f,c", "明日から14日のうちに始まる、掲載中の開催だけを日付順に選ぶ", digestEvents(events, today).map((e) => e.id).join());
  const t = composeDigest(events, today, base);
  ok(t.indexOf("■北海道・東北") < t.indexOf("■中国") && t.indexOf("■中国") < t.indexOf("■九州・沖縄") && t.includes("12/11(金) 宮崎県某市 神楽b"), "地方ごとに北から並べ、日付・場所・名前を1行に", t);
  ok(t.includes("12月11日(金)〜24日(木)") && t.includes(`${base}/calendar.html?utm_source=line&utm_medium=social`), "期間の見出しと、計測の印つきのサイトのリンク");
  ok(composeDigest([ev("x", "2027-03-01T10:00")], today, base) === null, "開催が0件なら、文面を作らない(送らない)");
  const many = Array.from({ length: 200 }, (_, i) => ev(`n${i}`, `2026-12-${String(11 + (i % 14)).padStart(2, "0")}T10:00`, "島根県", { name: "長い名前の神楽の公演".repeat(3) }));
  const big = composeDigest(many, today, base);
  ok(big.length <= TEXT_LIMIT && /ほか\d+件/.test(big), "LINE の上限(5000字)を超えるときは、遅い日から外して「ほか◯件」", String(big.length));

  ok(shouldSend([], "2026-12-10", 12).ok && shouldSend([], "2026-12-11", 20).ok, "木・金の9〜21時、記録が無ければ送る");
  ok(!shouldSend([], "2026-12-09", 12).ok && !shouldSend([], "2026-12-10", 8).ok && !shouldSend([], "2026-12-10", 21).ok, "ほかの曜日・夜中・早朝は送らない(GitHub の起動の遅れ)");
  ok(!shouldSend([{ date: "2026-12-03" }], "2026-12-10", 12).ok && shouldSend([{ date: "2026-12-03" }], "2026-12-17", 12).ok && shouldSend([{ date: "2026-12-04" }], "2026-12-17", 12).ok, "前の配信から13日たつまでは送らない(2週に1回)");
  ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/.test(retryKey(today)) && retryKey(today) === retryKey(today) && retryKey(today) !== retryKey("2026-12-11"), "再送の鍵は UUID の形で、同じ日なら同じ(二重に届かない)");
  ok(followUrl("@abc123") === "https://line.me/R/ti/p/%40abc123" && followUrl("abc123") === followUrl("@abc123"), "友だち追加のURL(@ があってもなくても同じ)");

  const sentFile = "tests/.tmp-line-sent.json";
  rmSync(sentFile, { force: true });
  const r = await send({ now: "2026-12-10T12", env: { LINE_SENT_FILE: sentFile, EVENTS_FILE: "data/events.json" } });
  ok(!r.sent && !existsSync(sentFile), "トークンが無いときは送らず、記録もしない(試運転)");

  section("LINEの配信: サイトの入口とプライバシーポリシー");
  const cfg = JSON.parse(readFileSync("config.json", "utf8"));
  if (cfg.line?.basicId) ok((cfg.privacy?.history ?? []).some((h) => h.includes("LINE")), "LINE の ID を入れたら、プライバシーポリシーの改定の記録にも書く(config.json の privacy.history・updated)");
  for (const id of ["@test123", ""]) {
    const out = `dist-test-line-${id ? "on" : "off"}`;
    const b = build("tests/fixtures/events.test.json", out, { TEST_LINE: id });
    ok(b.status === 0, `ビルドできる(LINE ${id ? "あり" : "なし"})`, b.stderr);
    if (b.status !== 0) continue;
    const ev1 = readFileSync(join(out, "events", JSON.parse(readFileSync("tests/fixtures/events.test.json", "utf8")).find((e) => e.status === "published").id + ".html"), "utf8");
    const $ = cheerio.load(ev1), $w = cheerio.load(readFileSync(join(out, "weekend.html"), "utf8")), priv = readFileSync(join(out, "privacy.html"), "utf8");
    if (id) {
      ok($('a[href="https://line.me/R/ti/p/%40test123"][data-goatcounter-click="line-follow"]').length === 1 && $w('a[data-goatcounter-click="line-follow"]').length === 1, "開催ページと今週末のページに、友だち追加の入口が1つ");
      ok(priv.includes("LINE公式アカウント") && priv.includes("LINEヤフー株式会社"), "プライバシーポリシーに、LINE で受け取る情報を書く");
    } else {
      ok($(".line-follow").length === 0 && !priv.includes("LINE公式アカウント"), "ID が空なら、入口もプライバシーポリシーの項目も出さない");
    }
    rmSync(out, { recursive: true, force: true });
  }
}
