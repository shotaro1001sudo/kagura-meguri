// 自動生成は、本人発行の MyLink に対応するじゃらんのみ。楽天の宿は
// 登録された検索先と完全に同じときだけ、発行済みの href を無変更で使う。
import { addDays } from "./dates.mjs";
import { encodeSjisURI } from "./sjis.mjs";
import { createRakutenStayResolver } from "./rakuten-stay-issued.mjs";
import { vcTag } from "./valuecommerce.mjs";

export function travelArea(x) {
  // 郡山市・大和郡山市など、地名に含まれる「郡」は切らない。
  const town = (x.city || "").trim().replace(/^[^郡]+郡(?=.+[町村]$)/u, "");
  return town === "東栄町" ? "奥三河" : town || x.prefecture;
}

function jalanDestination(place, day) {
  const word = encodeSjisURI(place);
  // Shift_JIS で欠落・変換があれば、別の地名で検索しない。
  const bytes = Uint8Array.from(word.match(/%[\dA-Fa-f]{2}|./g) || [],
    c => c.startsWith("%") ? Number.parseInt(c.slice(1), 16) : c.charCodeAt(0));
  if (!word || new TextDecoder("shift_jis").decode(bytes) !== place) return "";
  const q = [`keyword=${word}`];
  if (day) {
    const [y, m, d] = day.split("-").map(Number);
    q.push(`stayYear=${y}`, `stayMonth=${m}`, `stayDay=${d}`, "stayCount=1", "roomCount=1", "adultNum=2");
  }
  return `https://www.jalan.net/uw/uwp2011/uww2011init.do?${q.join("&")}`;
}

function rakutenDestination(place, day) {
  const q = ["charset=utf-8", `f_query=${encodeURIComponent(place)}`];
  if (day) {
    for (const [i, date] of [day, addDays(day, 1)].entries()) {
      const [y, m, d] = date.split("-").map(Number);
      q.push(`f_nen${i+1}=${y}`, `f_tuki${i+1}=${m}`, `f_hi${i+1}=${d}`);
    }
    q.push("f_otona_su=2", "f_heya_su=1");
  }
  return `https://kw.travel.rakuten.co.jp/keyword/Search.do?${q.join("&")}`;
}

export function createTripSearch({ rows, rakutenOn, jalanOn, esc }) {
  const issued = rakutenOn ? createRakutenStayResolver(rows) : null;
  // 「URLからリンク作成」のテキストの記録に限る。バナーの転用はしない。
  const lookup = (place, day) => {
    const href = issued?.resolve(rakutenDestination(place, day), () => "");
    return href && new URL(href).searchParams.get("link_type") === "text" ? href : "";
  };

  return (x, { today, regular = false } = {}) => {
    if (!x.id || !x.city?.trim() || x.stayLinks === false || (!rakutenOn && !jalanOn)) return [];
    const place = travelArea(x);
    // 当日・会期中には過去の日やすでに受け付けていない宿泊日を指定しない。
    const start = regular ? "" : x.start.slice(0, 10);
    if (!regular && (x.end || x.start).slice(0, 10) < today) return [];
    const day = start > today ? start : "";
    const prefix = regular ? "aff" : "stay";
    const dated = day && lookup(place, day);
    const href = dated || lookup(place, "");
    const destination = jalanOn && jalanDestination(place, day);
    // 日付を決めて探すときだけ、その条件を添える。日付のない検索には何も添えない(「宿泊日・人数はリンク先で選択」は、
    // 押せば分かることなので書かない。2026-12-20 運営者の依頼)
    const condition = date => date
      ? `${date.slice(0,4) !== today.slice(0,4) ? date.slice(0,4) + "年" : ""}${Number(date.slice(5,7))}月${Number(date.slice(8))}日から1泊（大人2人・1室）`
      : "";
    const options = [];
    if (href) options.push({
      partner: "rakuten", condition: condition(dated && day),
      link: `<a href="${esc(href)}" target="_blank" rel="sponsored noopener" data-goatcounter-click="${prefix}-rakuten/${esc(x.id)}" data-goatcounter-title="${prefix}-rakuten/${esc(x.id)}">楽天トラベルで${esc(place)}の宿を探す</a>`,
    });
    if (destination) options.push({
      partner: "jalan", condition: condition(day),
      link: vcTag({
        kind: "stay", destination, text: `じゃらんで${place}の宿を探す`,
        className: "trip-jalan", meta: { "data-goatcounter-click": `${prefix}-jalan/${x.id}` },
      }),
    });
    return options;
  };
}

// 同じ日付・人数なら条件をまとめる。地域が異なる一覧では同意によって
// 一方のリンクが消えることがあるため、それぞれの検索条件を残す。
export function renderTripOptions(options, { cities = false } = {}) {
  if (!options.length) return "";
  const shared = !cities && options.length > 1 && options.every(x => x.condition === options[0].condition);
  const rows = options.map(({link, condition}) =>
    `<div class="trip-option">${link}${shared || !condition ? "" : `<small>${condition}</small>`}</div>`).join("");
  if (cities) return `<div class="trip-cities">${rows}</div>`;
  return shared && options[0].condition ? `<p class="trip-condition">${options[0].condition}</p>${rows}` : rows;
}
