// アダプタ: NPO広島神楽芸術研究所「神楽日程表」(sche14.cgi)。ページは Shift_JIS で、月ごとに分かれている。
// 1件ごとに「<a name="番号"></a><table> 見出し(日付・【県】名称) / 本文(■会場/開演/入場料/公式リンク)」の形。
// 設定(data/sources.json): "months"(今月から何か月分を読むか)、"exclude"(除く名称の正規表現。定期公演など)、
//                         "cityHints"(会場名などに含まれる語 → 市区町村。例 {"湯治村": "安芸高田市"})、
//                         "kaguraByPrefecture"(県ごとの神楽の種類。例 {"島根県": "石見神楽"})、
//                         "kaguraByCity"(市町ごとの神楽の種類。例 {"北広島町": "芸北神楽"}。県内の系統を、開催地で分けられるときだけ)。
//                         どちらにも当てはまらなければ source.kagura(広島県は「広島県の神楽」= 系統は未確認。2026-11-26 に「広島神楽」をやめた)
import * as cheerio from "cheerio";
import { clean, findPrefecture } from "../lib/util.mjs";

const nfkc = (s) => clean(String(s ?? "").normalize("NFKC"));

/** 読むページの URL(今月から months か月分) */
export function urls(source, now = new Date()) {
  const base = new URL(source.url);
  const jst = new Date(now.getTime() + 9 * 3600e3);
  let y = jst.getUTCFullYear(), m = jst.getUTCMonth() + 1;
  const list = [];
  for (let i = 0; i < (source.months ?? 3); i++) {
    const u = new URL(base); u.search = `?year=${y}&mon=${m}`; list.push(u.href);
    if (++m > 12) { m = 1; y++; }
  }
  return list;
}

/** ページは Shift_JIS。バイト列から文字にする */
export const decode = (buf) => new TextDecoder("shift_jis").decode(buf);

export function parse(html, source, pageUrl = source.url) {
  const $ = cheerio.load(html);
  const exclude = source.exclude ? new RegExp(source.exclude) : null;
  const hints = Object.entries(source.cityHints ?? {});
  const out = [];
  $("a[name]").each((_, a) => {
    const id = $(a).attr("name");
    if (!/^\d+$/.test(id)) return;
    const table = $(a).next("table");
    const head = table.find("tr").first();
    const headText = nfkc(head.text());
    const d = headText.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/);
    const title = nfkc(head.find("b").first().text());
    if (!d || !title) return;
    const prefecture = findPrefecture(title) || source.prefecture || "";
    const name = title.replace(/^【[^】]*】\s*/, "");
    if (!name || (exclude && exclude.test(name))) return;
    const body = table.find("tr").eq(1);
    const text = nfkc(body.text());
    // A field ends at the next section (or note), never at a later URL's slash.
    const field = (label) => (text.match(new RegExp(`■(?:${label})\\s*[/／:：]?\\s*([^■※▼]*)`)) ?? [])[1]?.trim() ?? "";
    const venue = field("会場").split(/開場|開演/)[0].trim().slice(0, 80);
    const address = field("住所|所在地");
    // 開演の時刻: 「開演/10:30」「開演　20:30」のように後ろに書く形と、「19:00開演 21:00頃終了」のように前に書く形がある。
    // 後ろの時刻が「頃終了」「終演」なら、それは終わりの時刻なので、前の時刻を使う(2026-12-15 ひろしま夜神楽で、終演の21:00を開演と読んでいた)
    const TIME = "(\\d{1,2})(?::(\\d{2})|時(?:(\\d{1,2})分)?)";
    const after = text.match(new RegExp(`開演\\s*[/／:]?\\s*${TIME}(\\s*(?:頃|ごろ)?\\s*(?:終了|終演))?`));
    const t = after && !after[4] ? after : text.match(new RegExp(`${TIME}\\s*開演`)) ?? (after?.[4] ? null : after);
    const fee = field("入場料|料金|観覧料").slice(0, 80);
    // Only venue/address and then title supply location hints; ticket vendors do not.
    const findCity = (s) => hints.find(([k]) => s.includes(k))?.[1] ?? "";
    const city = findCity(`${venue} ${address}`) || findCity(title);
    // 公式情報: 本文の中の、主催者などのページへのリンク(なければ、日程表のその行)
    const link = body.find('a[href^="http"]').map((_, x) => $(x).attr("href")).get().find((h) => !/\.(jpe?g|png|gif|pdf)$/i.test(h));
    const pad = (n) => String(n).padStart(2, "0");
    const day = `${d[1]}-${pad(d[2])}-${pad(d[3])}`;
    out.push({
      name, prefecture, city, venue, ...(address ? { address } : {}),
      kagura: source.kaguraByPrefecture?.[prefecture] || source.kaguraByCity?.[city] || source.kagura || "",
      start: `${day}T${t ? `${pad(t[1])}:${pad(t[2] ?? t[3] ?? 0)}` : "00:00"}`,
      timeUnknown: t ? undefined : true,
      fee,
      url: link || `${pageUrl.split("#")[0]}#${id}`,
    });
  });
  return out;
}
