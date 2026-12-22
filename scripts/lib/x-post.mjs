// SNS(X)への投稿: 選ぶ・文面を作る・時刻を割り当てる(外部へは送らない部分)
// 送信は scripts/post-social.mjs が Buffer の予約投稿として行う。

export const WINDOW_MIN = 3;   // 開催の3日前までに
export const WINDOW_MAX = 14;  // 開催の2週間前から、紹介する(SEO.md の方針)
// 1日に紹介する開催の件数の上限(連投を避ける)。実際の件数は config.json の social.eventSlots の枠の数まで。
// 2026-11-24 運営者の判断で、枠を 7時・19時 の2本から 7時・11時・19時 の3本に(秋の山場で、紹介しきれない開催が週に10件前後出ていたため)。
// 紹介する開催が無い日は、その枠に読み物が入る
// 2026-12-23 運営者の判断で、投稿そのものを1日1本(11時)に。今の本数は config.json の social
export const MAX_PER_RUN = 3;
export const DEFAULT_EVENT_SLOTS = [0, 3]; // eventSlots が無いとき(7時・19時)
export const RERUN_GAP_DAYS = 30; // 読み物を出し切ったあと、同じものを再投稿するまでの最短の日数
export const LIMIT = 280;      // Xの上限(全角2・半角1・URL23で数える)。Premium のときは、タイムラインに見える部分
export const LONG_LIMIT = 25000; // X Premium の長い投稿の上限(Buffer の無料プランも対応)
const WD = "日月火水木金土";

/**
 * X Premium の長い投稿を使うか。config.json の social.xPremiumUntil(YYYY-MM-DD)の前日までに出る投稿だけ。
 * 期限の日とそのあとは、自動で280字に戻る(Premium が切れたあとに長い投稿が出ると、送信に失敗するため)。
 */
export const premiumOn = (social, ymd) => /^\d{4}-\d{2}-\d{2}$/.test(social?.xPremiumUntil ?? "") && !!ymd && ymd < social.xPremiumUntil;

const mdw = (ymd) => { const [y, m, d] = ymd.split("-").map(Number); return `${m}/${d}(${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`; };

/** その神楽の、出る日より後の開催(近い順に n 件)。長い投稿の「次に観られる日」に使う */
export function upcomingOf(events, kagura, afterYmd, n = 3) {
  return (events ?? [])
    .filter((e) => e?.status === "published" && e.kagura === kagura && e.start && e.start.slice(0, 10) > afterYmd)
    .sort((a, b) => a.start.localeCompare(b.start))
    .slice(0, n);
}
const eventLine = (e) => `・${mdw(e.start.slice(0, 10))}${e.timeUnknown ? "" : ` ${e.start.slice(11, 16)}〜`} ${e.prefecture}${e.city ?? ""}${e.venue ? ` ${e.venue}` : ""}`;
const UTM = "utm_source=x&utm_medium=social";

const dayNum = (ymd) => Math.floor(Date.parse(`${ymd}T00:00:00Z`) / 86400e3);
const weekday = (ymd) => new Date(`${ymd}T00:00:00Z`).getUTCDay();
const ymdAdd = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const tag = (s) => `#${String(s).replace(/[\s・()()]/g, "")}`;

/** 投稿する開催を選ぶ: 掲載中・未投稿・開催まで 3〜14日。開催が近い順 */
export function pickEvents(events, posted, todayJst, max = DEFAULT_EVENT_SLOTS.length) {
  const done = new Set(posted.map((p) => p.id));
  return events
    .filter((e) => e.status === "published" && !done.has(e.id))
    .map((e) => ({ e, days: dayNum(e.start.slice(0, 10)) - dayNum(todayJst) }))
    .filter(({ days }) => days >= WINDOW_MIN && days <= WINDOW_MAX)
    .sort((a, b) => a.days - b.days || a.e.start.localeCompare(b.e.start))
    .slice(0, max)
    .map(({ e }) => e);
}

/** Xの文字数: 全角(日本語)は2、半角は1、URLは常に23 */
export function weightedLength(text) {
  const noUrl = text.replace(/https?:\/\/\S+/g, "");
  const urls = (text.match(/https?:\/\/\S+/g) ?? []).length;
  let n = urls * 23;
  for (const ch of noUrl) n += ch.codePointAt(0) <= 0x10ff || (ch.codePointAt(0) >= 0x2000 && ch.codePointAt(0) <= 0x200d) ? 1 : 2;
  return n;
}

/**
 * 開催のお知らせ。long(X Premium)のときは、見える部分(280)に名前・日時・場所・URL(リンクのカードが出る)を収め、
 * 「もっと見る」の先に、公式の説明・会場・料金と、その神楽の紹介(data/kagura-info.json、出典つき)を足す
 */
export const EVENT_NOTE = "※変わることもあるので、お出かけ前に公式の情報をご確認ください。";
export function composeText(e, baseUrl, { long = false, info = {}, format = "long", hook = "" } = {}) {
  const time = e.timeUnknown ? "" : ` ${e.start.slice(11, 16)}〜`;
  const place = `${e.prefecture}${e.city ?? ""}`;
  const tags = ["#神楽", e.kagura ? tag(e.kagura) : ""].filter(Boolean).join(" ");
  const url = `${baseUrl}/events/${e.id}.html?${UTM}`;
  // 見える部分に、名前・日時・場所と会場(どこへ行けばよいか)を置く。神楽の種類が名前に入っていれば、重ねて書かない(2026-12-03)
  const kind = e.kagura && !String(e.name).includes(e.kagura) ? ` ・ ${e.kagura}` : "";
  const top = validHook(hook) ? [hook.trim(), ""] : [];
  const head = (name, venue = true) => [...top, `【神楽】${name}`, `${mdw(e.start.slice(0, 10))}${time}`, `${place}${venue && e.venue ? ` ${e.venue}` : ""}${kind}`];
  const build = (name, venue) => [...head(name, venue), "", url, tags].join("\n");
  // 280字に収まらないときは、まず会場を外し、それでも長ければ名前を詰める
  const venueFits = weightedLength(build(e.name, true)) <= LIMIT || !e.venue;
  let name = e.name;
  while (weightedLength(build(name, venueFits)) > LIMIT && name.length > 4) name = `${name.slice(0, -2)}…`;
  if (!long) return build(name, venueFits);
  // 中くらい(format: medium)は、神楽の紹介を足さない(公式の説明・料金まで)
  const about = format === "long" && e.kagura && info?.[e.kagura]?.source && info[e.kagura].intro ? info[e.kagura].intro : "";
  const more = [
    e.description ?? "",
    // 会場を見える部分から外したときは、ここに「会場: 」として残す
    [venueFits ? "" : `会場: ${e.venue}`, e.fee ? `料金: ${e.fee}` : ""].filter(Boolean).join("\n"),
    about ? `▼${e.kagura}とは\n${about}` : "",
    // 説明に、すでに確認のお願い(「〜をご確認ください」など)があれば重ねない
    /確認/.test(e.description ?? "") ? "" : EVENT_NOTE,
  ].filter(Boolean);
  const text = [...head(name, venueFits), url, "", more.filter(Boolean).join("\n\n"), "", tags].join("\n");
  return weightedLength(text) <= LONG_LIMIT ? text : build(name, venueFits);
}

/** 読み物の文面。本文が長いときは、文の切れ目(。)で収まるところまでにする */
export const THIN_BODY = 60; // 本文がこの字数より短い読み物は、280字の枠でも同じ神楽の紹介などを足す(1文だけの投稿は反応が弱かった。2026-12-03)
export function composeReading({ label, title, body, url, tags, hook, extra = null, tailUrl = "", fill = [] }) {
  // hook: 週次の分析(Claude)が、反応を見ながら書く1行目(data/social-hooks.json)。あれば先頭に置く
  const head = hook ? [hook, "", `【${label}】${title}`] : [`【${label}】${title}`];
  // X Premium の長い投稿(extra あり): 本文を削らず、同じ神楽の紹介・演目・見学・次の開催を「もっと見る」の先に足す。
  // URL は最後に置く(見える部分の外なので、リンクのカードが出ず、タイムラインはうるさくならない)
  if (extra) {
    const main = [...head, body, ...extra.flatMap((s) => ["", s]), ""].join("\n");
    // 全体が短く、最後のURLまで見える部分に入ってしまうときは、URLを付けない(カードが出てうるさくならないように)
    const tail = url || (tailUrl && weightedLength(`${main}\n${tailUrl}`) > LIMIT ? tailUrl : "");
    const text = [main, ...(tail ? [tail] : []), tags].join("\n");
    if (weightedLength(text) <= LONG_LIMIT) return text;
  }
  // url がなければ、URLの行を入れない(全部の投稿にURLが付くと、タイムラインでうるさく見えるため。
  // 読み物は本文だけで読み切れる形にし、URLはサイトのページ紹介と開催のお知らせにだけ付ける)
  const build = (b) => [...head, b, "", ...(url ? [url] : []), tags].join("\n");
  if (weightedLength(build(body)) <= LIMIT) {
    // 本文が短い(1文だけなど)ときは、足す節を、文の切れ目で280字に収まるところまで足す
    if (body.length >= THIN_BODY || !fill.length) return build(body);
    let b = body;
    for (const sec of fill.filter(Boolean)) {
      const [h, ...rest] = sec.split("\n");
      let add = "";
      for (const s of rest.join("\n").match(/[^。]+。?/g) ?? []) {
        if (weightedLength(build(`${b}\n\n${h}\n${add}${s}`)) > LIMIT) break;
        add += s;
      }
      if (add) b = `${b}\n\n${h}\n${add}`;
    }
    return build(b);
  }
  const sentences = body.match(/[^。]+。?/g) ?? [body];
  let b = "";
  for (const s of sentences) {
    if (weightedLength(build(b + s)) > LIMIT) break;
    b += s;
  }
  if (!b) { b = body; while (weightedLength(build(`${b}…`)) > LIMIT && b.length > 10) b = b.slice(0, -1); b += "…"; }
  return build(b);
}

// テーマ: 曜日ごとに、その日いちばん先に出すものを決める(残りの枠は、ほかのテーマから順に)
/**
 * 投稿に使う紹介文(data/kagura-info.json)から、止めている神楽の種類を外す。
 * config.json の social.pauseKinds に入れた種類は、読み物(紹介・演目・歴史・見どころ・見学のコツ)を出さず、
 * 開催のお知らせにも「▼〇〇とは」の紹介文を付けない(開催の日時・場所・公式の説明は、そのまま出す)。
 * 解説を見直している間に、直す前の文や、確かめている途中の文が出ないようにするため(2026-11-26 運営者の判断: 広島神楽・安芸高田神楽。
 * 同じ日に解説を「芸北神楽」「十二神祇神楽」に組み替えて止めていたが、2026-11-27 運営者の判断で再開)
 */
export function postableInfo(info, social = {}) {
  const paused = new Set(social?.pauseKinds ?? []);
  if (!paused.size) return info;
  return Object.fromEntries(Object.entries(info ?? {}).filter(([k]) => !paused.has(k)));
}

export const THEMES = {
  program: "神楽の演目",
  kind: "神楽を知る",
  history: "神楽の歴史",
  feature: "神楽の見どころ",
  viewing: "神楽の見学のコツ",
  page: "神楽めぐり",
};
const DAY_THEME = ["page", "program", "kind", "history", "feature", "page", "viewing"]; // 日〜土(金曜は「今週末の神楽」から)

/** 読み物の候補。data/kagura-info.json(出典つきの紹介文)と、サイトの案内ページから作る */
/**
 * 長い投稿(X Premium)で、読み物の本文のあとに足す節。どれも data/kagura-info.json(出典つき)と data/events.json から作り、
 * 本文と同じ話は重ねない(紹介文の投稿に「とは」を足さない、など)
 */
export function readingExtras(k, x, { id = "", theme, current = "", events = [], afterYmd = "", format = "long" }) {
  const about = theme !== "kind" && x.intro ? `▼${k}とは\n${x.intro}` : "";
  const names = (x.programs ?? []).map((p) => p.name).filter((n) => n && n !== current);
  const programs = names.length ? `${theme === "program" ? "▼ほかの演目" : "▼主な演目"}\n${names.slice(0, 6).join("・")}` : "";
  // 見学の話は、最初の一文(場所・日時などがそろった、いちばん中身のある案内)。2文目以降は前の文を受けた補足が多く、単独では分かりにくい
  const viewing = theme !== "viewing" && x.viewing?.[0] ? `▼見に行くなら\n${x.viewing[0]}` : "";
  // 紹介文の投稿は演目と見学の両方、ほかは投稿ごとに片方(紹介の節が入る分、長くなりすぎないように。同じ神楽の投稿が続いても、後半が同じになりにくい)
  const middle = theme === "kind" ? [programs, viewing] : [hash(`${id}:pick`) % 2 ? programs || viewing : viewing || programs];
  const next = afterYmd ? upcomingOf(events, k, afterYmd) : [];
  const upcoming = next.length ? `▼次に観られる日\n${next.map(eventLine).join("\n")}` : "";
  // 中くらい: 本文に1節だけ(観に行ける日があればそれ、なければ演目か見学)
  if (format === "medium") return [upcoming || middle.find(Boolean) || about].filter(Boolean);
  return [about, ...middle, upcoming].filter(Boolean);
}

export function readingCandidates(info, baseUrl, todayJst, hooks = {}, { long = false, events = [] } = {}) {
  const out = [];
  const kindUrl = (k) => `${baseUrl}${encodeURI(`/kagura/${k}.html`)}?${UTM}`;
  for (const [k, x] of Object.entries(info)) {
    if (!x?.source) continue; // 出典のないものは出さない
    // 演目・歴史などの読み物にはURLを付けない(本文だけで読み切る)。種類のページは pageUrl に残す(手で使うとき用。長い投稿では最後に付ける)
    const base = { title: k, url: "", pageUrl: kindUrl(k), tags: `#神楽 ${tag(k)}`, kagura: k, info: x };
    if (x.intro) out.push({ ...base, id: `r:kind:${k}`, theme: "kind", body: x.intro });
    // 演目名に読みがなの括弧があるときは、括弧を重ねない(「山の神舞(やまのかみまい)(岩手の神楽)」→「…(やまのかみまい)・岩手の神楽」)
    (x.programs ?? []).forEach((p, i) => out.push({ ...base, id: `r:program:${k}:${i}`, theme: "program", title: /[)）]$/.test(p.name) ? `${p.name}・${k}` : `${p.name}(${k})`, program: p.name, body: p.text }));
    (x.history ?? []).forEach((t, i) => out.push({ ...base, id: `r:history:${k}:${i}`, theme: "history", body: t }));
    (x.features ?? []).forEach((t, i) => out.push({ ...base, id: `r:feature:${k}:${i}`, theme: "feature", body: t }));
    (x.viewing ?? []).forEach((t, i) => out.push({ ...base, id: `r:viewing:${k}:${i}`, theme: "viewing", body: t }));
  }
  const page = (id, title, body, path, timely = false) => out.push({ id: `r:page:${id}`, theme: "page", title, body, url: `${baseUrl}${path}?${UTM}`, tags: "#神楽", timely });
  page("guide", "はじめての神楽ガイド", "どこで観られる?服装や持ち物は?マナーは?各地の公式・公的な情報をもとに、初めて神楽を観る人向けにまとめました。", "/guide.html");
  page("history", "神楽の歴史", "古代から近代まで、神楽がどのように伝わってきたのかを、時代ごとにまとめています。", "/history/");
  page("quiz", "神楽の好み診断", "いくつかの質問に答えると、好きな舞の雰囲気から、あなたに合いそうな神楽を探せます。", "/quiz.html");
  page("map", "地図で探す", "全国の神楽の開催予定を、地図から探せます。旅先の近くで観られる神楽を見つけてください。", "/map.html");
  // 日付で中身が変わるページは、IDに日付を入れて、週・月ごとに出し直す
  if (todayJst) {
    if (weekday(todayJst) === 5) page(`weekend:${todayJst}`, "今週末の神楽", "今週末に各地で観られる神楽を、日付順にまとめました。", "/weekend.html", true);
    if (Number(todayJst.slice(8, 10)) <= 7 && weekday(todayJst) === 0) page(`month:${todayJst.slice(0, 7)}`, "今月の神楽", "今月、各地で観られる神楽の開催予定をまとめています。", "/this-month.html", true);
    // お正月の神楽(12/15〜1/2)。年に1回
    if (todayJst.slice(5) >= "12-15" || todayJst.slice(5) <= "01-02") { const ny = Number(todayJst.slice(0, 4)) + (todayJst.slice(5, 7) === "12" ? 1 : 0); page(`shogatsu:${ny}`, "お正月の神楽", `${ny}年の三が日に観られる神楽を、日付順にまとめました。初詣の神社で舞われる神楽も。`, "/shogatsu.html", true); }
    // 来月の日程(20日から): 旅の計画を立てる人向け。月ごとに1回
    if (Number(todayJst.slice(8, 10)) >= 20) {
      const [y, m] = todayJst.slice(0, 7).split("-").map(Number), nx = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
      if (events.some((e) => e.start?.startsWith(nx))) page(`month:${nx}`, `${Number(nx.slice(5))}月の神楽`, `${Number(nx.slice(5))}月に各地で観られる神楽の日程を、日付順にまとめました。旅の予定づくりにどうぞ。`, `/month/${nx}.html`, true);
    }
    // 開催の多い県のページ(今後30日の開催が3件以上の県を、多い順に3つ)。週ごとにIDを変えて出し直す
    // (2026-12-14 AI役員チーム: 「ページの紹介」は反応が全体の約3倍。案内ページだけでは数が足りないので、季節で中身が変わる県のページを足す)
    const end = ymdAdd(todayJst, 30), wk = ymdAdd(todayJst, -((weekday(todayJst) + 6) % 7));
    const per = new Map();
    for (const e of events) { const d = e.start?.slice(0, 10); if (e.prefecture && d && d >= todayJst && d <= end && (e.status ?? "published") === "published") per.set(e.prefecture, (per.get(e.prefecture) ?? 0) + 1); }
    [...per].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3)
      .forEach(([pref, n]) => page(`pref:${pref}:${wk}`, `${pref}の神楽`, `この先30日、${pref}では${n}件の神楽が観られます。日程と会場を、県のページにまとめています。`, encodeURI(`/pref/${pref}.html`)));
  }
  return out.map(({ info: x, program, ...c }) => {
    const hook = validHook(hooks?.[c.id]) ? hooks[c.id].trim() : "";
    // 280字の枠で本文が短いときに足す節: 同じ神楽の紹介(紹介文の投稿でなければ)と、見学の最初の一文
    const fill = x ? [c.theme !== "kind" && x.intro ? `▼${c.kagura}とは\n${x.intro}` : "", c.theme !== "viewing" && x.viewing?.[0] ? `▼見に行くなら\n${x.viewing[0]}` : ""] : [];
    const shortText = composeReading({ label: THEMES[c.theme], ...c, hook, fill });
    // 長い投稿は、神楽の種類ごとの読み物だけ(案内ページの紹介は、短いままで足りる)。長い・中くらいの2つを作り、枠ごとに選ぶ(chooseFormat)
    const variant = (format) => {
      const extra = long && x ? readingExtras(c.kagura, x, { id: c.id, theme: c.theme, current: program, events, afterYmd: todayJst, format }) : null;
      const text = extra ? composeReading({ label: THEMES[c.theme], ...c, hook, extra, tailUrl: c.pageUrl }) : shortText;
      const isLong = text !== shortText;
      // link: "tail" = 長い投稿の最後(見える部分の外)にだけURLがある。反応の比べ合わせで、URLあり・なしと分ける
      return { format: isLong ? format : "short", link: c.url ? true : isLong && text.includes(c.pageUrl) ? "tail" : false, long: isLong, text };
    };
    const formats = { long: variant("long"), medium: variant("medium"), short: { format: "short", link: !!c.url, long: false, text: shortText } };
    return { ...c, label: THEMES[c.theme], style: hook ? "hook" : "label", ...formats.long, shortText, formats };
  });
}

// 長さの順番(X Premium の間)。毎回長いと飽きられるので、日と枠でずらし、1日の読み物4つに3種類が混ざるようにする
export const FORMATS = ["long", "medium", "short"];
/** その枠の投稿の長さ。Premium の期間外は、いつも short(280字) */
export function chooseFormat(social, ymd, dueAt) {
  if (!premiumOn(social, ymd)) return "short";
  const slots = daySlots(ymd, social);
  const i = Math.max(0, slots.indexOf(dueAt));
  return FORMATS[(dayNum(ymd) + i + Math.floor(i / 3)) % 3];
}

export const HOOK_MAX = 40; // 書き出しの1行の長さの上限(文字数。本文を削りすぎないように)
/** 書き出しの1行として使えるか(URL・ハッシュタグ・メンション・改行・長すぎるものは使わない) */
export function validHook(h) {
  if (typeof h !== "string") return false;
  const t = h.trim();
  return t.length >= 4 && t.length <= HOOK_MAX && !/[\n\r#＃@＠]|https?:/.test(t);
}

// 決まった順で混ぜる(同じ神楽ばかり続かないように)
const hash = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** 読み物を n 件選ぶ。未投稿を優先し、出し切ったら、最後に出してから RERUN_GAP_DAYS 日以上たったものを古い順に */
export function pickReadings(candidates, posted, todayJst, n, weights = {}) {
  const last = new Map();
  for (const p of posted) if (p.id?.startsWith("r:")) last.set(p.id, p.date > (last.get(p.id) ?? "") ? p.date : last.get(p.id));
  const fresh = candidates.filter((c) => !last.has(c.id)).sort((a, b) => (b.timely ? 1 : 0) - (a.timely ? 1 : 0) || hash(a.id) - hash(b.id));
  const reruns = candidates
    .filter((c) => last.has(c.id) && dayNum(todayJst) - dayNum(last.get(c.id)) >= RERUN_GAP_DAYS)
    .sort((a, b) => last.get(a.id).localeCompare(last.get(b.id)) || hash(a.id) - hash(b.id));
  const first = DAY_THEME[weekday(todayJst)];
  // 曜日のテーマを先頭に、残りは反応のよい順(週次の振り返りが data/social-performance.json から渡す。評価がなければ 1 = 元の順)
  const w = (t) => weights[t] ?? 1;
  const order = [first, ...Object.keys(THEMES).filter((t) => t !== first).sort((a, b) => w(b) - w(a))];
  const picked = [];
  const usedKinds = new Set();
  for (const pool of [fresh, reruns]) {
    let progress = true;
    while (picked.length < n && progress) {
      progress = false;
      for (const theme of order) {
        if (picked.length >= n) break;
        const c = pool.find((x) => x.theme === theme && !picked.includes(x) && !(x.kagura && usedKinds.has(x.kagura)))
          ?? pool.find((x) => x.theme === theme && !picked.includes(x));
        if (!c) continue;
        picked.push(c); if (c.kagura) usedKinds.add(c.kagura); progress = true;
      }
    }
  }
  return picked;
}

/** その日の投稿枠(UTCのISO文字列)。firstSlot(日本時間)から intervalHours ごとに perDay 件 */
export function daySlots(todayJst, { firstSlot = "07:00", intervalHours = 4, perDay = 6 } = {}) {
  const start = Date.parse(`${todayJst}T${firstSlot}:00+09:00`);
  return Array.from({ length: perDay }, (_, i) => new Date(start + i * intervalHours * 3600e3).toISOString());
}

export const JUST_OVER_DAYS = 30; // 開催が終わってこの日数のあいだは、その神楽の読み物を出さない(次の開催があれば出す)

/** 開催の終わる時刻(ms)。終わりがなければ、始まりの日の終わり(24時) */
const endMs = (e) => (e.end ? Date.parse(`${e.end}+09:00`) : Date.parse(`${e.start.slice(0, 10)}T00:00:00+09:00`) + 86400e3);

/**
 * 「終わったばかり」の神楽: 投稿が出る時刻(untilMs)までに開催が終わり(この JUST_OVER_DAYS 日のうち)、
 * そのあとの開催がない神楽。予約は前の晩・数日前に作るので、作った時ではなく、出る時で判断する
 * (例: 11/7〜8 の神楽の紹介を、11/9 に「毎年11月7日から…」と出さない)。
 */
export function justOverKagura(events, untilMs) {
  const over = new Set();
  const ahead = new Set();
  for (const e of events ?? []) {
    if (!e?.kagura || !e.start || e.status !== "published") continue;
    const end = endMs(e);
    if (!Number.isFinite(end)) continue;
    if (end > untilMs) ahead.add(e.kagura);
    else if (end > untilMs - JUST_OVER_DAYS * 86400e3) over.add(e.kagura);
  }
  return new Set([...over].filter((k) => !ahead.has(k)));
}

/** 枠に投稿を割り当てる。開催のお知らせは eventSlots の枠(朝・昼前・夕方)へ、残りは読み物 */
export function planDay({ events, info, posted, todayJst, baseUrl, social = {}, now = Date.now(), weights = {}, hooks = {} }) {
  const slots = daySlots(todayJst, social);
  const taken = new Set(posted.map((p) => p.dueAt).filter(Boolean));
  const open = slots.filter((s) => !taken.has(s) && Date.parse(s) > now + 10 * 60e3); // 予約済み・過ぎた枠は使わない
  // 開催のお知らせは、決めた枠(朝・夕方)だけに入れる。その枠が過ぎていたら、翌日に回す(夜中に出さない)
  const prefer = (social.eventSlots ?? DEFAULT_EVENT_SLOTS).map((i) => slots[i]).filter((s) => open.includes(s));
  // その日のいちばん遅い枠の時刻で判断する(どの枠に入っても、終わった直後の神楽を紹介しない)
  const over = justOverKagura(events, Date.parse(slots[slots.length - 1]));
  const long = premiumOn(social, todayJst);
  const cands = readingCandidates(info, baseUrl, todayJst, hooks, { long, events }).filter((c) => !(c.kagura && over.has(c.kagura)));
  // 読み物だけの枠がない日(1日1本など)は、時期もののページ(今週末の神楽・お正月の神楽など)でまだ出していないものを、開催のお知らせより先に入れる。
  // そうしないと、紹介する開催がある限り、時期もののページが一度も出ない(2026-12-23 運営者の判断で1日1本に)
  const done = new Set(posted.map((p) => p.id));
  const timely = prefer.length && slots.length <= (social.eventSlots ?? DEFAULT_EVENT_SLOTS).length
    ? pickReadings(cands.filter((c) => c.timely && !done.has(c.id)), posted, todayJst, prefer.length, weights) : [];
  const evs = pickEvents(events, posted, todayJst, Math.min(MAX_PER_RUN, prefer.length - timely.length));
  const evSlots = prefer.slice(timely.length, timely.length + evs.length);
  const readSlots = open.filter((s) => !evSlots.includes(s));
  const reads = timely.length ? [...timely, ...pickReadings(cands.filter((c) => !timely.includes(c)), posted, todayJst, readSlots.length - timely.length, weights)]
    : pickReadings(cands, posted, todayJst, readSlots.length, weights);
  const plan = [
    ...evs.map((e, i) => eventPost(e, { baseUrl, info, social, date: todayJst, dueAt: evSlots[i], hooks })),
    ...reads.map((r, i) => readingPost(r, { social, date: todayJst, dueAt: readSlots[i] })),
  ];
  return plan.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

// shortText: Buffer が長い投稿を受け付けなかったとき(X の Premium を認識していない等)に、代わりに送る280字の文面
function readingPost(r, { social, date, dueAt }) {
  const f = r.formats?.[chooseFormat(social, date, dueAt)] ?? r.formats?.short ?? r;
  return { id: r.id, type: "reading", style: r.style, link: f.link, long: f.long, format: f.format ?? "short", dueAt, text: f.text, shortText: r.shortText };
}

// 開催のお知らせは、Premium の間は短くしない(日時・会場・料金を伝えるため)。長い枠では神楽の紹介まで、ほかは公式の説明・会場・料金まで
// 書き出しの1行(data/social-hooks.json)は、開催のお知らせにも使える(週次の分析が、開催のIDで書く。2026-12-03 から)。style は event-hook
function eventPost(e, { baseUrl, info, social, date, dueAt, hooks = {} }) {
  const hook = validHook(hooks?.[e.id]) ? hooks[e.id].trim() : "";
  const shortText = composeText(e, baseUrl, { hook });
  const format = premiumOn(social, date) ? (chooseFormat(social, date, dueAt) === "long" ? "long" : "medium") : "short";
  const text = format === "short" ? shortText : composeText(e, baseUrl, { long: true, info, format, hook });
  return { id: e.id, type: "event", style: hook ? "event-hook" : "event", link: true, long: text !== shortText, format: text !== shortText ? format : "short", dueAt, text, shortText };
}

/**
 * 予約済みの投稿を、今の作り方で作り直す(Premium の切り替え・書き出しの追加・開催の情報の更新を、予約済みの分にも反映するため)。
 * 見つからない(開催が取り下げられた・読み物が消えた)ときは null
 */
export function composeById({ id, date, dueAt = "", events, info, baseUrl, social = {}, hooks = {} }) {
  const long = premiumOn(social, date);
  if (id.startsWith("r:")) {
    const c = readingCandidates(info, baseUrl, date, hooks, { long, events }).find((x) => x.id === id);
    return c ? readingPost(c, { social, date, dueAt }) : null;
  }
  const e = (events ?? []).find((x) => x.id === id && x.status === "published");
  return e ? eventPost(e, { baseUrl, info, social, date, dueAt, hooks }) : null;
}

const visible = (s) => { let v = ""; for (const ch of s) { if (weightedLength(v + ch) > LIMIT) break; v += ch; } return v; };
/**
 * 投稿の形の点検(予約の前に post-social が、試運転では文面と一緒に出す)。返り値は、直すところの一覧(空なら問題なし)。
 * note の記事の点検(scripts/note-body.mjs)と同じ考え方で、量ではなく形を見る
 */
export function checkPost(p) {
  const t = p?.text ?? "";
  const out = [];
  const max = p?.long ? LONG_LIMIT : LIMIT;
  if (weightedLength(t) > max) out.push(`長さが上限(${max})を超えています`);
  if (weightedLength(p?.shortText ?? t) > LIMIT) out.push("280字の文面が、280を超えています");
  const v = visible(t);
  if (p?.type === "event" && !/https:\/\/\S+\/events\//.test(v)) out.push("開催のお知らせのURLが、見える部分(最初の280)に入っていません");
  if (p?.type === "event" && !/\d+\/\d+\([日月火水木金土]\)/.test(v)) out.push("日付が、見える部分に入っていません");
  if (p?.type === "reading" && !/【[^】]+】/.test(v)) out.push("【見出し】が、見える部分に入っていません");
  if (p?.type === "reading" && p.link === false && /https?:\/\//.test(t)) out.push("URLなしの読み物に、URLが入っています");
  if (/undefined|null|NaN|\[object/.test(t)) out.push("値の抜け(undefined など)があります");
  if (/\n{3,}/.test(t)) out.push("空行が2つ以上続いています");
  if (/[)）]\s*[(（]/.test(t.split("\n").find((l) => l.startsWith("【")) ?? "")) out.push("見出しの括弧が続いています");
  if ((t.match(/確認ください/g) ?? []).length > 1) out.push("確認のお願いが重なっています");
  if (/^▼[^\n]*\n(\n|#|$)/m.test(t)) out.push("中身のない ▼ の節があります");
  const tags = t.trim().split("\n").at(-1).match(/#\S+/g) ?? [];
  if (!tags.includes("#神楽")) out.push("最後の行に #神楽 がありません");
  if (tags.length > 2) out.push("ハッシュタグは2個まで");
  if (/[ 　]$/m.test(t)) out.push("行末に空白があります");
  return out;
}

/** 日本時間の日付に n 日足す(YYYY-MM-DD) */
export const addDaysJst = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);

/**
 * 今日の残りの枠と、翌日の枠をまとめて決める(前の晩に翌日分を予約しておけば、
 * GitHub の決まった時刻の起動が数時間遅れても、朝の枠が飛ばない)。
 * 1日目に選んだ投稿は、2日目を選ぶときに「予約済み」として扱う(同じ読み物・開催を重ねない)。
 * 各投稿の date は、出る日(日本時間)。
 */
export function planDays({ days = 2, todayJst, posted, ...rest }) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const day = addDaysJst(todayJst, i);
    const plan = planDay({ ...rest, todayJst: day, posted: [...posted, ...out] }).map((p) => ({ ...p, date: day }));
    out.push(...plan);
  }
  return out;
}
