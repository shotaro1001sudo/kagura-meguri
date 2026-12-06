// LINE公式アカウントの配信: 「これから2週間の神楽」の文面と、送るかどうかの判断(外へは送らない。送るのは scripts/line-digest.mjs)
import { createHash } from "node:crypto";
import { REGIONS, regionOf } from "./util.mjs";
import { addDays, rangeLabel, weekday } from "./dates.mjs";

export const WINDOW_DAYS = 14; // 明日から14日分。2週に1回送るので、次の配信の期間と重ならない
export const GAP_DAYS = 13;    // 前の配信から13日たっていれば送る(木曜が遅れて金曜になっても、次の木曜に送れる)
export const SEND_WEEKDAYS = [4, 5]; // 木・金(週末の前)
export const SEND_HOURS = [9, 21];   // 日本時間 9時〜21時前だけ送る(GitHub の起動が遅れても、夜中に届かない)
export const TEXT_LIMIT = 5000;      // LINE のテキストメッセージの上限(文字)

const WD = "日月火水木金土";
const mdw = (ymd) => `${+ymd.slice(5, 7)}/${+ymd.slice(8, 10)}(${WD[weekday(ymd)]})`;

/** 明日から WINDOW_DAYS 日のうちに始まる、掲載中の開催(日付の順) */
export function digestEvents(events, today) {
  const from = addDays(today, 1), to = addDays(today, WINDOW_DAYS);
  return (events ?? [])
    .filter((e) => e?.status === "published" && e.start && e.start.slice(0, 10) >= from && e.start.slice(0, 10) <= to)
    .sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
}

/** 配信の文面。開催が無ければ null(送らない) */
export function composeDigest(events, today, baseUrl) {
  const list = digestEvents(events, today);
  if (!list.length) return null;
  const head = ["神楽めぐり｜これから2週間の神楽", rangeLabel(addDays(today, 1), addDays(today, WINDOW_DAYS))];
  const foot = ["くわしい時間と場所は、サイトで。", `${baseUrl}/calendar.html?utm_source=line&utm_medium=social`];
  const render = (shown) => {
    const blocks = REGIONS.map(([r]) => [r, shown.filter((e) => regionOf(e.prefecture) === r)])
      .filter(([, g]) => g.length)
      .map(([r, g]) => [`■${r}`, ...g.map((e) => `${mdw(e.start.slice(0, 10))} ${e.prefecture}${e.city ?? ""} ${e.name}`)].join("\n"));
    const rest = list.length - shown.length;
    return [head.join("\n"), ...blocks, ...(rest ? [`ほか${rest}件`] : []), foot.join("\n")].join("\n\n");
  };
  // 上限を超えるときは、遅い日の開催から外す(近い日の開催を残す)
  let n = list.length, text = render(list);
  while (text.length > TEXT_LIMIT && n > 1) text = render(list.slice(0, --n));
  return text;
}

/** 今、送ってよいか。sent は data/line-sent.json の記録([{ date }]) */
export function shouldSend(sent, today, hour) {
  if (!SEND_WEEKDAYS.includes(weekday(today))) return { ok: false, why: "木・金だけ送ります" };
  if (hour < SEND_HOURS[0] || hour >= SEND_HOURS[1]) return { ok: false, why: `日本時間 ${SEND_HOURS[0]}〜${SEND_HOURS[1]}時の外です` };
  const last = (sent ?? []).map((s) => s.date).sort().at(-1);
  if (last && addDays(last, GAP_DAYS) > today) return { ok: false, why: `前の配信(${last})から${GAP_DAYS}日たっていません` };
  return { ok: true, why: "" };
}

/** 同じ日の配信を二度送らないための鍵(LINE が24時間覚える)。日付から決まる UUID の形 */
export function retryKey(today) {
  const h = createHash("sha256").update(`line-digest:${today}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** 友だち追加のURL(config.json の line.basicId。例: @123abcde) */
export const followUrl = (basicId) => `https://line.me/R/ti/p/${encodeURIComponent(basicId.startsWith("@") ? basicId : `@${basicId}`)}`;
