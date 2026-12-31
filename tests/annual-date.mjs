// 例年の日程で載せた開催(dateBasis: "annual")。その年の日程が公式に出る前に、公式の「毎年◯月◯日」と直近の開催の実績から載せたもの
// - 日付の横に「例年の日程による掲載。公式の発表をご確認ください」を出し、一覧には「例年の日程」と書き添える
// - 検索エンジンへ催しの日付として渡さない(Event の構造化データを出さない)。カレンダーの予定の題・説明にも仮の日付だと書く
// - 時刻は決めつけない(timeUnknown: true でなければビルドを止める)
import { writeFileSync, mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as cheerio from "cheerio";
import { calendarNotice } from "../scripts/lib/calendar-notice.mjs";

const read = (p) => readFileSync(p, "utf8");
const NOTE = "例年の日程による掲載。公式の発表をご確認ください";

export function annualDateTests({ ok, section, build }) {
  section("例年の日程で載せた開催(dateBasis: annual)");
  const cal = calendarNotice({ timeUnknown: true, dateBasis: "annual" });
  ok(cal.suffix === "(例年の日程・時刻未確認)" && cal.text.startsWith("例年の日程による仮の日付です。"), "カレンダーの予定の題と説明に、例年の日程による仮の日付だと書く");
  ok(calendarNotice({ timeUnknown: true }).suffix === "(時刻未確認・日付のみ)", "例年の日程でない時刻未確認の開催は、今までどおり");
  const conflict = calendarNotice({ timeUnknown: true, timeNotice: "観光協会は10:30、市広報は11:00。10:30より前の到着をおすすめします。" });
  ok(conflict.suffix === "(時刻未確認・日付のみ)" && conflict.text.includes("観光協会は10:30、市広報は11:00") && conflict.text.includes("日付のみの予定"), "出典の時刻が不一致の開催では、カレンダーに両方の時刻と日付のみの予定であることを伝える");
  // 1日に複数回の公演: カレンダーの予定は1つ(初回の開始〜最終回の終了)なので、続けての上演ではないと書く
  const two = calendarNotice({ start: "2027-01-17T11:20", end: "2027-01-17T14:00", sessions: ["11:20", "13:20"] });
  ok(two.suffix === "(2回公演)" && two.text.startsWith("2回公演です(11:20〜、13:20〜)。") && two.text.includes("続けての上演ではありません"), "終了の分かる1日2回の公演は、予定の題と説明に2回公演で続けての上演ではないと書く", two.text);
  ok(calendarNotice({ end: "2027-02-14T14:00", sessions: ["11:00〜12:00", "13:00〜14:00"] }).text.startsWith("2回公演です(11:00〜12:00、13:00〜14:00)。"), "回に終了時刻もあれば、そのまま書く");
  ok(calendarNotice({ end: "2027-01-17T12:00" }).text === "" && calendarNotice({ end: "2027-01-17T12:00", sessions: ["11:00"] }).text === "" && calendarNotice({ start: "2027-03-13T15:30", sessions: ["15:30", "18:30"] }).suffix === "(終了未確認・仮2時間)", "1回だけの公演と、終了時刻が未確認の公演は、今までどおり");

  const dir = mkdtempSync(join(tmpdir(), "annual-date-")), out = "dist-test-annual-date";
  try {
    const base = { kagura: "備中神楽", prefecture: "岡山県", city: "岡山市", venue: "テスト神社", fee: "無料", url: "https://example.com/a", status: "published", description: "テストの神社の例祭で神楽が奉納されます。" };
    const evs = [
      { ...base, id: "an-annual", name: "テスト神社 例祭の神楽", start: "2026-11-03T00:00", timeUnknown: true, dateBasis: "annual" },
      { ...base, id: "an-plain", name: "テスト神社 秋の神楽", start: "2026-11-04T00:00", timeUnknown: true },
    ];
    const evFile = join(dir, "events.json");
    writeFileSync(evFile, JSON.stringify(evs));
    const r = build(evFile, out);
    ok(r.status === 0, "例年の日程の開催を含むデータでビルドが通る", (r.stderr ?? "").slice(0, 300));
    if (r.status) return;
    const page = (p) => cheerio.load(read(join(out, p)));
    const a = page("events/an-annual.html"), p = page("events/an-plain.html");
    ok(a(".keyinfo .date-basis").text() === NOTE && p(".keyinfo .date-basis").length === 0, "開催ページの日時の欄に、例年の日程による掲載だと書く(例年の日程の開催だけ)");
    const types = ($) => $('script[type="application/ld+json"]').map((_, s) => [].concat(JSON.parse($(s).text())).map((x) => x["@type"])).get();
    ok(!types(a).includes("Event") && types(a).includes("BreadcrumbList") && types(p).includes("Event"), "例年の日程の開催は、Event の構造化データを出さない(パンくずは出す)");
    ok(new URL(a(".tocal").attr("href")).searchParams.get("text").includes("例年の日程"), "Googleカレンダーへの追加の題に、例年の日程だと書く");
    const pref = page("pref/岡山県.html");
    const metaOf = (id) => pref(`.card:has(a[href="/events/${id}.html"]) .meta`).first().text();
    ok(metaOf("an-annual").includes("例年の日程") && !metaOf("an-plain").includes("例年の日程"), "一覧のカードに「例年の日程」と書き添える");
    const lite = JSON.parse(read(join(out, "events.json")));
    ok(lite.find((e) => e.id === "an-annual")?.annual === true && !("annual" in lite.find((e) => e.id === "an-plain")), "検索用のデータに、例年の日程の印を渡す");

    const bad = join(dir, "bad.json");
    writeFileSync(bad, JSON.stringify([{ ...evs[0], timeUnknown: false, start: "2026-11-03T10:00" }, { ...evs[1], dateBasis: "guess" }]));
    const rb = build(bad, `${out}-bad`);
    ok(rb.status !== 0 && /timeUnknown: true にしてください/.test(rb.stderr) && /dateBasis は "annual" だけです/.test(rb.stderr), "例年の日程に時刻を付けた開催・知らない dateBasis は、ビルドを止める");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
    rmSync(`${out}-bad`, { recursive: true, force: true });
  }
}
