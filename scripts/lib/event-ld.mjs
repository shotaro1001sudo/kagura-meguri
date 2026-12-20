// 開催の構造化データ(schema.org の Event)を補う部品(SEO-20261220。Search Console 2026-11-21〜12-18 の数字から)。
//
// 1. 定期公演の公演日ごとの Event(regularEventsLd)
//    Google の「イベント」の表示は、1回の公演ごとの Event を読む。定期公演のページには、これまで Event が無かった
//    (高千穂神社の毎晩の神楽・神楽門前湯治村・浜田・益田などの夜神楽。検索の表示は多いのに、イベントの表示の対象外だった)。
//    ページに載せている公演の決まり(曜日・休演日・日程表 program)から出した公演日だけを、近い順に数件出す
//    (既定は今日から30日先まで・8件まで。毎日のビルドで入れ替わる)。週末・今月のページに出している公演日と同じ計算。
//    - 開始の時刻は、日程表の時刻、なければ schedule の最初の「HH:MM」。時刻が書かれていない公演は出さない
//    - 終わりの時刻は「HH:MM〜HH:MM」と書かれているときだけ(「21:00ごろ終演」のような目安は入れない)
//    - 同じ日・同じ会場・同じ神楽の開催が events.json にあるとき(益田の舞い納めのような特別公演)は、その開催のページの Event に任せて出さない
//      (同じ会場: 会場名が同じか、どちらの位置も地区より細かく、300m 以内。同じ市の別の会場の公演は重ならない)
//    - 出演(performer)は、日程表に書かれた神楽団だけ
//    - 料金は、Offer を作らない(event-fee-schema.mjs の方針どおり。条件のない無料だけ isAccessibleForFree)
//
// 2. 開催の出演団体(performerOf)
//    開催の名前の最後のかっこに、社中・神楽団などの団体名が書かれているときだけ、その団体を performer にする
//    (「美又温泉 夜神楽定期公演(追原神楽社中)」→ 追原神楽社中)。会場・地区・神社の名前のかっこは使わない。
//    名前は公式の案内で確かめて付けているので、推測で団体を足さない。
import { regularOn, addDays } from "./dates.mjs";
import { eventFeeSchema } from "./event-fee-schema.mjs";

const JST = "+09:00";
// 団体名の終わり方。これに当てはまらないかっこ(会場・地区・神社・回の名前)は使わない
const TROUPE = /(?:社中|神楽団|神楽團|保存会|神楽座|同好会|奏楽中|子ども神楽|子供神楽|神楽クラブ)$/;

/** 開催の名前の最後のかっこから、出演の団体(1つ以上)を返す。団体名でなければ [] */
export function performerOf(name = "") {
  const m = String(name).normalize("NFKC").match(/\(([^()]+)\)\s*$/);
  if (!m) return [];
  const parts = m[1].split(/[・、]/).map((s) => s.trim()).filter(Boolean);
  return parts.length && parts.every((p) => TROUPE.test(p) && p.length <= 30) ? parts : [];
}

/** performer の値(PerformingGroup の配列)。団体がなければ undefined */
export const performerLd = (names) => (names?.length ? names.map((n) => ({ "@type": "PerformingGroup", name: n })) : undefined);

const venueKey = (v = "") => String(v).normalize("NFKC").replace(/\s+/g, "");
const fine = (x) => x.lat != null && x.geoPrecision !== "city"; // 市の中心の位置(geoPrecision: city)では、会場の近さを比べない
const metres = (a, b) => Math.hypot((a.lat - b.lat) * 111000, (a.lng - b.lng) * 111000 * Math.cos((a.lat * Math.PI) / 180));
/** 開催と定期公演が、同じ会場か */
export const sameVenue = (e, r) => e.city === r.city && ((!!e.venue && venueKey(e.venue) === venueKey(r.venue)) || (fine(e) && fine(r) && metres(e, r) <= 300));

const hm = (s) => s.padStart(5, "0");
// 「20:00〜21:00」「19:30開演」「昼 12:30〜・14:30〜」から、[開始, 終わり|null] の組を、書かれた順に
function timesOf(text = "") {
  const out = [];
  for (const m of String(text).normalize("NFKC").replace(/~/g, "〜").matchAll(/(\d{1,2}:\d{2})(?:\s*〜\s*(\d{1,2}:\d{2}))?/g)) out.push([hm(m[1]), m[2] ? hm(m[2]) : null]);
  return out;
}
// 定期公演の決まりの時刻: schedule の最初のかっこより前に書かれた、最初の時刻だけ(かっこの中は受付・開場の時刻のことがある)
const scheduleTime = (schedule = "") => timesOf(String(schedule).normalize("NFKC").split("(")[0])[0] ?? null;

/**
 * 定期公演の、これからの公演日ごとの Event。
 * @param {object} r 定期公演(data/regular.json の1件)
 * @param {{ today: string, events?: object[], baseUrl: string, image: string, days?: number, limit?: number }} o
 *   events: これからの開催(同じ日の特別公演などを重ねないため)
 */
export function regularEventsLd(r, { today, events = [], baseUrl, image, days = 30, limit = 8 }) {
  const until = addDays(today, days);
  const covered = (d) => events.some((e) => e.start.slice(0, 10) === d && e.kagura === r.kagura && sameVenue(e, r));
  // [日付, 開始, 終わり, 出演]
  const shows = [];
  if (Array.isArray(r.program)) {
    for (const p of r.program) {
      if (p.date < today || p.date > until || (r.until && p.date > r.until) || covered(p.date)) continue;
      for (const [s, e] of timesOf(p.time)) shows.push([p.date, s, e, p.troupe ? [p.troupe] : []]);
    }
  } else {
    const t = scheduleTime(r.schedule);
    if (t) for (let i = 0; i <= days; i++) { const d = addDays(today, i); if (regularOn(r, d) && !covered(d)) shows.push([d, t[0], t[1], []]); }
  }
  const base = {
    "@context": "https://schema.org", "@type": "Event", name: r.name,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode", eventStatus: "https://schema.org/EventScheduled",
    location: { "@type": "Place", name: r.venue || `${r.prefecture}${r.city}`, address: { "@type": "PostalAddress", addressRegion: r.prefecture, addressLocality: r.city, ...(r.address ? { streetAddress: r.address } : {}), addressCountry: "JP" }, ...(r.lat != null ? { geo: { "@type": "GeoCoordinates", latitude: r.lat, longitude: r.lng } } : {}) },
    url: `${baseUrl}/regular/${r.id}.html`, image: [image],
    ...(r.description ? { description: r.description } : {}),
    ...eventFeeSchema(r.fee),
  };
  return shows.sort((a, b) => `${a[0]}T${a[1]}`.localeCompare(`${b[0]}T${b[1]}`)).slice(0, limit).map(([d, s, e, who]) => {
    const ld = { ...base, startDate: `${d}T${s}${JST}` };
    if (e && e > s) ld.endDate = `${d}T${e}${JST}`;
    const pf = performerLd(who);
    if (pf) ld.performer = pf;
    return ld;
  });
}
