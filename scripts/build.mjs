import { almanac, guideActions, icon, searchBar } from "./lib/discovery.mjs";
import { createTripSearch, renderTripOptions, travelArea } from "./lib/trip-search.mjs";
import { socialEvidenceErrors, isSocialEvent, socialDuplicate, SOCIAL_LABELS, socialPlatform } from './lib/social-evidence.mjs';
import { sameEvent } from './lib/collect-core.mjs';
import { cookieControls } from './lib/cookie-controls.mjs';
import { calendarNotice } from './lib/calendar-notice.mjs';
import { eventFeeSchema } from './lib/event-fee-schema.mjs';
import { regularEventsLd, performerOf, performerLd } from './lib/event-ld.mjs';
import { upcomingSummary, upcomingSummaryDescription } from './lib/upcoming-summary.mjs';
import { reservationLabel } from './lib/reservation.mjs';
import { shortFee } from './lib/fee-label.mjs';
import { flow as flowFig } from './lib/figures.mjs';
import { glossHtml } from './lib/glossary.mjs';
import { isKaguraKaikanMonthly, kaguraKaikanTitle, kaguraKaikanDesc } from './lib/kagura-kaikan-seo.mjs';
import { nextEdition, keepPastIndexed, recentPast, editionKey } from './lib/past-events.mjs';
// 静的サイト生成: data/events.json + data/regular.json + config.json -> dist/
// 2026-10-21: event-handoff smoke marker (comment only; no functional or output change).
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { cspFor, FRAME_BUSTER } from "./lib/csp.mjs";
import { submitForm, contactForm, formScript, formReady } from "./lib/form.mjs";
import { privacyHtml, privacyUpdated, disclaimerHtml, termsHtml } from "./lib/policy.mjs";
import { guideHtml, CHECKED as GUIDE_CHECKED } from "./lib/guide.mjs";
import { englishPages, CHECKED as EN_CHECKED, UPDATED as EN_UPDATED, enStylePath, KAGURA_EN } from "./lib/english.mjs";
import { historyPages, historyReader, ERAS as HISTORY_ERAS, CHECKED as HISTORY_CHECKED } from "./lib/history.mjs";
import { organizersHtml } from "./lib/organizers.mjs";
import { sponsorHtml, sponsorArticleSampleHtml, SAMPLE_SPONSOR, SPONSOR_CSS } from "./lib/sponsor.mjs";
import { sponsorErrors, activeSponsors, sponsorSlot, sponsorCoverage, listSponsorTile } from "./lib/sponsor-slots.mjs";
import { mediaStatsErrors, statsFresh } from "./lib/media-stats.mjs";
import { REGIONS, regionOf, PREFECTURES } from "./lib/util.mjs";
import { followUrl } from "./lib/line-digest.mjs";
import { validKey as validIndexNowKey } from "./lib/indexnow.mjs";
import { pngToIco } from "./lib/ico.mjs";
import { weekendRange, rangeLabel, mdLabel, regularOn, isDaily, addDays, holidayName, regularStatus, regularNextDates, regularNominalDate, PAUSE_DAYS, titleYears } from "./lib/dates.mjs";
import { VC, vcEnabled } from "./lib/valuecommerce.mjs";
import { stayBannersHtml, expBannersHtml } from "./lib/stay-banners.mjs";
import { sideRailHtml, railPage, prStripHtml, stripIdsFor, STRIP_EVERY, RAIL_BANNERS, INLIST_THEMES, inlistTheme, selfBannerHtml } from "./lib/side-rail.mjs";
import { inlistLead, inlistCount } from "./lib/inlist-pr.mjs";
import { phraseParts, topicGroups, phrasesHtml } from "./lib/phrases.mjs";
import { overnightKagura } from "./lib/overnight.mjs";
import { loadHotels, hotelCardsHtml } from "./lib/nearby-hotels.mjs";
import { createMoreOfferIndex, learnBlock, furusatoBlock, furusatoNationalBlock } from "./lib/more-offers.mjs";
import { questions, features, traditions, quizEngine, QUIZ_CHECKED, evidenceWeight, evidenceText } from './lib/quiz.mjs';
import { loadPrograms, programBody, programLink, programPath, PROGRAM_CSS } from "./lib/program.mjs";
import { CHECKED as PLANNING_CHECKED, offersFor, offerCards, experienceDirectory, planningLinks, rentalSearch, transportSection, rentalStripItems } from './lib/visitor-planning.mjs';

// テスト用の切り替え: EVENTS_FILE / REGULAR_FILE(データ)/ OUT_DIR(出力先)/ BUILD_NOW(日本時間の現在 "YYYY-MM-DDTHH:mm")
const OUT = process.env.OUT_DIR ?? "dist";
const EVENTS_FILE = process.env.EVENTS_FILE ?? "data/events.json";
const REGULAR_FILE = process.env.REGULAR_FILE ?? "data/regular.json";
const readJson = (p) => JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
const cfg = readJson("config.json");
const visitorPlanning = readJson(process.env.VISITOR_PLANNING_FILE ?? 'data/visitor-planning.json');
const moreOffersData = readJson(process.env.MORE_OFFERS_FILE ?? 'data/more-offers.json'); // 本・グッズ・ふるさと納税(本人発行のリンクだけ)
if(process.env.TEST_PLANNING_OFF === '1') visitorPlanning.categories = {}; // テストの無広告基準は本番の広告設定から独立させる。
if (process.env.TEST_ADS_OFF) cfg.adsense = { client: "", slotList: "", slotDetail: "" }; // テスト用(広告未設定の状態から確かめる)
if (process.env.TEST_ADSENSE) cfg.adsense.client = process.env.TEST_ADSENSE;
if (process.env.TEST_FORM_OFF) cfg.form = { endpoint: "", accessKey: "", providerName: "" }, cfg.operator = { ...cfg.operator, contact: process.env.TEST_CONTACT ?? "" }; // テスト: 送信先が未設定の状態
if (process.env.TEST_FORM_ENDPOINT) cfg.form ={ ...cfg.form, endpoint: process.env.TEST_FORM_ENDPOINT, providerName: process.env.TEST_FORM_PROVIDER ?? cfg.form?.providerName };
if (process.env.TEST_AUTOPUBLISH) cfg.collect = { ...cfg.collect, autoPublish: process.env.TEST_AUTOPUBLISH === "1" };
if (process.env.TEST_GA != null) cfg.analyticsId = process.env.TEST_GA; // テスト用(空文字で無効)
if (process.env.TEST_CB != null) cfg.cookiebotId = process.env.TEST_CB; // テスト用(空文字で無効)
if (process.env.TEST_LINE != null) cfg.line = { ...cfg.line, basicId: process.env.TEST_LINE }; // テスト用(LINEの友だち追加の入口)
if (process.env.TEST_GOATCOUNTER != null) cfg.goatcounter = process.env.TEST_GOATCOUNTER; // テスト用(空文字で無効)
// アクセス解析 GoatCounter(Cookie を使わない)。コードは英小文字・数字・ハイフン(https://<コード>.goatcounter.com)
if (cfg.goatcounter && !/^[a-z0-9-]+$/.test(cfg.goatcounter)) { console.error("config.json の goatcounter は、英小文字・数字・ハイフンのコードにしてください"); process.exit(1); }
// Temporary pause: omit the loader even when Cookiebot is unavailable.
// Keep configuration/disclosures; resume only after consent handling is verified.
const GOATCOUNTER = "";
if (process.env.TEST_AFF_OFF) cfg.affiliate = { rakutenAffiliateId: "", valueCommerceSid: "", jalanPid: "", jalanActivityPid: "", amazonTag: "" }; // テスト用(アフィリエイト未設定の状態から確かめる)
if (process.env.TEST_AFFILIATE) cfg.affiliate = { ...cfg.affiliate, amazonTag: process.env.TEST_AFFILIATE };
if (process.env.TEST_AFF_TRAVEL) cfg.affiliate = { ...cfg.affiliate, rakutenAffiliateId: "test.rakuten", valueCommerceSid: VC.sid, jalanPid: VC.stay }; // テスト用(宿のアフィリエイト)
const SPONSORS_FILE = process.env.SPONSORS_FILE ?? "data/sponsors.json"; // 協賛枠(PR)。MON-2。契約が決まったものだけを登録する
const sponsorsData = existsSync(SPONSORS_FILE) ? readJson(SPONSORS_FILE) : [];
const MEDIA_STATS_FILE = process.env.MEDIA_STATS_FILE ?? "data/media-stats.json"; // 協賛のページに載せるアクセスの概数。node scripts/media-stats.mjs が作る
const mediaStats = existsSync(MEDIA_STATS_FILE) ? readJson(MEDIA_STATS_FILE) : null;
const eventRecords = readJson(EVENTS_FILE);
const rawEvents = eventRecords.filter((e) => e.status === "published");
const rawRegular = (existsSync(REGULAR_FILE) ? readJson(REGULAR_FILE) : []).filter((r) => r.status === "published");

// ---------- 入力データの検査: 壊れたデータは公開せず、ビルドを止める ----------
const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const HTTP_URL = /^https?:\/\/[^\s"'<>]+$/; // javascript: などのURLを、リンクに載せない
const errs = [];
function validateCommon(rows, ids) {
  for (const e of rows) {
    const w = `[${e.id ?? "id なし"}]`;
    if (!/^[A-Za-z0-9_-]+$/.test(e.id ?? "")) errs.push(`${w} id は英数字・ハイフン・アンダースコアのみ`);
    if (ids.has(e.id)) errs.push(`${w} id が重複しています`);
    ids.add(e.id);
    errs.push(...socialEvidenceErrors(e).map(reason => `${w} ${reason}`));
    if (!e.name) errs.push(`${w} name が空です`);
    if (!e.prefecture) errs.push(`${w} prefecture が空です`);
    if (e.url && !HTTP_URL.test(e.url)) errs.push(`${w} url は http(s):// で始まる安全なURLにしてください(現在: ${e.url})`);
    if ((e.lat != null) !== (e.lng != null) || (e.lat != null && (!(e.lat >= 20 && e.lat <= 46) || !(e.lng >= 122 && e.lng <= 154)))) errs.push(`${w} lat/lng が不正、または日本の範囲外です`);
  }
}
{
  validateCommon(rawEvents, new Set());
  for (const e of rawEvents) {
    const w = `[${e.id}]`;
    if (!DT.test(e.start ?? "")) errs.push(`${w} start は YYYY-MM-DDTHH:mm 形式にしてください(現在: ${e.start})`);
    if (e.end && !DT.test(e.end)) errs.push(`${w} end の形式が不正です`);
    if (e.end && e.end < e.start) errs.push(`${w} end が start より前です`);
    // dateBasis "annual": 公式の「毎年◯月◯日」と直近の開催の実績から載せた日付(その年の発表はまだ)。時刻は決めつけない
    if (e.dateBasis != null && e.dateBasis !== "annual") errs.push(`${w} dateBasis は "annual" だけです(現在: ${e.dateBasis})`);
    if (e.dateBasis === "annual" && !e.timeUnknown) errs.push(`${w} 例年の日程(dateBasis: annual)は timeUnknown: true にしてください`);
  }
  for (const [i, e] of rawEvents.entries()) {
    if (isSocialEvent(e) && rawEvents.some((other, j) => i !== j && (sameEvent(e, other) || socialDuplicate(e, other)))) errs.push(`[${e.id}] SNS: 同一公演の重複候補があります`);
  }
  validateCommon(rawRegular, new Set());
  for (const r of rawRegular) {
    if (!r.schedule) errs.push(`[${r.id}] schedule(いつ開催されるか)が空です`);
    if (r.until && !/^\d{4}-\d{2}-\d{2}$/.test(r.until)) errs.push(`[${r.id}] until は YYYY-MM-DD 形式にしてください`);
    // 公演日の計算に使う(今週末・今月のページ)。schedule の文章と、食い違わないように
    const ints = (v, lo, hi) => Array.isArray(v) && v.length > 0 && v.every((n) => Number.isInteger(n) && n >= lo && n <= hi);
    if (r.weekdays != null && !ints(r.weekdays, 0, 6)) errs.push(`[${r.id}] weekdays は、曜日の番号(0=日曜〜6=土曜)の配列にしてください`);
    if (r.months != null && !ints(r.months, 1, 12)) errs.push(`[${r.id}] months は、月(1〜12)の配列にしてください`);
    if (r.nth != null && !ints(r.nth, 1, 5)) errs.push(`[${r.id}] nth は、その月の何回目の曜日か(1〜5)の配列にしてください`);
    if (r.program != null && !(Array.isArray(r.program) && r.program.length && r.program.every((p) => /^\d{4}-\d{2}-\d{2}$/.test(p?.date ?? "") && typeof p.troupe === "string" && p.troupe))) errs.push(`[${r.id}] program は [{ date: "YYYY-MM-DD", time, troupe, hall }] の配列にしてください`);
    if (r.closedDates != null && !(Array.isArray(r.closedDates) && r.closedDates.every((d) => /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d)))) errs.push(`[${r.id}] closedDates は "MM-DD" の配列にしてください`);
  }
  errs.push(...sponsorErrors(sponsorsData));
  errs.push(...mediaStatsErrors(mediaStats));
  if (errs.length) { console.error("データエラー:\n" + errs.map((x) => "  " + x).join("\n")); process.exit(1); }
}

// ---------- 日付: すべて「日本時間の文字列」として扱う(ビルドを行うサーバーの時区に依存させない) ----------
const nowJst = process.env.BUILD_NOW ?? new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16);
const asMs = (s) => Date.parse(`${s}:00Z`);
const isUpcoming = (e) => {
  if (e.timeUnknown) return (e.end || e.start).slice(0, 10) >= nowJst.slice(0, 10);
  // 一覧の掲載期限だけの計算。最終回より前に消さず、推定終了を公演データには加えない。
  const lastStart = e.sessions?.length ? `${e.start.slice(0, 10)}T${e.sessions.map((s) => s.slice(0, 5)).sort().at(-1)}` : e.start;
  const endMs = e.end ? asMs(e.end) : asMs(lastStart) + 3 * 3600e3; // 終了時刻なしは最終開始から3時間を開催中とみなす
  return endMs >= asMs(nowJst);
};
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const WD = ["日", "月", "火", "水", "木", "金", "土"];
const parts = (s) => { const [y, mo, d, h, mi] = s.split(/[-T:]/).map(Number); return { y, mo, d, h, mi, wd: new Date(Date.UTC(y, mo - 1, d)).getUTCDay() }; };
// 画面に出す時刻は「8:45」(先頭の0を取る)。データ・カレンダー登録・構造化データの値は変えない
const hm = (t) => String(t).replace(/(^|[^\d])0(\d:\d\d)/g, "$1$2");
const fmt = (s) => { const p = parts(s); return `${p.y}年${p.mo}月${p.d}日 ${pad(p.h)}:${pad(p.mi)}`; };
// 「11月15日(日)」(年なし)。開催ページの日時は「2026年11月15日(日) 13:00〜15:00」
const mdw = (s) => { const p = parts(`${s}T00:00`); return `${p.mo}月${p.d}日(${WD[p.wd]})`; };
const dayLabel = (s, withYear = true) => { const p = parts(`${s}T00:00`); return `${withYear ? `${p.y}年` : ""}${p.mo}月${p.d}日(${WD[p.wd]})`; };
const whenOf = (e) => {
  const sd = e.start.slice(0, 10), ed = e.end?.slice(0, 10);
  const endDay = ed && ed !== sd ? dayLabel(ed, ed.slice(0, 4) !== sd.slice(0, 4)) : "";
  if (e.timeUnknown) return `${dayLabel(sd)}${endDay ? `〜${endDay}` : ""} ${TIME_UNKNOWN}`;
  if (e.sessions?.length) return `${dayLabel(sd)} ${hm(e.sessions.join("、"))}(1日${e.sessions.length}回)`;
  return `${dayLabel(sd)} ${hm(e.start.slice(11, 16))}〜${e.end ? (endDay ? `${endDay} ${hm(e.end.slice(11, 16))}` : hm(e.end.slice(11, 16))) : ""}${e.endEstimated ? "(終演予定)" : ""}`;
};
// 日付と曜日・時刻の範囲を、行の途中で割らない(文字は変えず、改行しない組にするだけ。エスケープ済みの文に使う)
const NOWRAP_RE = /\d{4}年\d{1,2}月\d{1,2}日(?:\([日月火水木金土]\))?|\d{1,2}月\d{1,2}日(?:\([日月火水木金土]\))?(?:〜\d{1,2}日)?|\d{1,2}:\d{2}(?:〜(?:\d{1,2}:\d{2})?)?/g;
const nobr = (html) => String(html).replace(NOWRAP_RE, (m) => `<span class="nw">${m}</span>`);
// 文の区切り(。)で分ける。かっこの中の「。」では分けない(「(約230名分。公演日の…)」のような補足を、途中で切らない)
const sentencesOf = (s) => {
  const out = []; let cur = "", depth = 0;
  for (const ch of String(s ?? "")) {
    if (ch === "(" || ch === "（") depth++;
    if (ch === ")" || ch === "）") depth = Math.max(0, depth - 1);
    cur += ch;
    if (ch === "。" && depth === 0) { out.push(cur); cur = ""; }
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
};
// 改行の位置(2026-11-15 運営者の依頼。同日に言い直しがあった): 行の右端で折り返すとき、言葉の途中では切らず、その手前の句読点か
// 「てにをは」の切れ目(文節の切れ目)で折り返す。句読点のたびに、かならず改行するわけではない。話題が変わるところでは、改行する。
// 文節の切れ目に <wbr>(折り返してよい印)を入れ、.bw(字と字のあいだでは折り返さない)で包む。文字は1字も変えない。
// 分け方は scripts/lib/phrases.mjs。データの文(公演の説明など)は下の cl()・topicLines()、タグの入った文(ガイド・歴史のページ)は phrasesHtml() を通す
// 電話番号は、番号の途中で改行しない(「0536-76-」「0509」のように割れると読みにくい)
const PHONE_RE = /0\d{1,4}-\d{1,4}-\d{3,4}/g;
const clText = (x) => esc(x).replace(PHONE_RE, (m) => `<span class="nw">${m}</span>`);
/** 文に、折り返してよい印(文節の切れ目)を入れて返す(エスケープ込み)。切れ目のない短い文は、そのまま */
const cl = (s) => { const parts = phraseParts(s); return parts.length < 2 ? clText(s) : `<span class="bw">${parts.map(clText).join("<wbr>")}</span>`; };
/** 話題が変わるところで行を分けて返す(公演の説明・この開催のポイント)。話題が1つなら、cl() と同じ */
const topicLines = (s) => { const groups = topicGroups(s); return groups.length < 2 ? cl(s) : groups.map((g) => `<span class="tline">${cl(g)}</span>`).join(""); };
// 要点の表の値: 2文以上あるときは、文ごとに行を分けて出す(料金の区分や受付の方法が、ひとかたまりの長文にならないように)。文言は変えない
const cellLines = (v) => { const xs = sentencesOf(v); return xs.length > 1 ? xs.map((t) => `<span class="line">${cl(t)}</span>`).join("") : cl(v); };
// 定期公演の「公演日時」: 主な上演を1行目に、かっこ内(開場・受付など)と2文目(ほかの上演日)は小さく別の行に
const scheduleCell = (s) => sentencesOf(s).map((x) => x.replace(/。$/, "")).map((part, i) => {
  const m = i ? null : part.match(/^(.+?)[(（](.+)[)）]$/);
  return i ? `<small class="sched-more">${nobr(esc(part))}</small>` : `<span class="sched-main">${nobr(esc(m ? m[1] : part))}</span>${m ? `<small class="sched-more">${nobr(esc(m[2]))}</small>` : ""}`;
}).join("");
const jpDate = (s) => { const [y, m, d] = s.split("-").map(Number); return `${y}年${m}月${d}日`; };
// 料金のかっこは、半角の ( ) にそろえる(データの多く(100件ほど)と同じ。全角の（）が数件まじって、一覧の見た目がそろわなかった。2026-12-20)
const HALF_PARENS = ["name", "venue", "fee"];
const halfParens = (x) => { const out = { ...x }; for (const k of HALF_PARENS) if (typeof x[k] === "string") out[k] = x[k].replace(/（/g, "(").replace(/）/g, ")"); return out; };
const events = rawEvents.map(halfParens).sort((a, b) => a.start.localeCompare(b.start));
const upcoming = events.filter(isUpcoming);
const regular = rawRegular.map(halfParens).filter((r) => !r.until || r.until >= nowJst.slice(0, 10));
const KAGURA_INFO_FILE = process.env.KAGURA_INFO_FILE ?? "data/kagura-info.json"; // テストで差し替えられる
const kaguraInfo = existsSync(KAGURA_INFO_FILE) ? readJson(KAGURA_INFO_FILE) : {};
// 英語ページの訳(種類の解説・定期公演)。日本語の本文が書き換わったら、週次の振り返りが「訳が古い」と知らせる(scripts/lib/english-data.mjs)
const KAGURA_INFO_EN_FILE = process.env.KAGURA_INFO_EN_FILE ?? "data/kagura-info-en.json";
const kaguraInfoEn = existsSync(KAGURA_INFO_EN_FILE) ? readJson(KAGURA_INFO_EN_FILE) : {};
const regularEn = existsSync("data/regular-en.json") ? readJson("data/regular-en.json") : {};
const prefInfo = existsSync("data/pref-info.json") ? readJson("data/pref-info.json") : {};
// 神楽の呼び名の扱い(data/kagura-names.json。2026-11-26 神楽の関係者からの指摘を受けて):
//  prefOnly … 系統を確かめられていない開催につける、県単位の呼び名(「広島県の神楽」)。種類のページは作らず、リンクは県のページへ
//  moved    … やめた種類のページ(「広島神楽」「安芸高田神楽」)。古い URL に、新しいページへ案内する転送のページを置く
const KAGURA_NAMES_FILE = process.env.KAGURA_NAMES_FILE ?? "data/kagura-names.json"; // テストで差し替えられる
const kaguraNames = existsSync(KAGURA_NAMES_FILE) ? readJson(KAGURA_NAMES_FILE) : {};
const prefOnly = kaguraNames.prefOnly ?? {};
// 開催・定期公演のページの種類の札: 系統を確かめられていないものは「広島県の神楽」とだけ書く(「系統は未確認」は出さない。2026-12-07 運営者の依頼)。複数の系統が出る公演は kaguraNote を添える
const kindLabel = (x) => (prefOnly[x.kagura] && x.kaguraNote ? `${x.kagura}(${x.kaguraNote})` : x.kagura);
// 出典リンクの一覧(外部リンクは、新しいタブで開き、推薦しない旨の rel を付ける)
// 4件以上あるときは、たたんで1件ずつの行にする(「A / B / C / …」と1段落に10件も並ぶと、どこまでが1件か分かりにくい。2026-11-24)
const refLink = (r) => `<a href="${esc(r.url)}" rel="noopener noreferrer" target="_blank">${esc(r.name)}</a>`;
const refList = (refs = []) => !refs.length ? "" : refs.length <= 3 ? `<p class="meta">参考: ${refs.map(refLink).join(" / ")}</p>` : `<details class="refs"><summary>参考にした資料(${refs.length}件)</summary><ul>${refs.map((r) => `<li>${refLink(r)}</li>`).join("")}</ul></details>`;
// 神楽の種類ページ(2026-11-15 運営者の依頼): 「〇〇とは」の概要(3行ほど)の下に、
// 歴史・特徴・主な演目・観賞のコツ・開催予定を、この順に折り畳みで並べる。開催予定だけ最初から開く。
// どの種類も(これから足す種類も)同じ並び。データのない欄は「情報がありません。」
const KAGURA_SECTIONS = [["history", "歴史"], ["features", "特徴"], ["programs", "主な演目"], ["viewing", "観賞のコツ"]];
const NO_INFO = `<p class="meta no-info">情報がありません。</p>`;
const kaguraBody = (f, info) => {
  const v = info?.[f];
  if (!v?.length) return NO_INFO;
  if (f === "history") return v.map((t) => `<p>${cl(t)}</p>`).join("");
  if (f === "programs") return `<dl>${v.map((x) => `<dt>${esc(x.name)}</dt><dd>${cl(x.text)}</dd>`).join("")}</dl>`;
  return `<ul>${v.map((t) => `<li>${cl(t)}</li>`).join("")}</ul>`;
};
const kfold = (f, label, body, open = false) => `<details class="kfold" id="k-${f}"${open ? " open" : ""}><summary><h2>${esc(label)}</h2></summary><div class="kfold-body${open ? "" : " detail"}">${body}</div></details>`;
// 追加の欄(info.sections。例: 芸北神楽のページの「安芸高田市の神楽」): 「観賞のコツ」の後、開催予定の前に、同じ折り畳みで並べる
const supplement = (title, body) => body ? `<details class="supplement"><summary>${esc(title)}</summary>${body}</details>` : "";
const extraFolds = (info) => (info?.sections ?? []).map((x) => kfold(x.id, x.title, (x.paras ?? []).map((t) => `<p>${cl(t)}</p>`).join(""))).join("");
// 解説の確認日と、誤りの指摘の窓口(解説のある種類だけ。2026-11-26 神楽の関係者からの指摘を受けて)
const infoNote = (info) => (info?.intro ? `<p class="meta info-note">${info.checked ? `解説の確認日: ${esc(jpDate(info.checked))}。` : ""}資料の選び方は<a href="/editorial-policy.html">解説の編集方針</a>に書いています。誤りにお気づきの方は、<a href="/contact.html">お問い合わせフォーム</a>からお知らせください。</p>` : "");
const kaguraFolds = (k, info, schedule) => `<section class="kagura-folds" aria-label="${esc(k)}のくわしい情報">${KAGURA_SECTIONS.map(([f, t]) => kfold(f, t, kaguraBody(f, info))).join("")}${extraFolds(info)}${kfold("schedule", "開催予定", schedule || NO_INFO, true)}</section>${refList(info?.refs)}${infoNote(info)}`;
// 開催ごとの編集部の解説(data/event-notes.json)。公式情報から調べた事実だけを、出典つきで載せる
const eventNotes = existsSync("data/event-notes.json") ? readJson("data/event-notes.json") : [];
const noteBlock = (e) => {
  const n = eventNotes.find((x) => x.ids.includes(e.id));
  if (!n) return "";
  const local = n.local?.[e.id];
  return `<section class="detail note"><h2>この開催のポイント</h2>${[...(n.paras ?? []), ...(local ? [local] : [])].map((t) => `<p>${topicLines(t)}</p>`).join("")}<ul>${n.points.map((t) => `<li>${topicLines(t)}</li>`).join("")}</ul>${refList(n.refs)}</section>`;
};
// 地区ごとの日程の表(seo.districtTable。花祭など、町の地区ごとに日が決まる神楽。SEO-20261208-1、2026-12-19)。
// 今季(7月〜翌6月。これからの開催がある季、なければ今日の季)の開催を、町ごと・日付順に。済んだ地区も残し、休止の地区は公式に書かれたものだけ(paused)。
// 載せるのは events.json の開催(公式で確かめたもの)だけ。季の年は、題・説明文の {season} にも使う
const seasonOf = (d) => (+d.slice(5, 7) >= 7 ? +d.slice(0, 4) : +d.slice(0, 4) - 1);
const seasonYear = (all, list) => seasonOf((list[0] ?? all.find((e) => e.start.slice(0, 10) >= today))?.start.slice(0, 10) ?? today);
const seasonLabel = (y) => `${y}〜${y + 1}`;
const districtTableHtml = (k, info, all, list) => {
  const t = info?.seo?.districtTable, towns = info?.seo?.towns ?? [];
  if (!t) return "";
  const y = seasonYear(all, list), xs = all.filter((e) => seasonOf(e.start.slice(0, 10)) === y && towns.includes(townOf(e.city ?? ""))).sort((a, b) => a.start.localeCompare(b.start));
  if (!xs.length) return "";
  const day = (d, withYear) => `${withYear ? `${d.slice(0, 4)}年` : ""}${mdw(d)}`;
  const when = (e) => {
    const a = e.start.slice(0, 10), b = e.end?.slice(0, 10), ty = (d) => +d.slice(0, 4) !== y;
    const st = e.timeUnknown ? "" : ` ${e.start.slice(11, 16)}`;
    if (!b || b === a) return `${day(a, ty(a))}${st}${e.end && !e.timeUnknown ? `〜${e.end.slice(11, 16)}` : ""}`;
    return `${day(a, ty(a))}${st}〜${b.slice(0, 7) === a.slice(0, 7) ? `${+b.slice(8, 10)}日(${WD[new Date(b + "T00:00:00Z").getUTCDay()]})` : day(b, ty(b) && !ty(a))}${e.timeUnknown ? "" : ` ${e.end.slice(11, 16)}`}`;
  };
  const rows = towns.map((town) => {
    const mine = xs.filter((e) => townOf(e.city ?? "") === town), paused = (t.paused ?? []).filter((p) => p.town === town);
    if (!mine.length && !paused.length) return "";
    const tr = mine.map((e) => {
      const done = !isUpcoming(e);
      return `<tr${done ? ' class="dt-done"' : ""}><td>${esc(districtOf(e, town) || e.name)}</td><td>${nobr(esc(when(e)))}</td><td>${esc(e.venue ?? "")}</td><td>${done ? "済み" : `<a href="/events/${esc(e.id)}.html">これから</a>`}</td></tr>`;
    }).join("") + paused.map((p) => `<tr class="dt-done"><td>${esc(p.district)}</td><td colspan="2">今季は休止</td><td>—</td></tr>`).join("");
    return `<tbody><tr><th scope="rowgroup" colspan="4">${esc(town)}</th></tr>${tr}</tbody>`;
  }).join("");
  const src = (t.sources ?? []).map((x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a>`).join("・");
  return `<section class="program district-schedule" aria-labelledby="k-districts"><h2 id="k-districts">${esc(k)}の日程 ${esc(seasonLabel(y))}(地区ごと)</h2>${t.lead ? `<p>${cl(t.lead)}</p>` : ""}<div class="tablewrap"><table class="program-table"><thead><tr><th scope="col">地区</th><th scope="col">日時</th><th scope="col">会場</th><th scope="col">状況</th></tr></thead>${rows}</table></div>${src ? `<p class="meta">出典: ${src}${t.checked ? `(${esc(jpDate(t.checked))}確認)` : ""}</p>` : ""}</section>`;
};
// 都道府県ページの解説
const SEO = cfg.seo ?? {};
// 検索結果の説明文は、全角で80〜120字くらいが、読まれやすい長さ。長すぎるものは、文の切れ目で切る
const clip = (s, n = 118) => { s = String(s).replace(/\s+/g, " ").trim(); if (s.length <= n) return s; const cut = s.slice(0, n); const i = cut.lastIndexOf("。"); return (i > n * 0.5 ? cut.slice(0, i + 1) : cut.slice(0, n - 1) + "…"); };
// 説明文が短い(80字未満)と、検索結果で中身が伝わりにくい(Bing も「短すぎる」と指摘する)。
// 足りないときは、ページの中身を表す文を順に足す。長くなりすぎる文は足さない(clip が文の切れ目で切る)
const DESC_MIN = 80;
const fillDesc = (s, extras = []) => {
  let out = clip(s);
  for (const x of extras) {
    if (out.length >= DESC_MIN) break;
    if (!x) continue;
    const next = clip(out + x);
    if (next.length > out.length) out = next;
  }
  return out;
};
// 情報の少ないイベント・定期公演には、サイトとしての補足を足す
const padDesc = (s, extras = []) => fillDesc(s, ["公式情報へのリンクや地図、カレンダー登録つき。出典と確認日も載せています。", ...extras]);
// 主な開催地(市町村)。説明文の補足に使う
const placesOf = (xs, withPref = false) => [...new Set(xs.map((x) => (withPref ? x.prefecture : "") + (x.city ?? "")).filter(Boolean))].slice(0, 3).join("・");
const ldJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c"); // </script> による構造崩れを防ぐ

// ---------- 収益化 ----------
const a = cfg.affiliate;
// 報酬の出るリンクか(ID が未設定の間は、報酬のない、ふつうのリンクとして動く)。バリューコマースは、サイトID(sid)と、提携先ごとのID(pid)の両方が要る
const vcAllowed = !!cfg.adsense.client; // Existing CSP only; no new hosts or consent bypass.
const rakutenOn = !!a.rakutenAffiliateId, jalanOn = vcEnabled({sid:a.valueCommerceSid,pid:a.jalanPid,allowed:vcAllowed},"stay"), amazonOn = !!a.amazonTag;
const vcRailOn = vcAllowed && a.valueCommerceSid === VC.sid; // PR枠の JTB・日本旅行(発行コードは valuecommerce.mjs に固定)
const experienceAff = { sid: a.valueCommerceSid, pid: a.jalanActivityPid, allowed:vcAllowed }; // 体験は宿と別案件のpid
const hasAffiliate = rakutenOn || jalanOn || amazonOn || !!(experienceAff.sid && experienceAff.pid) || ['supplies','experiences','rental'].some(category=>offersFor(visitorPlanning,category,{guide:true},nowJst.slice(0,10)).length);
const rakuten = (url) => (rakutenOn ? `https://hb.afl.rakuten.co.jp/hgc/${a.rakutenAffiliateId}/?pc=${encodeURIComponent(url)}&m=${encodeURIComponent(url)}` : url);
const amazon = (kw) => `https://www.amazon.co.jp/s?k=${encodeURIComponent(kw)}${amazonOn ? `&tag=${a.amazonTag}` : ""}`;
// 宿の案内に出す地名(会場の市区町村)。
const tripSearch = createTripSearch({
  rows: rakutenOn ? readJson("data/rakuten-stay-issued.json") : [],
  rakutenOn, jalanOn, esc,
});
const showTravel = (e) => (rakutenOn || jalanOn) && e.stayLinks !== false;
// 外部リンク(アフィリエイト)の属性。報酬の出るリンクは sponsored。クリック数は、アクセス解析(GoatCounter)で数える
// スマホなど、両サイドのPR枠が出ない画面向けの帯「旅の手配」(公演ページの、宿・体験の枠のすぐ下。2026-11-15 運営者の依頼)
const prStrip = (x, placement) => prStripHtml({ on: { rakuten: rakutenOn, jalan: jalanOn, jtb: vcRailOn, nta: vcRailOn }, attrs: affAttrs, esc, lead: rentalStripItems(visitorPlanning, x, today, placement, { card: true }), land: true });
// 探すページ(今週末・今月・日付と場所・地図・種類・都道府県)の帯。中身は、そのページの両サイドのPR枠と同じバナー。wide: 本文が広いページか。skip: すぐ上の枠と重なるバナー
const prStripFor = (path, { wide = false, skip = [] } = {}) => prStripHtml({ on: { rakuten: rakutenOn, jalan: jalanOn, jtb: vcRailOn, nta: vcRailOn }, attrs: affAttrs, esc, wide, ids: stripIdsFor(path, { skip }), land: true });
// 一覧の途中にはさむ帯(2026-11-15 運営者の依頼)。k: 何本目か(先頭のバナーをずらす)。広告のバナーは楽天のものだけ。
// 何本目かで中身を分ける(1本目 公演の掲載のご案内・2本目 宿・3本目 協賛のご案内・4本目 体験と行き方・5本目から そのページの帯のバナー。INLIST_THEMES)。
// 先頭(lead)に、直前の5件に当てはまる契約中の協賛を置く(inlist-pr.mjs)。毎日のビルドで、その日の一覧から作り直す
// land: 横長(今週末・今月。同日「公演カードと同じくらいの横長のバナーに」)
const inlistStrip = (path, k, { wide = false, lead = [], tag = `list${k + 1}`, land = false } = {}) => { const t = inlistTheme(path, k); return prStripHtml({ on: { rakuten: rakutenOn, jalan: jalanOn, jtb: vcRailOn, nta: vcRailOn }, attrs: affAttrs, esc, wide, ids: t.ids, inlist: true, rotate: t.rotate, lead, tag, heading: t.h, self: t.self || "", land }); };
// 一覧の1件の、帯の中身を決めるための値(協賛の当てはまり)。page: event か regular
const listItem = (x, day, page) => ({ prefecture: x.prefecture, city: x.city, day: day < today ? today : day, id: x.id, page, x });
const leadOpts = () => ({ sponsorTile: (it) => listSponsorTile(sponsorsNow, it.page, it.x, { esc }) });
// 一覧の並び(entries: [{ html, item }])に、5件ごとに帯をはさむ(あとに続く件があるときだけ。最後の件のあとには入れない)
// stripAfter: 一覧の i 件目(0 から)のあとに入れる帯を返す関数を作る(一覧が見出しで分かれるページ用。都道府県のページなど)。items: 一覧の全件の listItem(並びの順)
const stripAfter = (items, path, opts) => {
  const total = inlistCount(items.length, STRIP_EVERY), o = leadOpts();
  return (i) => {
    if ((i + 1) % STRIP_EVERY !== 0 || i + 1 >= items.length) return "";
    const k = Math.floor(i / STRIP_EVERY), lead = inlistLead(items.slice(i + 1 - STRIP_EVERY, i + 1), k, total, o);
    return inlistStrip(path, k, { ...opts, lead, land: true });
  };
};
const withStrips = (entries, path, opts) => { const after = stripAfter(entries.map((e) => e.item), path, opts); return entries.map(({ html }, i) => html + after(i)).join(""); };
// 今週末・今月の右の列(PCの画面)の、自分たちのバナー2つ(協賛のご案内・公演の掲載のご案内)。宿の枠の下に横並び(2026-11-15 運営者の依頼)。
// スマホなど右の列がない画面では出さない(一覧の途中の帯に出る)
const selfPair = (page) => `<aside class="self-pair" aria-label="神楽めぐりからのご案内">${["sponsor", "organizers"].map((k) => selfBannerHtml(k, "self-pair-b", `pr-self/${page}-${k}`, esc)).join("")}</aside>`;
const affAttrs = (on, name) => `rel="${on ? "sponsored " : ""}noopener" target="_blank" data-goatcounter-click="${esc(name)}" data-goatcounter-title="${esc(name)}"`;
const stayBanners = (id) => stayBannersHtml({ on: { rakuten: rakutenOn, jalan: jalanOn }, id, attrs: affAttrs, esc });
// 今週末・今月のページの宿: 開催がいくつかの県にまたがるため、日付・地域を絞らない宿のバナーだけを出す(提携IDがあるときだけ)
const tripBand = (id, heading) => { const b = stayBanners(id); return b ? `<aside class="aff trip-band" aria-labelledby="${id}-stay-h"><h2 id="${id}-stay-h">${heading}</h2><p class="stay-cond"><span>開催地の近くで探す</span></p>${b}${prNote(true)}</aside>` : ""; };
// 広告の印は、枠ごとに1つ、枠の下に「PR」だけを置く(2026-11-14 運営者の依頼。上の「広告」・リンクの「(広告)」とくり返さない)
const prNote = (on) => (on ? `<span class="pr pr-foot">PR</span><p class="meta annotation">PR: 宿の案内は広告(アフィリエイトリンク)を含みます。</p>` : "");

// 会場の近くの宿(楽天トラベルの施設検索 API。公開のたびに scripts/fetch-hotels.mjs が取る。無い・古いときは出さない)
const HOTELS_FILE = process.env.NEARBY_HOTELS_FILE ?? "data/nearby-hotels.json";
const nearbyHotels = rakutenOn && existsSync(HOTELS_FILE) ? loadHotels(readFileSync(HOTELS_FILE, "utf8"), nowJst) : null;
// 予約先ごとに地域検索を優先。未発行・非対応の予約先だけ総合バナーを補う。
function stayPanel({ id, title, options, before = "", after = "", event = false, travel = true, cities = false, area = "" }) {
  const partners = new Set(options.map(option => option.partner));
  const targeted = renderTripOptions(options, { cities });
  const links = travel ? stayBannersHtml({ on: {
    rakuten: rakutenOn && !partners.has("rakuten"),
    jalan: jalanOn && !partners.has("jalan"),
  }, id, attrs: affAttrs, esc }) : "";
  if (!before && !targeted && !links) return "";
  const hint = links && travel ? `<p class="trip-hint">${area ? esc(area) + "の宿を" : ""}バナーから探す場合は宿泊日と地域を選んでください。</p>` : "";
  return `<aside class="${event ? "stay" : "aff"}" data-aff-box="${event ? "event_stay" : "travel_block"}" aria-labelledby="stay-h"><h2 id="stay-h">${esc(title)}</h2>${before}${targeted}${hint}${links}${after}${prNote(true)}</aside>`;
}

function stayBlock(e) {
  if (!showTravel(e)) return "";
  const night = overnightKagura(e);
  const lead = night ? `<p class="stay-lead">${cl(`${night === "yokagura" ? "夜神楽" : "この神楽"}は、終わりが深夜や翌朝になることがあります。泊まる場合は、終演後にチェックインできるか宿にご確認ください。`)}</p>` : "";
  const hotels = night && nearbyHotels ? hotelCardsHtml(nearbyHotels.byEvent[e.id], { eventId: e.id, fetchedAt: nearbyHotels.fetchedAt, esc, attrs: (n) => affAttrs(true, n) }) : "";
  const options = tripSearch(e, { today });
  return stayPanel({
    id: e.id, event: true, title: night ? "泊まりで観る・会場周辺の宿" : "会場周辺の宿",
    before: lead + hotels, area: travelArea(e),
    options,
    after: `<details class="stay-note"><summary>予約前の確認</summary><p>${esc(travelArea(e))}周辺で宿を探す際は、同じ地名の宿にご注意ください。宿泊日・人数と会場までの距離をご確認ください。</p></details>`,
  });
}

/** 種類・都道府県・定期公演のページの宿の案内(日付なし)。見出しは、会場が決まっていれば「会場周辺の宿」(開催ページと同じ言葉。2026-11-15 の監査で「会場近くの宿」からそろえた)、県・種類のページは「◯◯県の宿」 */
function affiliateBlock(e, { overnight = [], recurring = [] } = {}) {
  if (!showTravel(e) && !amazonOn) return "";
  // 地域の入口では、実際に日程を載せている開催地から2カ所まで案内。県外・休演・掲載終了は除外。
  const travel = showTravel(e) && !(e.id && regPause(e));
  let options = [];
  if (travel && e.id) options = tripSearch(e, { today, regular: true });
  if (travel && !e.id) {
    const byArea = new Map();
    const places = [...overnight.filter(isUpcoming), ...recurring.filter(r => !regPause(r))];
    for (const x of places) {
      if (x.prefecture !== e.prefecture || !x.city || x.stayLinks === false) continue;
      const place = travelArea(x);
      if (byArea.has(place)) continue;
      const [link] = tripSearch(x, { today, regular: true });
      if (link) byArea.set(place, link);
      if (byArea.size === 2) break;
    }
    options = [...byArea.values()];
  }
  const goods = amazonOn ? `<div class="afflist"><a href="${esc(amazon(e.kagura || "神楽"))}" ${affAttrs(true, `aff-amazon/${e.prefecture}`)}><b>神楽の本・グッズ</b><small>Amazon</small></a></div>` : "";
  return stayPanel({
    id: e.id ?? e.prefecture, title: travel ? (e.venue ? "会場周辺の宿" : `${e.prefecture}の宿`) : "神楽の本・グッズ",
    travel, options, cities: !e.id, area: e.id ? travelArea(e) : e.prefecture, before: overnightPicks(overnight) + goods,
  });
}
// 県・種類のページの宿の枠に、泊まりがけになる開催(夜神楽・夜通し。overnightKagura)を近い順に3つまで(ADV-20261124-1)。
// GA4(2026-10-27〜11-23): 宿のバナーは、開催ページの宿の枠(日付の決まった泊まり)ではよく押され、日付のない県・種類のページの枠ではほぼ押されない。
// 押されたのは夜神楽・花祭など泊まりが前提の開催のページ。県・種類のページから、その開催のページ(その日の会場周辺の宿)へ渡す
const overnightPicks = (list) => {
  const picks = list.filter((x) => showTravel(x) && isUpcoming(x) && x.stayLinks !== false && overnightKagura(x)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 3);
  return picks.length ? `<p class="stay-cond"><span>泊まりがけになる開催</span></p><ul class="stay-events">${picks.map((x) => `<li><a href="/events/${x.id}.html"><span class="md">${esc(mdw(x.start.slice(0, 10)))}</span>${esc(x.name)}</a></li>`).join("")}</ul><p class="meta stay-events-note">開催のページで、その日の会場周辺の宿を探せます。</p>` : "";
};
/** 都道府県のページの「◯◯県の体験」。宿の枠のすぐ下に、宿の枠と同じ形で(2026-11-15 運営者の依頼) */
function expBlock(p) {
  const bn = expBannersHtml({ on: { rakuten: rakutenOn, vc: vcEnabled(experienceAff, "activity") }, id: p, attrs: affAttrs, esc });
  return bn ? `<aside class="aff aff-exp"><h2>${esc(p)}の体験</h2>${bn}<span class="pr pr-foot">PR</span></aside>` : "";
}
// 広告が未設定の間は何も出さない(「広告枠」という仮表示を公開サイトに出さない)。確認用に ADS_PLACEHOLDER=1 で枠を表示できる
const adSlot = (slot) =>
  cfg.adsense.client && slot
    ? `<div class="adwrap"><ins class="adsbygoogle" style="display:block" data-ad-client="${cfg.adsense.client}" data-ad-slot="${slot}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`
    : process.env.ADS_PLACEHOLDER ? `<div class="adph">広告枠</div>` : "";

// 地図ライブラリ(バージョン固定 + 改ざん検知 SRI)。defer なので、使う側は DOMContentLoaded で初期化する
const LEAFLET = `<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H" crossorigin="anonymous"><script defer src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH" crossorigin="anonymous"></script>`;

// ---------- 連絡先(メールアドレスは、HTMLにそのまま書かない: 収集ボット対策) ----------
const op = cfg.operator;
// 運営者のメールアドレスは、ページに載せない(分割して埋め込んでも、ページを実行する収集ボットには読まれる)。
// 連絡は、お問い合わせフォームに一本化する。フォームの送信先が未設定の間だけ、フォームが、メール作成の予備に使う(form.mjs)
// 運営者(構造化データ): シンボルを、ロゴとして示す
// sameAs: 運営者が同じ名前で発信している公式のアカウント(X と note。config.json の x.handle・note.urlname)。検索エンジンが「神楽めぐり」をひとつの運営者として結びつけやすくする(SEO-20261124-5)
const ORG_LD = { "@type": "Organization", name: op.name, url: `${cfg.baseUrl}/about.html`, logo: { "@type": "ImageObject", url: `${cfg.baseUrl}/symbol.png`, width: 330, height: 330 }, sameAs: [cfg.x?.handle && `https://x.com/${cfg.x.handle}`, cfg.note?.urlname && `https://note.com/${cfg.note.urlname}`].filter(Boolean) };
const mailLink = () => `<a href="/contact.html">お問い合わせフォーム</a>`;

// ---------- 共通レイアウト ----------
// ---------- 動き(出現・視差・ホバー・導入演出) ----------
// 本文の動きは、全ページ共通の1つだけ: ページを開いたとき、本文全体が1回、静かに現れる(部分ごと・スクロールごとには動かさない)
const SPARKS = 12; // 篝火の火の粉の数。位置・大きさ・速さは、決まった乱数で作る(毎回、同じ出力になる)
let seed = 20261009; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const sparkCss = Array.from({ length: SPARKS }, (_, i) => `.sparks i:nth-child(${i + 1}){--x:${(5 + rnd() * 90).toFixed(1)}%;--s:${(2 + rnd() * 2.2).toFixed(1)}px;--t:${(8 + rnd() * 6).toFixed(1)}s;--d:${(rnd() * 7).toFixed(1)}s;--dx:${Math.round(-40 + rnd() * 80)}px}`).join("\n");
// トップの見出しの背景の情景「月と社」: 満月と月暈、金の縁の霞、山の稜線と鳥居。
// 層(空・霞・地)ごとに、視差の速さを変える。色は CSS(--moon / --fg / --ac2 / --bg)で、昼・夜の配色に合わせる
const MOONSCAPE = `<svg class="ms" viewBox="0 0 300 240" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="msHalo"><stop offset="0" class="ms-s0"/><stop offset=".42" class="ms-s1"/><stop offset="1" class="ms-s2"/></radialGradient>
<linearGradient id="msMist"><stop offset="0" class="ms-m0"/><stop offset=".3" class="ms-m1"/><stop offset=".7" class="ms-m1"/><stop offset="1" class="ms-m0"/></linearGradient>
<linearGradient id="msFar" x2="0" y2="1"><stop offset="0" class="ms-l0"/><stop offset="1" class="ms-l2"/></linearGradient>
<linearGradient id="msNear" x2="0" y2="1"><stop offset="0" class="ms-l1"/><stop offset=".8" class="ms-l2"/></linearGradient>
<radialGradient id="msEdge" cx=".6" cy=".42" r=".62"><stop offset=".55" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
<mask id="msMask"><rect width="300" height="240" fill="url(#msEdge)"/></mask>
</defs>
<g mask="url(#msMask)">
<g class="ms-stars"><circle cx="64" cy="40" r="1"/><circle cx="104" cy="22" r=".8"/><circle cx="252" cy="28" r=".9"/><circle cx="276" cy="62" r=".7"/><circle cx="132" cy="58" r=".7"/><circle cx="40" cy="92" r=".8"/></g>
<g class="ms-sky"><circle class="ms-halo" cx="192" cy="84" r="112"/><circle class="ms-ring" cx="192" cy="84" r="62"/><circle class="ms-moon" cx="192" cy="84" r="42"/></g>
<g class="ms-kasumi"><path class="ms-k ms-k1" d="M110 106C150 99 250 99 300 106 250 112 150 112 110 106Z"/><path class="ms-k ms-k2" d="M0 150C40 144 120 144 176 150 120 155 40 155 0 150Z"/></g>
<g class="ms-land"><path fill="url(#msFar)" d="M0 192C40 180 72 172 106 178S166 156 202 162 256 182 300 170V240H0Z"/>
<path class="ms-torii" d="M88 158q38-6 76 0l-2 5q-36-4.6-72 0zM94 164h64v3H94zM98 175h56v3H98zM124 167h4v8h-4zM102 167h5l1.6 46h-8.2zM145 167h5l1.6 46h-8.2z"/>
<path fill="url(#msNear)" d="M0 214C44 202 92 204 138 210S226 198 300 210V240H0Z"/></g>
</g>
</svg>`;
const sparksHtml =`<div class="sparks" aria-hidden="true">${"<i></i>".repeat(SPARKS)}</div>`;
const lf = (s) => s.replace(/\r\n?/g, "\n");
const motionCss = lf(readFileSync("scripts/motion.css", "utf8")) + "\n" + sparkCss;
const MOTION_JS = lf(readFileSync("scripts/motion.js", "utf8"));
const VT_JS = lf(readFileSync("scripts/vt.js", "utf8"));
const clientJs = (name) => `<script>${lf(readFileSync(`scripts/client/${name}.js`, "utf8")).trim()}</script>`;
const GA4_CONSENT_JS = lf(readFileSync("scripts/client/ga4-consent.js", "utf8")).trim();
// 動きを減らす設定のとき(と、IntersectionObserver がない環境)は、何も付けない = 動きの CSS が、一切、効かない
// 動きを付けないページ(規約・運営者情報など、読むための文書)。js クラスを付けないので、出現・視差などの動きがすべて止まる
const STILL_PAGES = ["/about", "/contact", "/privacy", "/terms", "/disclaimer"]; // 拡張子なし(/about と /about.html の両方で開けるため、.html を外して比べる)
const HEAD_MOTION = `(function(d){var h=d.documentElement,w=window;try{if(!w.IntersectionObserver||(w.matchMedia&&w.matchMedia('(prefers-reduced-motion: reduce)').matches))return;if(${JSON.stringify(STILL_PAGES)}.indexOf(location.pathname.replace(/[.]html$/,""))>=0)return;h.classList.add('js');if(location.pathname==='/'||location.pathname==='/index.html'){if(!sessionStorage.getItem('intro')){h.classList.add('intro');sessionStorage.setItem('intro','1')}}else if(location.pathname==='/en/'||location.pathname==='/en/index.html'){if(!sessionStorage.getItem('intro')){h.classList.add('intro','unsplash');sessionStorage.setItem('intro','1')}}}catch(e){}})(document)`;

// ---------- デザイン ----------
const css = lf(readFileSync("scripts/style.css", "utf8")) + "\n" + motionCss;
const edition = lf(readFileSync("scripts/edition.css", "utf8"));
const editionPath = `/edition-${createHash("sha256").update(edition).digest("hex").slice(0, 12)}.css`;
// ロゴはホームへ。画面の幅にかかわらず同じ名前と順序で案内する。
const NAV = [
  ["/calendar.html", "公演検索", ["/calendar.html", "/weekend.html", "/this-month.html", "/month/"]],
  ["/map.html", "地図で探す", ["/map.html"]],
  ["/kagura/", "神楽の種類", ["/kagura/"]],
  ["/guide.html", "初めての方へ", ["/guide.html"]],
  ["/history/", "神楽の歴史", ["/history/"]],
  ["/quiz.html", "好み診断", ["/quiz.html"]],
  ["/organizers.html", "主催者の方へ", ["/organizers.html", "/submit.html"], "sub"],
  ["/sponsor.html", "広告・協賛", ["/sponsor.html", "/pr/sample.html"], "sub"],
];
// メニューの絵(ピクトグラム): スマホ・タブレットで開くメニューは、絵と文字のカード。PC の帯では、小さな絵を名前の前に添える。
// 線だけの絵(24×24、色は文字と同じ currentColor を CSS で朱に)。行き先ごとに1つ。英語版も同じ絵を使う
const NAV_ICON = {
  torii: '<path d="M2.5 4.5Q12 6.6 21.5 4.5"/><path d="M4.5 8.5h15M7 6v15M17 6v15M12 5.8v2.7"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17h2"/>',
  pin: '<path d="M12 21s-6.5-5.8-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 15.2 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/>',
  fan: '<path d="M12 20 3.5 10.5A12.75 12.75 0 0 1 20.5 10.5z"/><path d="M12 20V7.3M12 20 7.4 8.1M12 20l4.6-11.9"/><path d="M8.2 15.6a6 6 0 0 1 7.6 0"/>',
  wakaba: '<path d="M12 21 6 15.5V4l6 5 6-5v11.5z"/><path d="M12 9v12"/>',
  scroll: '<rect x="3" y="4" width="4" height="16" rx="2"/><rect x="17" y="4" width="4" height="16" rx="2"/><path d="M7 6h10M7 18h10M10.5 9v6M13.5 9v4"/>',
  megaphone: '<path d="M4 9.5h3l9-4.5v14l-9-4.5H4z"/><path d="M7 14.5 8.6 20h2.6l-1.1-4.6M19.2 9.3a3.6 3.6 0 0 1 0 5.4"/>',
  quiz: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/><path d="M9.8 7.8a2.2 2.2 0 1 1 3.2 2c-.7.4-1 .8-1 1.5M12 13.6v.1"/>',
  nobori: '<path d="M5.5 2.5v19M5 4.5h13.5"/><path d="M9 4.5h8.5v14.5H9z"/><path d="M5.5 8.5H9M5.5 12.5H9M5.5 16.5H9M13.25 8v7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
};
const NAV_ICON_OF = {
  "/": "torii", "/calendar.html": "calendar", "/map.html": "pin", "/kagura/": "fan", "/guide.html": "wakaba", "/history/": "scroll", "/organizers.html": "megaphone", "/quiz.html": "quiz", "/sponsor.html": "nobori",
  "/en/": "torii", "/en/calendar.html": "calendar", "/en/guide.html": "wakaba", "/en/kagura.html": "fan", "/en/history.html": "scroll",
};
// フッター: サイトについての6つのリンクだけを、アイコン(上)と名前(下)で並べる(2026-11-16 運営者が見本Bを選んだ)。
// 主催者・協賛・ガイド・歴史・診断は、上のメニューから入る。「プライバシーポリシー」は狭い幅で「プライバシー／ポリシー」の所でだけ折り返す
const FOOT_ICON = {
  person: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c.8-4.2 3.8-6.5 7.5-6.5s6.7 2.3 7.5 6.5"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.6 6.5 8.4 6.6 8.4-6.6"/>',
  globe: NAV_ICON.globe,
  doc: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14.5 3v4.5H19M9 11.5h7M9 14.5h7M9 17.5h4.5"/>',
  shield: '<path d="M12 3 19 6v5.5c0 4.6-3 8-7 9.5-4-1.5-7-4.9-7-9.5V6z"/><rect x="9.3" y="10.8" width="5.4" height="4.4" rx=".8"/><path d="M10.4 10.8V9.6a1.6 1.6 0 0 1 3.2 0v1.2"/>',
  caution: '<path d="M12 3.5 21 19.5H3z"/><path d="M12 9.5v4.8M12 16.8v.1"/>',
};
const FOOT_LINKS = [["/about.html", "運営者情報", "person"], ["/contact.html", "お問い合わせ", "mail"], ["/en/", "English", "globe", ' hreflang="en" lang="en"'], ["/terms.html", "利用規約", "doc"], ["/privacy.html", "プライバシー<wbr>ポリシー", "shield"], ["/disclaimer.html", "免責事項", "caution"]]
  .map(([h, t, k, a = ""]) => `<a href="${h}"${a}><svg class="fi" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${FOOT_ICON[k]}</svg><span>${t}</span></a>`).join("");
const navIcon = (h, en) => {
  const p = NAV_ICON[en && !h.startsWith("/en/") ? "globe" : NAV_ICON_OF[h]]; // 英語版の「日本語」(そのページの日本語版へ)は地球の絵
  return p ? `<svg class="ni" viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">${p}</svg>` : "";
};
const navCur = (h, group, active) => active === h ? ' aria-current="page"' : group.includes(active) ? ' aria-current="true"' : "";
const navLink = ([h, t, group, place], active, en = false) => {
  const cur = navCur(h, group, active);
  const cls = [cur && "on", place === "sub" && "nav-sub"].filter(Boolean).join(" ");
  return `<a href="${h}"${cls ? ` class="${cls}"` : ""}${cur}>${navIcon(h, en)}<span>${t}</span></a>`;
};
// スマホの三本線メニュー: JS が動くときだけ、ボタンを出して、メニューを畳む(JS がなければ、メニューは常に見える)
const NAV_SCRIPT = `(function(){var h=document.documentElement,w=window,q=false;function sc(){q=false;h.classList.toggle('scrolled',(w.pageYOffset||0)>8)}w.addEventListener('scroll',function(){if(!q){q=true;w.requestAnimationFrame(sc)}},{passive:true});sc();var b=document.getElementById('menubtn'),n=document.getElementById('gnav');if(!b||!n)return;document.documentElement.classList.add('navjs');b.hidden=false;function set(o){b.setAttribute('aria-expanded',String(o));n.classList.toggle('open',o)}b.addEventListener('click',function(){set(b.getAttribute('aria-expanded')!=='true')});document.addEventListener('keydown',function(e){if(e.key==='Escape'&&b.getAttribute('aria-expanded')==='true'){set(false);b.focus()}})})()`;
// 筆文字はサイト名と表紙の固定文言のみ。日本語の本文・操作・数字は同じ明朝体を使う。
const TITLE_FONT = "kagura-heading-v1.woff2";
const fontUrl = en => en
  ? "https://fonts.googleapis.com/css2?family=Shippori+Mincho:wght@400;500&family=Zen+Kaku+Gothic+New:wght@400;500&display=swap"
  : "https://fonts.googleapis.com/css2?family=Zen+Old+Mincho:wght@500;600&display=swap";
const FONT_SCRIPT = `(function(){var l=document.getElementById('gf');if(l)l.addEventListener('load',function(){l.media='all'})})()`;

// 共有用の画像(1200x630)。トップの絵とサイト名から、scripts/make-og.mjs で作って assets/ に置いている
const OG_SIZE = { width: 1200, height: 630 };
const ogUrl = (en) => `${cfg.baseUrl}/${en ? "og-en.jpg" : "og.jpg"}`;
const EN_NAV = [["/en/", "Home", ["/en/"]], ["/en/calendar.html", "Calendar", ["/en/calendar.html", "/en/regular-shows.html"]], ["/en/kagura.html", "Kagura styles", ["/en/kagura.html", "/en/kagura/"]], ["/en/guide.html", "First-timer's guide", ["/en/guide.html"]], ["/en/history.html", "History", ["/en/history.html"]], ["/", "日本語", []]];
const EN_FOOTER = `<footer><p class="fnote">Event listings are in Japanese, but your browser can translate them.</p><p class="flinks"><a href="/en/calendar.html">Calendar</a><a href="/en/regular-shows.html">Regular shows</a><a href="/en/kagura.html">Kagura styles</a><a href="/map.html" hreflang="ja">Map (Japanese)</a></p><p class="flinks"><a href="/about.html" hreflang="ja">About (Japanese)</a><a href="/contact.html" hreflang="ja">Contact (Japanese)</a><a href="/privacy.html" hreflang="ja">Privacy policy (Japanese)</a><a href="/disclaimer.html" hreflang="ja">Disclaimer (Japanese)</a></p><p class="copy">© Kagura Meguri</p></footer>`;
// 出典・注釈・広告の説明(.meta.annotation)は、本文の途中から抜き出し、ページの下部に小さくまとめる。
// 広告そのものの印(枠の下の「PR」)は、広告の場所に残す。スクリプトの中と、id のある注釈(入力欄の説明)は動かさない
const NOTE_RE = /<p class="meta annotation"(?![^>]*\bid=)[^>]*>([\s\S]*?)<\/p>/g;
// 2026-11-14 運営者の依頼: 広告の枠の上に置いていた「広告 このページにはアフィリエイト広告が…」の1行はやめた(各枠の下の「PR」と重なるため)。
// じゃらんの広告(同意のあとに読み込む発行タグ)があるページでは、外部への通信のことを、ページ下の広告の注記に書き添える
const VC_NOTE = "じゃらんの広告表示時には外部への通信が発生します。";
// 公演の説明: 話題が変わるところで行を分ける(日時・料金・行き方などの話と、公演の中身の話を、同じ行に続けない)。
// 同じ話題が4文以上続くときは、スマホで1つの塊にならないよう、2文ずつの行に分ける。文は変えない(分け方は phrases.mjs の topicGroups)
// 長い説明は最初の一文と開閉可能な全文に分ける。途中では切らない。
const programIntro = (text) => {
  if (!text) return "";
  const parts = sentencesOf(text);
  if (/中止|延期|変更|締切|締め切|先着|満席|受付終了|完売|危険|注意|禁止|要予約|要申込|事前予約|通行止/.test(text) || text.length < 155 || parts.length < 2 || parts[0].length > text.length - 36) return descParas(text);
  return descParas(parts[0]) + `<details class="program-more"><summary>公演内容・注意事項を読む</summary>${descParas(parts.slice(1).join(""))}</details>`;
};
const descParas = (s = "") => (String(s).trim() ? `<p>${topicLines(String(s).trim())}</p>` : "");
// ページ下の注記: ほかの場所(宿の枠の条件、各広告の枠の「PR」、免責事項のページ)で伝わっている注意はくり返さない。
// 広告の注記は、ページごとに1行へまとめる(各広告の枠の「PR」はそのまま残る)
const NOTE_DROP = [/^営業状況・空き・価格はリアルタイム表示ではありません/, /^会場の公式アクセスと公共交通を先に確認し/, /泊・大人2名で検索します。/, /^掲載情報確認: /, /^県内全域の一覧です。/];
const NOTE_AD = [/^PR: 宿の案内は広告/, /^<span class="pr">広告<\/span>\s*外部サービスの広告です/, /^<span class="pr">PR<\/span>\s*紹介している商品・返礼品のリンクは広告/];
// 2026-11-24 運営者の依頼(注意書きが長い): 2文を1文に。広告であること(アフィリエイト)と、報酬が入ることは、どちらも残す
const AD_NOTE = '<span class="pr">PR</span> 宿・交通・体験・商品のリンクには広告(アフィリエイト)を含み、予約や購入で当サイトに報酬が入ることがあります。';
const tidyNotes = (notes, vc = false) => {
  const plain = (n) => n.replace(/<[^>]+>/g, "");
  let ad = vc;
  const kept = notes.filter((n) => {
    if (NOTE_AD.some((re) => re.test(n))) { ad = true; return false; }
    if (NOTE_DROP.some((re) => re.test(plain(n)))) { if (/広告|アフィリエイト/.test(n)) ad = true; return false; }
    return true;
  });
  return ad ? [...kept, AD_NOTE + (vc ? VC_NOTE : "")] : kept;
};
const collectNotes = (body) => {
  const notes = [];
  const out = body.split(/(<script[\s\S]*?<\/script>)/).map((part, i) => (i % 2 ? part : part.replace(NOTE_RE, (_, inner) => {
    const t = inner.trim();
    if (t && !notes.includes(t)) notes.push(t);
    return "";
  }).replace(/<details[^>]*><summary>[^<]*<\/summary>\s*<\/details>/g, ""))).join("");
  const shown = tidyNotes(notes, body.includes("data-vc-ad="));
  // 広告の説明だけのページ(トップなど)では、見出しを「広告について」にする(出典のないページに「出典・注記」と書かない。2026-12-20)
  const adOnly = shown.length === 1 && shown[0].startsWith(AD_NOTE);
  return shown.length ? `${out}<section class="page-notes" aria-label="${adOnly ? "広告について" : "出典・注記・広告について"}"><h2>${adOnly ? "広告について" : "出典・注記"}</h2>${shown.map((n) => `<p>${n}</p>`).join("")}</section>` : out;
};
const layout = ({ title, desc, path, body, ld, head = "", active = "", noindex = false, withForm = false, ogType = "website", lang = "ja", alts = [], wide = false, railCar = "" }) => {
  const en = lang === "en";
  // Local CMP loads after parsing; analytics/ads remain closed until an explicit choice.
  // AdSense and GoatCounter remain paused.
  const consentBootstrap = `<link rel="stylesheet" href="/vendor/cookieconsent-3.2.1/cookieconsent.css"><script defer src="/vendor/cookieconsent-3.2.1/cookieconsent.umd.js"></script><script defer src="/consent-manager.js"></script>`;
  const ga4Bootstrap = cfg.analyticsId ? `<script data-ga4-id="${esc(cfg.analyticsId)}" data-ga4-host="${esc(new URL(cfg.baseUrl).hostname)}" data-require-statistics-consent="">${GA4_CONSENT_JS}</script>` : "";
  const alternates = alts.length ? [[lang, path], ...alts].map(([l, h]) => `<link rel="alternate" hreflang="${l}" href="${cfg.baseUrl}${h}">`).join("") + `<link rel="alternate" hreflang="x-default" href="${cfg.baseUrl}${[[lang, path], ...alts].find(([l]) => l === "en")[1]}">` : "";
  const rail = !en && railPage(path) ? sideRailHtml({ on: { rakuten: rakutenOn, jalan: jalanOn, jtb: vcRailOn, nta: vcRailOn }, attrs: affAttrs, esc, wide, car: railCar, path }) : "";
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">${(body + rail).includes('data-vc-ad=') ? clientJs("valuecommerce-consent") : ""}<meta name="viewport" content="width=device-width,initial-scale=1">
<script>${FRAME_BUSTER}</script>${consentBootstrap}
<script>${HEAD_MOTION}</script>
<script>${VT_JS}</script><link rel="expect" href="#main" blocking="render">
<meta name="referrer" content="strict-origin-when-cross-origin">${noindex ? '<meta name="robots" content="noindex,follow">' : '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">'}
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${cfg.baseUrl}${path}">${alternates}${SEO.googleVerification ? `<meta name="google-site-verification" content="${esc(SEO.googleVerification)}">` : ""}${SEO.bingVerification ? `<meta name="msvalidate.01" content="${esc(SEO.bingVerification)}">` : ""}
<link rel="alternate" type="application/atom+xml" title="${esc(cfg.siteName)} 新着の開催情報" href="/feed.xml">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="${ogType}"><meta property="og:url" content="${cfg.baseUrl}${path}"><meta property="og:site_name" content="${en ? "Kagura Meguri" : esc(cfg.siteName)}"><meta property="og:locale" content="${en ? "en_US" : "ja_JP"}"><meta property="og:image" content="${ogUrl(en)}"><meta property="og:image:width" content="${OG_SIZE.width}"><meta property="og:image:height" content="${OG_SIZE.height}"><meta name="twitter:card" content="summary_large_image">${cfg.x?.handle ? `<meta name="twitter:site" content="@${esc(cfg.x.handle)}">` : ""}<meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${ogUrl(en)}">
<meta name="theme-color" content="#f3eee4" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#171513" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48"><link rel="icon" href="/symbol-96.png" type="image/png" sizes="96x96"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
${en ? "" : `<link rel="preload" href="/${TITLE_FONT}" as="font" type="font/woff2" crossorigin>`}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link id="gf" rel="stylesheet" href="${fontUrl(en)}" media="print"><script>${FONT_SCRIPT}</script><noscript><link rel="stylesheet" href="${fontUrl(en)}"></noscript>
${ga4Bootstrap}<style>${css}</style><link rel="stylesheet" href="${editionPath}">${head}
${GOATCOUNTER}
${ld ? `<script type="application/ld+json">${ldJson(ld)}</script>` : ""}</head><body>
<a class="skip" href="#main">${en ? "Skip to content" : "本文へ移動"}</a>
<header class="top"><div class="wrap"><a class="logo"${path === "/" ? ' aria-current="page"' : ""} href="${en ? "/en/" : "/"}"><img src="/symbol-96.png" alt="" width="32" height="32">${en ? "Kagura Meguri" : esc(cfg.siteName)}</a>${en || path === "/" || path === "/calendar.html" ? "" : `<a href="/calendar.html" class="mobile-find">${icon("search")}公演検索</a>`}<button class="menubtn" id="menubtn" type="button" aria-expanded="false" aria-controls="gnav" hidden><span class="bars" aria-hidden="true"></span>${en ? "Menu" : "メニュー"}</button><nav id="gnav" aria-label="${en ? "Main menu" : "メインメニュー"}">${(en ? EN_NAV.map((x) => (x[1] === "日本語" ? [alts.find(([l]) => l === "ja")?.[1] ?? "/", x[1], x[2]] : x)) : NAV).map((x) => navLink(x, active, en)).join("")}</nav></div></header><script>${NAV_SCRIPT}</script>
${rail}<div class="wrap${wide ? " wide" : ""}"${path === "/" ? " data-cover" : ""}><main id="main">${en ? body : collectNotes(body)}</main>
${en ? EN_FOOTER : `<footer><nav class="fnav" aria-label="サイトについて">${FOOT_LINKS}</nav><p class="copy">© ${esc(cfg.siteName)}</p></footer>`}${cookieControls(en)+clientJs("cookie-controls")}${rail ? clientJs("side-rail") : ""}</div>
${/stay-banner|trip-option|nearby-banner|pick has-img|strip-banner|rail-banner/.test(body + rail) ? clientJs("ad-fallback") : ""}${body.includes('class="d-side"') ? clientJs("side-follow") : ""}${body.includes('class="experience-region"') || body.includes('class="kfold"') ? clientJs("details-target") : ""}${body.includes('class="read-layout"') ? clientJs("reader") : ""}${body.includes('class="octa-bar"') ? clientJs("organizers") : ""}${withForm ? `<script>${formScript(cfg)}</script>` : ""}${cfg.analyticsId ? clientJs("affiliate") + clientJs("analytics-events") : ""}<script>${MOTION_JS}</script></body></html>`;
  // インラインのスクリプト/スタイルのハッシュを集めて、このページ専用の CSP(コンテンツの許可リスト)を <meta> に入れる
  return html.replace('<head><meta charset="utf-8">', `<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${cspFor(html, cfg)}">`);
};

// 県・神楽の種類のページの URL(リンクは、すべてこの2つで作る)
const prefHref = (p) => `/pref/${encodeURIComponent(p)}.html`;
const kaguraHref = (k) => (prefOnly[k] ? prefHref(prefOnly[k].prefecture) : `/kagura/${encodeURIComponent(k)}.html`);
// 件数の要約(「開催予定 3件 ・ 定期公演 1件」。0件の項目は出さない)
const countLine = (n, m) => [n ? `開催予定 ${n}件` : "", m ? `定期公演 ${m}件` : ""].filter(Boolean).join(" ・ ") || "開催予定はありません";
const kaguraTag = (k, cls = "tag gold", label = k) => (k ? `<a class="${cls}" href="${kaguraHref(k)}">${esc(label)}</a>` : "");
// 同じ公演のくり返し(名称と会場が同じ開催)。2回以上あれば「定例開催」の印を付け、開催ページに、ほかの日程を出す
const seriesKey = (e) => `${e.name}|${e.venue ?? ""}`;
const sameSeries = (e) => events.filter((x) => x.id !== e.id && seriesKey(x) === seriesKey(e));
// 時刻の表記: 「13:00〜」。1日に複数回あれば「11:00〜・13:00〜」。時間未定は、決まった言い方にそろえる
const TIME_UNKNOWN = "時刻未確認";
// 例年の日程で載せた開催(dateBasis: "annual")。その年の日程が公式に出る前なので、日付の横に断りを置く(2026-12-20 運営者と決めた文)
const ANNUAL = "例年の日程";
const ANNUAL_NOTE = "例年の日程による掲載。公式の発表をご確認ください";
const isAnnual = (e) => e.dateBasis === "annual";
const startTimes = (e) => hm(e.sessions?.length ? e.sessions.map((x) => x.slice(0, 5) + "〜").join("・") : `${e.start.slice(11, 16)}〜`) + (e.endEstimated && e.end ? e.end.slice(11, 16) + "(終演予定)" : "");
// 一覧カードの会場・料金・予約: 分かっている項目だけを出す(会場は常に。分からなければ「未確認」)。出典・確認日は開催ページで見せる
// venueOnly: 終わった開催のカード(料金・予約は、その年のもので、次の回の案内にならないため出さない。検索の「終了した開催」と同じ)
const cardFacts = (e, { venueOnly = false } = {}) => {
  const fact = (k, v) => `<div><span class="k">${k}:</span><span>${v ? esc(v) : '<span class="tbd">未確認</span>'}</span></div>`;
  const reservation = reservationLabel(e);
  return `<div class="meta event-facts">${fact("会場", e.venue)}${!venueOnly && e.fee ? fact("料金", shortFee(e.fee)) : ""}${!venueOnly && reservation !== "要確認" ? fact("予約要否", reservation) : ""}</div>`;
};
// 地名と、名前の最後の「(会場名)」は、まとまりの途中で改行しない(.ph)。Safari など文節で折り返せないブラウザ向け
const ph = (s) => `<span class="ph">${esc(s)}</span>`;
const placePh = (pref, city) => [pref, city].filter(Boolean).map(ph).join(" ");
const namePh = (s = "") => { const m = s.match(/^(.+?)([(（][^()（）]+[)）])$/); return m ? esc(m[1]) + ph(m[2]) : esc(s); };
// 「・」で区切る並び: 区切りは各項目の前に置き、行の頭に来たものは枠の外に隠す(行頭・行末に「・」だけが残らない)
const sepList = (items) => { const xs = items.filter(Boolean); return xs.length ? `<span class="sl"><span class="sl-in">${xs.map((x) => `<span>${x}</span>`).join("")}</span></span>` : ""; };
// 県・種類のページの一覧: 同じ月に同じ公演(名称・会場・時刻・料金が同じ)が3回以上あるときは、最初の日のカード1枚にまとめ、
// ほかの日は日付のリンクで並べる(同じ内容のカードが10枚以上続き、ほかの公演にたどり着けなかったため)。件数・構造化データは元の開催の数のまま
const SERIES_FOLD = 3;
const seriesOthers = new Map();
const foldSeries = (list) => {
  const key = (e) => [seriesKey(e), e.start.slice(0, 7), e.timeUnknown ? "" : startTimes(e), e.fee ?? "", reservationLabel(e)].join("|");
  const groups = new Map();
  for (const e of list) groups.set(key(e), [...(groups.get(key(e)) ?? []), e]);
  return list.filter((e) => {
    const g = groups.get(key(e));
    if (g.length < SERIES_FOLD) return true;
    if (g[0] === e) seriesOthers.set(e.id, g.slice(1));
    return g[0] === e;
  });
};
const otherDates = (e, others) => (others.length ? `<div class="meta other-dates"><span class="k">同じ月のほかの日:</span><ul>${others.map((x) => { const p = parts(x.start); return `<li><a href="/events/${x.id}.html" aria-label="${p.mo}月${p.d}日(${WD[p.wd]})の${esc(e.name)}">${p.mo}/${p.d}(${WD[p.wd]})</a></li>`; }).join("")}</ul></div>` : "");
// withTag: 種類のページでは false(どのカードも同じ種類なので、種類の札をくり返さない)
// past: 終わった開催(「これまでの開催」)。会場だけを出し、年と終了を書き添える(検索の「終了した開催」と同じ書き方)
const card = (e, h = "h3", withFacts = true, withTag = true, { past = false, compact = false, others = [] } = {}) => {
  const p = parts(e.start);
  return `<div class="card${past ? " past" : ""}"><div class="date"><small>${p.mo}月</small><b>${p.d}</b><small>${WD[p.wd]}曜</small></div><div>
<${h}><a href="/events/${e.id}.html">${namePh(e.name)}</a></${h}>
<div class="meta">${sepList([sameSeries(e).length ? '<span class="rep">定例開催</span>' : "", isAnnual(e) ? ANNUAL : "", e.timeUnknown ? TIME_UNKNOWN : nobr(startTimes(e)), !e.timeUnknown && e.timeNotice ? esc(e.timeNotice) : "", placePh(e.prefecture, e.city), e.ticketNote ? esc(e.ticketNote) : "", !withFacts && e.fee ? esc(shortFee(e.fee)) : ""])}</div>
${withFacts ? cardFacts(e, { venueOnly: past || compact }) : ""}${otherDates(e, others)}${past ? `<p class="meta past-note">${+e.start.slice(0, 4)}年の開催(終了)</p>` : ""}${withTag ? kaguraTag(e.kagura) : ""}</div></div>`;
};
// 休演の時期(秋祭りの間など)は、曜日の決まりだけを見せると、いつでも観られると誤解されるため、「休演中」と次の公演日を出す
// 県・種類のページの一覧: 月が変わるところに、月の区切りを入れる(2か月以上にまたがるときだけ)。「いつ」を拾いやすくする。
// 区切りは見出しにせず、カードの見出しの段(h3)は変えない
// after(i): i 件目のあとに入れるもの(都道府県のページの、一覧の途中の帯。stripAfter)
const cardsByMonth = (list, withTag = true, after = () => "") => {
  const multi = new Set(list.map((e) => e.start.slice(0, 7))).size > 1;
  let prev = "";
  return list.map((e, i) => { const k = e.start.slice(0, 7); const head = multi && k !== prev ? `<p class="mhead">${k.slice(0, 4) === nowJst.slice(0, 4) ? `${+k.slice(5, 7)}月` : `${+k.slice(0, 4)}年${+k.slice(5, 7)}月`}</p>` : ""; prev = k; return head + card(e, "h3", true, withTag, { others: seriesOthers.get(e.id) ?? [] }) + after(i); }).join("");
};
const regPause = (r) => { const st = regularStatus(r, today); return st.paused ? `休演中・${st.next ? `次の公演は${mdLabel(st.next)}` : "次の公演日は未定"}` : ""; };
const regCard = (r, { withTag = true } = {}) => { const pause = regPause(r); return `<div class="card reg${pause ? " paused" : ""}"><div class="date"><small>定期</small><b>${pause ? "休演中" : esc(r.badge || "毎")}</b></div><div>
<h3><a href="/regular/${r.id}.html">${namePh(r.name)}</a></h3>
${pause ? `<p class="reg-pause">${esc(pause)}</p>` : ""}<div class="meta">${sepList([nobr(esc(r.schedule)), placePh(r.prefecture, r.city)])}</div>
${cardFacts(r)}${withTag ? kaguraTag(r.kagura) : ""}</div></div>`; };
const write = (p, c) => { p = p.replace(/^dist(?=\/)/, OUT); mkdirSync(p.replace(/[\\/][^\\/]*$/, "") || ".", { recursive: true }); writeFileSync(p, c); };
const hero = (h, p) => `<section class="hero"><h1>${h}</h1>${p ? `<p>${p}</p>` : ""}</section>`;
const empty = (msg) => `<p class="empty">${msg}</p>`;
// 画面に見えるパンくず(構造化データのパンくずと、あわせて使う)
const crumbNav = (items) => `<nav class="crumbs" aria-label="パンくずリスト"><ol>${items.map(([t, h]) => (h ? `<li><a href="${h}">${esc(t)}</a></li>` : `<li aria-current="page">${esc(t)}</li>`)).join("")}</ol></nav>`;
// 公演・定期公演・種類・都道府県の共通見出し。行き先がある操作だけを出す。
function guideHeader({ crumbs, title, meta, schedule, official, travel }) {
  return `<div class="guide-head">${crumbNav(crumbs)}${hero(esc(title), meta)}${guideActions({ schedule, official, travel, esc })}</div>`;
}

// 種類・都道府県は同じ順序で組み立てる。地区表や月別表示は各地域が担当する。
function regionalGuide({ title, crumbs, prefecture, kagura, list, reg, schedule, lead, listings, after = "", links = [], hiroshima = false }) {
  const hasShows = list.length + reg.length > 0;
  const head = guideHeader({
    title, crumbs, meta: countLine(list.length, reg.length),
    schedule: hasShows ? schedule : "", travel: hasShows && showTravel({}),
  });
  const sponsor = kagura ? sponsorFor("kagura", { kagura, places: [...list, ...reg] }) : sponsorFor("pref", { prefecture });
  const stay = hasShows ? affiliateBlock({ prefecture, kagura: kagura || "神楽" }, { overnight: list, recurring: reg }) : "";
  const travel = (hiroshima ? `<div id="hiroshima-stay" class="pref-stay">${stay}</div>` : stay) + (hasShows ? expBlock(prefecture) : "");
  const strip = kagura ? prStripFor("/kagura/") : prStripFor("/pref/", { skip: ["experiences"] });
  const further = kagura ? learnBlock(moreOffers, { kagura }, today, "kagura_learn") : prefGroups(prefecture);
  const items = [...list.map(e => ({ href: `/events/${e.id}.html`, name: e.name })), ...reg.map(r => ({ href: `/regular/${r.id}.html`, name: r.name }))];
  return {
    ld: [crumbsLd(crumbs), itemListLd(kagura ? `${title}の開催情報` : title, items)].filter(Boolean),
    body: `${head}${lead}${sponsor}${listings}${after}${travel}${adSlot(cfg.adsense.slotList)}
${kagura ? strip + further : further + strip}${otherWays("", { lead: links })}`,
  };
}

const itemListLd = (name, list) => (list.length ? { "@context": "https://schema.org", "@type": "ItemList", name, itemListElement: list.map((x, i) => ({ "@type": "ListItem", position: i + 1, url: `${cfg.baseUrl}${x.href}`, name: x.name })) } : null);
const ym = (s) => s.slice(0, 7);
const monthLabel = (k) => `${+k.slice(0, 4)}年${+k.slice(5, 7)}月`;
const monthMap = new Map();
for (const e of upcoming) { const k = ym(e.start); if (!monthMap.has(k)) monthMap.set(k, []); monthMap.get(k).push(e); }
const months = [...monthMap.keys()].sort();
const monthLinks = () => (months.length ? `<div class="taglist">${months.map((k) => `<a class="tag" href="/month/${k}.html">${monthLabel(k)}(${monthMap.get(k).length}件)</a>`).join("")}</div>` : "");
// ほかの探し方: 一覧・開催のページの終わりに置く、次の行き先(今週末・今月・日付と場所・地図・直近の月)。どのページでも同じ並び・同じ形(チップ)。
// self は今のページ(自分へのリンクは出さない)。月のページでは、月はすぐ上の「ほかの月」にあるので出さない(withMonths:false)
// lead は先頭に足す行き先(種類のページでは、その神楽が観られる県のページ。SEO-20261124-2)
// 今月の月別ページは「今月の神楽」と行き先が重なるので、月は来月から3つ(2026-12-20 運営者の依頼)
const otherWays = (self = "", { withMonths = true, lead = [] } = {}) => `<h2>ほかの探し方</h2><div class="taglist">${[...lead, ["/weekend.html", "今週末の神楽"], ["/this-month.html", "今月の神楽"], ["/calendar.html", "公演検索"], ["/map.html", "地図で探す"], ...(withMonths ? months.filter((m) => m !== today.slice(0, 7)).slice(0, 3).map((m) => [`/month/${m}.html`, monthLabel(m)]) : [])].filter(([h]) => h !== self).map(([h, t]) => `<a class="tag" href="${h}">${t}</a>`).join("")}</div>`;
const lastmodOf = (list) => list.map((x) => x.checked).filter(Boolean).sort().pop() ?? nowJst.slice(0, 10);
// パンくずの構造化データ: items = [[名前, パス], ..., [名前]](最後だけパスなし)
const crumbsLd = (items) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, ...(p ? { item: `${cfg.baseUrl}${p}` } : {}) })) });
const listNames = (arr, n = 3) =>arr.slice(0, n).map((x) => x.name.replace(/\s*[(〈].*$/, "")).join("、");
const sourceNote = (x) => {
  if (x.socialEvidence) {
    const s = x.socialEvidence;
    return `<p class="meta annotation">出典: ${esc(s.organizer)} / <a href="${esc(s.postUrl)}" rel="noopener noreferrer" target="_blank">${esc(SOCIAL_LABELS[socialPlatform(s.postUrl)])}の公開投稿</a>（${jpDate(s.checked)}確認）。開催日・会場を確認して掲載しています。最新の案内は投稿元をご確認ください。</p>`;
  }
  if (!x.source && !x.checked && !x.auto) return "";
  const day = x.checked ?? x.lastSeen; // 自動取得したものは、最後に取得元で確認できた日
  return `<p class="meta annotation">出典: ${esc(x.source ?? "")}${day ? `(${jpDate(day)}${x.auto ? "取得" : "確認"})` : ""}</p>`;
};
// Googleカレンダーで、全開催の日程(events.ics)を購読する画面を開くリンク(URLで追加 = 新しい開催も、自動で反映される)
const GCAL_SUBSCRIBE = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(`webcal://${cfg.domain}/events.ics`)}`;
// 新しい解説を作らず、既存ガイドの該当章と、その公演の地図へ案内する。
// 都道府県のページの冒頭の説明: その県の代表的な神楽と特徴の概要(3文くらい。2026-11-15 運営者の依頼「冒頭の説明は、各県の代表的な神楽と特徴を、概要レベルで3行程度、調査して記載」)。
// 文と参考は data/pref-leads.json。文の中の神楽の名前が、その県に載せている神楽の種類なら、種類のページへのリンクにする。参考はページ下の注記へ(.meta.annotation)。
// 書いていない県は、以前の文(日程と会場をまとめています)のまま
const prefLeads = existsSync("data/pref-leads.json") ? readJson("data/pref-leads.json") : {};
const prefLead = (p, kinds) => {
  const l = prefLeads[p];
  if (!l) return phrasesHtml(`<p class="lead">${esc(p)}で開催される神楽の日程と会場を、公式情報をもとにまとめています。${kinds.length ? `${kinds.map((k) => `<a href="${kaguraHref(k)}">${esc(k)}</a>`).join("、")}の公演を掲載しています。` : ""}</p>`);
  const ks = kinds.map(esc).filter(Boolean).sort((a, b) => b.length - a.length), used = new Set();
  const text = ks.length ? esc(l.text).replace(new RegExp(ks.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g"), (m) => (used.has(m) ? m : (used.add(m), `<a href="${kaguraHref(kinds.find((k) => esc(k) === m))}">${m}</a>`))) : esc(l.text);
  return `${phrasesHtml(`<p class="lead">${text}</p>`)}${l.refs?.length ? `<p class="meta annotation">${esc(p)}の神楽の概要の参考: ${l.refs.map((r) => `<a href="${esc(r.url)}" rel="noopener noreferrer" target="_blank">${esc(r.name)}</a>`).join(" / ")}</p>` : ""}`;
};
// 県内の神楽の分け方(data/pref-info.json の groups。いまは広島県だけ): 誰の分け方かを先に書き、名前を上、地域と説明を下に並べる。
// 種類のページがあるものは、名前をそのページへのリンクにする。一覧の下に置き、冒頭の説明から「分け方を見る」でたどれる
const prefGroups = (p) => {
  const g = prefInfo[p];
  if (!g?.groups?.length) return "";
  const item = (x) => `<div><dt>${x.kind && kaguras.includes(x.kind) ? `<a href="${kaguraHref(x.kind)}">${esc(x.name)}</a>` : esc(x.name)}${x.alias ? `<small class="alias">${esc(x.alias)}</small>` : ""}</dt><dd><span class="area">${esc(x.area)}</span>${cl(x.text)}</dd></div>`;
  return `<section class="pref-groups" id="pref-groups" aria-labelledby="pref-groups-h"><h2 id="pref-groups-h">${esc(g.groupsTitle)}</h2><p>${cl(g.groupsLead)}</p><dl class="about-points">${g.groups.map(item).join("")}</dl>${g.groupsNote ? `<p>${cl(g.groupsNote)}</p>` : ""}${refList(g.refs)}${g.checked ? `<p class="meta info-note">確認日: ${esc(jpDate(g.checked))}。資料の選び方は<a href="/editorial-policy.html">解説の編集方針</a>に書いています。誤りにお気づきの方は、<a href="/contact.html">お問い合わせフォーム</a>からお知らせください。</p>` : ""}</section>`;
};
// 会場の欄: 会場名の下に、所在地(都道府県・市区町村・番地)と地図への案内をまとめる(「所在地」の行と「会場の場所」の見出しを統合)
// Google マップで、会場の場所と経路を探す(公演ページには地図を置かず、ここへ案内する)
const mapsUrl = (x) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${x.venue ?? ""} ${x.prefecture}${x.city ?? ""}`.trim())}`;
// 要点の表で分からない欄は「未確認」と短く書き、確認のお願いは表の下に1回だけ置く
const unknownAs = (v) => (v === "要確認" ? "未確認" : v);
const unknownNote = (on) => (on ? `<p class="unknown-note">未確認の項目は、お出かけ前に公式情報でご確認ください。</p>` : "");
// 説明文の末尾の「出発前に公式情報をご確認ください。」(どの公演にも当てはまるお願い)は、すぐ上の要点の表の下に同じお願い(unknownNote)を出すページではくり返さない。
// 画面に出す文だけを短くする(データ・検索向けの説明文・構造化データは変えない)。「終演時刻は公式情報を…」のように、その公演の中身のある文は残す
const GENERIC_CHECK = /(^|。)(?:出発前|お出かけ前|出かける前)に、?公式(?:情報|案内)(?:を|で)ご確認ください。$/;
const shownDesc = (x, noted) => { const d = String(x.description ?? "").trim(); return noted ? d.replace(GENERIC_CHECK, "$1") : d; };
const venueCell = (x, fallback = "未確認") => `${x.venue ? `<span class="vn">${esc(x.venue)}</span>` : fallback}<span class="addr">${esc([x.prefecture, x.city, x.address].filter(Boolean).join(" "))}</span>${x.lat != null ? `<a class="tomap" href="${mapsUrl(x)}" target="_blank" rel="noopener">地図・経路を見る</a>` : ""}`;
// ---------- 今週末・今月(日付で中身が変わる。deploy.yml が毎日、作り直す) ----------
const today = nowJst.slice(0, 10);
// お正月の神楽のページで使う。月のページの1月、トップ、終わった開催のページからもリンクする
const nyYear = Number(today.slice(0, 4)) + (today.slice(5, 7) === "01" ? 0 : 1);
const nyEvents = upcoming.filter((e) => { const d = e.start.slice(0, 10), end = (e.end || e.start).slice(0, 10); return (d >= `${nyYear - 1}-12-31` && d <= `${nyYear}-01-03`) || (d < `${nyYear}-01-01` && end >= `${nyYear}-01-01`); });
// 年末年始(12/15〜1/3)は、お正月の神楽のページへの入口を出す(2026-12-21 AI役員チーム: 12月の開催が終わり、訪問の多い終わった開催のページから次に観られる神楽へつなぐ)
const nySeason = nyEvents.length > 0 && (today.slice(5) >= "12-15" || today.slice(5) <= "01-03");
const moreOffers = createMoreOfferIndex(moreOffersData, today);
// 全国の一覧のページの「神楽の町を応援する」: 開催の多い県から順に(list は開催の配列)
// ふるさと納税の枠を、宿・体験の枠より上(説明のすぐ下)に置く種類のページ(SEO-20261214-1、2026-12-19)。
// 開催・定期公演のページには、ふるさと納税の枠を出さない(2026-12-20 運営者の依頼)
const FURUSATO_FIRST_KAGURA = new Set(["高千穂神楽"]);
const furusatoNational = (list, placement) => { const n = new Map(); for (const e of list) n.set(e.prefecture, (n.get(e.prefecture) ?? 0) + 1); return furusatoNationalBlock(moreOffers, [...n.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p).concat(PREFECTURES), today, placement); };
const sponsorsNow = activeSponsors(sponsorsData, today);
// 協賛枠は、あればページの上のほう(県・種類のページは説明の直後、開催・定期公演のページは右の列の先頭。スマホでは要点のすぐ後)に出す。なければ何も出さない
const sponsorFor = (page, x, o = {}) => sponsorSlot(sponsorsNow, page, { prefecture: x.prefecture, kagura: x.kagura, city: x.city, id: x.id, places: x.places }, { esc, ...o });
const onDay = (e, d) => e.start.slice(0, 10) <= d && (e.end || e.start).slice(0, 10) >= d;
const timeOf = (r) => (r.schedule.match(/\d{1,2}:\d{2}/)?.[0] ?? "99:99").padStart(5, "0");
const daysBetween = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
const maxDay = (...xs) => xs.flat().filter(Boolean).sort().pop();
// 終わった開催: 次の回(同じ催しの後の回)と、検索に残すか(scripts/lib/past-events.mjs の決まり)
const pastOf = new Map(events.filter((e) => !isUpcoming(e)).map((e) => { const next = nextEdition(e, events); return [e.id, { next, indexed: keepPastIndexed(e, { today, next }) }]; }));
// 直近1年の終わった開催と、検索に残す終わった開催(どの終了ページも、県・種類のページからリンクでたどれるように)
const pastRecords = (list) => { const rec = recentPast(list, { today, isUpcoming }); return [...rec, ...list.filter((e) => pastOf.get(e.id)?.indexed && !rec.includes(e))].sort((a, b) => b.start.localeCompare(a.start)); };
// 開催予定が0件の種類・県のページも、直近1年の開催の記録と解説があれば検索に残す(「◯◯神楽 日程」で来年の日程を探す人の入口)
const kaguraIndexed = (k) => upcoming.some((e) => e.kagura === k) || regular.some((r) => r.kagura === k) || (!!kaguraInfo[k] && pastRecords(events.filter((e) => e.kagura === k)).length > 0);
const prefIndexed = (p) => upcoming.some((e) => e.prefecture === p) || regular.some((r) => r.prefecture === p) || (() => { const rec = pastRecords(events.filter((e) => e.prefecture === p)); return rec.length > 0 && (!!(prefLeads[p] || prefInfo[p]) || rec.some((e) => String(e.description ?? "").trim())); })();
// 「これまでの開催」の一覧(新しい順)。開催予定と同じカードで、年と終了を書き添える(1年をまたぐため)
// (2026-11-18 運営者の依頼「近くで観られる神楽、これまでの開催もカード形式に」。以前は日付と名前だけの行の一覧)
const pastList = (list, { withKagura = true, h = "h3" } = {}) => `<div class="past-list">${list.map((x) => card(x, h, true, withKagura, { past: true })).join("")}</div>`;
// 開催予定のない種類・県のページの案内(次の日程の載せ方と、近くで観られる開催)
// 開催予定のあるページの「これまでの開催」: たたんで、ページの下のほうに置く
const pastMore = (past, o) => past.length ? `<details class="past-more"><summary>これまでの開催(${past.length}件)</summary><p class="meta">終了した開催です。日程は年によって変わります。</p>${pastList(past, o)}</details>` : "";
// 次の日程を「確かめ次第載せます」とは書かない(載るかどうか分からないため。2026-11-18 運営者の依頼。終わった開催のページも同じ)
// 近くで観られる開催予定: 同じ県を先に、同じ地方を後に(同じ公演のくり返しは1件にまとめる)。最大 n 件
const nearbyUpcoming = (prefList, n = 4) => {
  const ps = new Set(prefList), rs = new Set(prefList.map(regionOf).filter(Boolean)), seen = new Set();
  return [...upcoming.filter((x) => ps.has(x.prefecture)), ...upcoming.filter((x) => !ps.has(x.prefecture) && rs.has(regionOf(x.prefecture)))]
    .filter((x) => !seen.has(seriesKey(x)) && seen.add(seriesKey(x))).slice(0, n).sort((a, b) => a.start.localeCompare(b.start));
};
const pendingBlock = ({ label, past, near, pastId, withKagura = true, h = "h2" }) => `<section class="ended-note" aria-label="${esc(label)}の次の日程"><p><strong>現在の開催予定はありません。</strong></p>${past.length ? `<p class="meta">例年の時期の目安に、<a href="#${pastId}">これまでの開催</a>を載せています。</p>` : ""}</section>${near.length ? `<${h}>近くで観られる神楽</${h}><div class="near-list">${near.map((x) => card(x, h === "h2" ? "h3" : "h4")).join("")}</div>` : ""}${past.length ? `<${h} id="${pastId}">これまでの開催</${h}><p class="meta">直近1年に掲載した開催です(終了しています)。日程は年によって変わります。</p>${pastList(past, { withKagura, h: h === "h2" ? "h3" : "h4" })}` : ""}`;
// 毎週などの定期公演の、期間中の公演日。毎日の公演は、別に扱う(一覧が、同じ公演で埋まらないように)
const regularDates = (days) => regular.filter((r) => !isDaily(r)).map((r) => ({ r, dates: days.filter((d) => regularOn(r, d)) })).filter((x) => x.dates.length);
const dailyIn = (days) => regular.filter((r) => isDaily(r) && days.some((d) => regularOn(r, d))).map((r) => ({ r, closed: days.filter((d) => !regularOn(r, d)) }));
const wk = weekendRange(today);
const wkLabel = rangeLabel(wk.start, wk.end);
const wkHolidays = [...new Set(wk.days.map(holidayName).filter(Boolean))];
const wkRenkyu = wk.days.length >= 3 ? `${wk.days.length}連休` : "";
const wkEvents = upcoming.filter((e) => wk.days.some((d) => onDay(e, d)));
const wkRegs = regularDates(wk.days), wkDaily = dailyIn(wk.days);
const wkCount = wkEvents.length + wkRegs.reduce((n, x) => n + x.dates.length, 0);
const mk = today.slice(0, 7), tmLabel = monthLabel(mk);
const lastOfMonth = key => addDays(`${addDays(`${key}-28`, 4).slice(0, 7)}-01`, -1);
const monthEnd = lastOfMonth(mk);
const monthDays = daysBetween(today, monthEnd);
const tmEvents = upcoming.filter((e) => e.start.slice(0, 7) <= mk);
const tmRegs = regularDates(monthDays), tmDaily = dailyIn(monthDays);
const nextMk = addDays(monthEnd, 1).slice(0, 7);
const nmEvents = upcoming.filter((e) => e.start.slice(0, 7) === nextMk);
rmSync(OUT, { recursive: true, force: true });
write(`dist${editionPath}`, edition);

// クライアント用の軽量データ (地図・日付と場所の検索)
const lite = events.map((e) => { const { id, name, kagura, prefecture, city, venue, description, start, end, sessions, lat, lng, fee, timeUnknown } = e; return { id, name, kagura, prefecture, city, venue, description, reservation: reservationLabel(e), start, end, endEstimated: e.endEstimated, timeNotice: e.timeNotice, ticketNote: e.ticketNote, sessions, lat, lng, fee, timeUnknown, ...(isAnnual(e) ? { annual: true } : {}), up: isUpcoming(e) }; });
write("dist/events.json", JSON.stringify(lite));
// badge: カードの日付の段に出す一文字(毎・土など。休演中は「休演中」)。地図の「現在地から近い開催」のカードで使う
write("dist/regular.json", JSON.stringify(regular.map((r) => { const { id, name, kagura, prefecture, city, venue, schedule, lat, lng } = r; return { id, name, kagura, prefecture, city, venue, schedule, lat, lng, badge: regPause(r) ? "休演中" : r.badge || "毎" }; })));

const PREF_ORDER = REGIONS.flatMap(([, ps]) => ps);
const byPref = (a, b) => PREF_ORDER.indexOf(a) - PREF_ORDER.indexOf(b);
const prefs = [...new Set([...upcoming, ...regular].map((e) => e.prefecture))].sort(byPref);
const kaguraPref = (k) => [...events, ...regular].find((e) => e.kagura === k)?.prefecture ?? "";
// 神楽の種類の「本拠の県」: 解説の冒頭(tagline の「岩手県南・宮城県北 ・ …」の地域の部分)に書いた最初の県。解説がなければ、掲載中の開催の県。
// 東京での公演だけが載っている東北の神楽(南部神楽・番楽)を、関東の神楽として並べないために使う(種類の並び順と、種類の一覧の地方分け)
const kaguraHome = (k) => { const area = (kaguraInfo[k]?.tagline ?? "").split(" ・ ")[0]; return PREF_ORDER.find((p) => area.includes(p)) ?? kaguraPref(k); };
const kaguraCount = (k) => [...upcoming, ...regular].filter((e) => e.kagura === k).length;
const kaguras = [...new Set([...events, ...regular].map((e) => e.kagura).filter((k) => k && !prefOnly[k]))]
  .sort((a, b) => byPref(kaguraHome(a), kaguraHome(b)) || kaguraCount(b) - kaguraCount(a) || a.localeCompare(b, "ja"));

// ---------- トップ ----------
// トップは直近の公演だけ。全件や絞り込み結果は公演検索で扱う。
const prefsUsed = [...new Set(upcoming.map(e => e.prefecture))].sort(byPref);
const regionsUsed = REGIONS.map(([region]) => region).filter(region => prefsUsed.some(p => regionOf(p) === region));
// トップの開催予定: これから1週間(今日から6日後まで)に始まる開催。少ない週は5件まで次の開催で足し、多い週は10件まで(2026-12-20 運営者の依頼)
const HOME_MIN = 5, HOME_MAX = 10;
const featured = (() => { const end = addDays(today, 6), week = upcoming.filter((e) => e.start.slice(0, 10) <= end); return (week.length >= HOME_MIN ? week : upcoming.slice(0, HOME_MIN)).slice(0, HOME_MAX); })();
const homeList = featured.map(e => card(e, "h3", true, false, { compact: true })).join("");
const nightGuide = (list) => {
  const seen = new Set();
  const picks = list.filter(e => {
    if (featured.includes(e) || e.stayLinks === false || !overnightKagura(e) || seen.has(e.city) || e.start.slice(0,10) <= today) return false;
    seen.add(e.city); return true;
  }).slice(0, 3);
  // 見出しと説明は、中身(泊まりがけになる開催のページへのリンク。行き先のページに宿の案内がある)に合わせる(2026-12-20 運営者の依頼)
  return picks.length ? `<section class="night-guide"><h2>泊まりがけで観る神楽</h2><p>夜遅くまで続く公演です。開催のページで、会場周辺の宿も探せます。</p>${picks.map(e => `<a href="/events/${esc(e.id)}.html"><small>${esc(mdw(e.start.slice(0,10)))}　${esc(e.prefecture)}</small>${esc(e.name)}</a>`).join("")}</section>` : "";
};
// トップの下の「ほかの探し方」: 上の検索欄(日程・地域)と同じ行き先への文字のリンクを、ページの下にまとめる(2026-12-20 運営者の依頼。
// 一覧のすぐ下と開閉式の枠に分かれていた、今週末・今月・都道府県のリンク。検索エンジンがたどれるように、リンクは残す)
const homeLinks = () => `<nav class="home-links" aria-label="ほかの探し方"><h2>ほかの探し方</h2><p class="periods"><a href="/weekend.html">今週末の神楽</a><a href="/this-month.html">今月の神楽</a>${nySeason ? `<a href="/shogatsu.html">お正月の神楽</a>` : ""}</p>${prefs.length ? `<p class="home-prefs"><span class="meta">都道府県</span>${prefs.map((p) => `<a href="${prefHref(p)}">${esc(p)}</a>`).join("")}</p>` : ""}</nav>`;
let heroCh = 0;
const HERO_H1 = [["神話を受け継ぐ", "舞を、"], ["この目で。"]].map((line) => line.map((t) => `<span class="ph">${[...t].map((c) => `<span class="ch" style="--i:${heroCh++}">${c}</span>`).join("")}</span>`).join("")).join("<br>");
write("dist/index.html", layout({
  // 検索結果で選ばれやすく: 「神楽 日程」「神楽 今週末」で探す人に、何ができるかが一目で分かる題と説明にする
  title: `全国の神楽の日程・今週末の公演 | ${cfg.siteName}`,
  desc: clip(`今週末、どこで神楽が観られる？${[...new Set([...["石見神楽", "高千穂神楽", "芸北神楽", "備中神楽"].filter((k) => kaguras.includes(k)), ...kaguras])].slice(0, 3).join("・")}など、全国の神楽の日程と会場を、日付・会場・キーワードや地図で探せます。掲載しているのは、公式情報で確かめた開催だけです。`),
  path: "/", active: "/", alts: [["en", "/en/"]],
  // サイト名: 検索結果に、ドメイン名ではなく「神楽めぐり」と出すための情報(トップページの WebSite)
  ld: [{ "@context": "https://schema.org", "@type": "WebSite", name: cfg.siteName, alternateName: ["かぐらめぐり", "Kagura Meguri"], url: `${cfg.baseUrl}/`, inLanguage: "ja", description: cfg.description, publisher: ORG_LD },
    itemListLd("開催予定の神楽", featured.map((e) => ({ href: `/events/${e.id}.html`, name: e.name })))].filter(Boolean),
  body: `<div class="front">
<p class="discovery-title">全国の神楽公演案内</p>
<section class="hero home-hero">
<picture class="hero-art"><source media="(max-width: 640px)" srcset="/hero-sp.webp" width="1122" height="1402"><img src="/hero-pc.webp" width="1774" height="887" alt="夜の神楽殿で、鬼の面をつけた舞い手が御幣を掲げて舞う水彩画" fetchpriority="high" decoding="async"></picture>${sparksHtml}
<div class="copy"><h1>${HERO_H1}</h1></div>
<div class="vert" aria-hidden="true">笛と太鼓、夜の社に舞う</div></section>
${searchBar(prefsUsed, esc, today, regionsUsed)}</div>
<div class="home-columns"><div class="home-program">
<div class="programme-heading"><h2 id="upcoming">開催予定</h2><a href="/calendar.html">すべての日程(${upcoming.length}件) <span aria-hidden="true">→</span></a></div>
<div id="list">${homeList || empty("いま掲載している開催情報はありません。")}</div>
</div>
<div class="home-aside">${almanac({ today, months, list: upcoming, onDay })}
${nightGuide(upcoming)}
</div></div>
${regular.length ? `<details class="browse-more"><summary>定期公演(${regular.length}件)</summary><div class="reglist">${regular.map(r => regCard(r)).join("")}</div></details>` : ""}
<section class="planning-section" aria-labelledby="home-planning-h"><h2 id="home-planning-h">観に行く準備</h2>${planningLinks({},today)}</section>
${adSlot(cfg.adsense.slotList)}${furusatoNational(upcoming, "home_furusato")}
${prStripFor("/")}
${homeLinks()}
${clientJs("home")}`,
}));

// PLAN-004: 回答はブラウザ内のみ。おすすめは神楽の種類(出典つきの解説ページ)と、その種類の公演。演目の上演は約束しない。
const quizTraditions = traditions.map(t => {
  const info = kaguraInfo[t.kind];
  if(!info?.source) throw new Error(`quiz: 出典のない種類 ${t.kind}`);
  const evidence = t.evidence.map(([feature,path]) => {
    const text = evidenceText(info,path);
    if(!features[feature] || !text) throw new Error(`quiz: 根拠不足 ${t.kind}/${path}`);
    return {feature,weight:evidenceWeight(path),text};
  });
  if(!info.tagline) throw new Error(`quiz: 紹介の一言(tagline)がない ${t.kind}`);
  return {kind:t.kind,href:kaguras.includes(t.kind)?kaguraHref(t.kind):'',source:info.source,tagline:info.tagline,viewing:(info.viewing??[]).slice(0,2),evidence};
});
const quizKindNames = new Set(traditions.map(t=>t.kind));
const quizEvents = upcoming.filter(e=>quizKindNames.has(e.kagura)).map(e=>({id:e.id,name:e.name,start:e.start,end:e.end,timeUnknown:e.timeUnknown,sessions:e.sessions,when:whenOf(e),prefecture:e.prefecture,place:[e.prefecture,e.city].filter(Boolean).join(' '),kind:e.kagura}));
// next: 次の公演日(近い順)、nominal: 曜日の決まりどおりなら次に公演がある日。ブラウザが、見ている日から休演中かを決める(regularStatus と同じ考え方)
const quizRegular = regular.filter(r=>quizKindNames.has(r.kagura)).map(r=>({id:r.id,name:r.name,schedule:r.schedule,prefecture:r.prefecture,until:r.until,kind:r.kagura,next:regularNextDates(r,today,{limit:12}),nominal:regularNominalDate(r,today),pauseDays:PAUSE_DAYS}));
const quizData = JSON.stringify({questions,features,url:`${cfg.baseUrl}/quiz.html`,traditions:quizTraditions,regions:REGIONS,events:quizEvents,regular:quizRegular}).replace(/</g,'\\u003c');
// 画面のプログラムは別ファイル(ページを軽くする)。中身が変わったら ?v= も変わり、古いキャッシュを使わない
const quizJs = lf(readFileSync('scripts/client/quiz.js','utf8')).replace('/* quizEngine */',quizEngine.toString());
const quizJsVersion = createHash('sha256').update(quizJs).digest('hex').slice(0,10);
write('dist/quiz-app.js',quizJs);
write('dist/quiz.html',layout({
  title:`あなたに近い神楽はどれ？${questions.length}問の好み診断 | ${cfg.siteName}`,
  desc:padDesc(`${questions.length}問に答えると、舞のテンポ・面や衣装・物語・祭りの空気などの好みから、${traditions.length}種類の神楽のうち好みに近いものを、出典つきの理由と一緒にご案内します。地域と日程を選べば、観に行ける公演も探せます。登録不要で、回答はブラウザ内だけで計算します。`),
  path:'/quiz.html',active:'/quiz.html',ld:crumbsLd([['ホーム','/'],['神楽の好み診断']]),
  body:`${crumbNav([['ホーム','/'],['神楽の好み診断']])}${hero('あなたに近い神楽はどれ？',`${questions.length}問・1分ほどで、${traditions.length}種類の神楽から好みに近いものを探します。`)}
<p class="lead">好み${questions.filter(q=>q.type==='preference').length}問と、観に行く地域・日程${questions.filter(q=>q.type!=='preference').length}問です。分からない問いは「まだ分からない」で進めます。登録は不要です。回答は保存も送信もしません。</p>
<section id="quiz" aria-label="${questions.length}問の神楽好み診断"><button type="button" class="btn" id="quiz-start" hidden>${questions.length}問の診断をはじめる</button>
<noscript><p>診断にはJavaScriptが必要です。<a href="/calendar.html">公演を探す</a>・<a href="/guide.html">はじめての神楽ガイド</a>もご利用ください。</p></noscript>
<form id="quiz-form" hidden><p id="quiz-progress" aria-live="polite"></p><fieldset id="quiz-field"></fieldset><p id="quiz-error" role="alert"></p><div class="quiz-actions"><button type="button" class="btn ghost" id="quiz-back">前へ戻る</button><button type="submit" class="btn" id="quiz-next">次へ</button></div></form>
<section id="quiz-result" aria-label="おすすめの結果" hidden></section></section>
<section class="quiz-about" aria-labelledby="quiz-about-title"><h2 id="quiz-about-title">診断のしくみ</h2>
<p>結果には、好みと重なった特徴と、そのもとになった解説の文を出します。点数や一致率は出しません。地域と日程は、観に行ける公演を探すためだけに使います。</p>
<h3>診断の対象(${traditions.length}種類)</h3><div class="taglist">${traditions.map(t=>kaguras.includes(t.kind)?`<a class="tag" href="${kaguraHref(t.kind)}">${esc(t.kind)}</a>`:`<span class="tag">${esc(t.kind)}</span>`).join('')}</div>
<p class="meta">解説のない神楽は、まだ診断の対象に入っていません。すべての神楽の公演は<a href="/calendar.html">公演カレンダー</a>から探せます。</p></section>
<script id="quiz-data" type="application/json">${quizData}</script><script defer src="/quiz-app.js?v=${quizJsVersion}"></script>`
}));

// ---------- 地図 (Leaflet + 国土地理院の淡色地図) ----------
// 会場の一覧: 会場ごとにまとめ、その下に、開催(日付つき)と定期公演を並べる。会場の並びは、北の県から
const venueList = () => {
  const groups = new Map();
  for (const x of [...upcoming, ...regular]) {
    const k = `${x.prefecture}|${x.city ?? ""}|${x.venue ?? ""}`;
    if (!groups.has(k)) groups.set(k, { pref: x.prefecture, city: x.city ?? "", venue: x.venue ?? "", items: [] });
    groups.get(k).items.push(x);
  }
  const list = [...groups.values()].sort((a, b) => byPref(a.pref, b.pref) || a.city.localeCompare(b.city, "ja"));
  if (!list.length) return "";
  // 公演は1件ずつカード(日付・公演名・会場だけ。公演検索の結果と同じ形。2026-11-16 運営者の依頼)。定期公演の日付の段は、ほかの一覧の定期公演のカードと同じ
  const item = (x) => {
    const date = x.start
      ? (() => { const p = parts(x.start); return `<small>${p.mo}月</small><b>${p.d}</b><small>${WD[p.wd]}曜</small>`; })()
      : `<small>定期</small><b>${regPause(x) ? "休演中" : esc(x.badge || "毎")}</b>`;
    return `<li class="card${x.start ? "" : " reg"}"><div class="date">${date}</div><div><h3><a href="/${x.start ? "events" : "regular"}/${x.id}.html">${namePh(x.name)}</a></h3><div class="meta event-facts"><div><span class="k">会場:</span><span>${x.venue ? esc(x.venue) : '<span class="tbd">未確認</span>'}</span></div></div></div></li>`;
  };
  // 県ごとに折りたたむ(長い一覧を、開いた県だけ見せる)。会場名のボタン(地図をその場所へ動かす)は、カードの上にそのまま置く
  const prefsIn = [...new Set(list.map((g) => g.pref))];
  const venue = (g) => `<li><button type="button" class="vjump" data-k="${esc(`${g.pref}|${g.city}|${g.venue}`)}" disabled>${esc(g.venue || g.city)}</button><span class="meta"> ${esc(g.pref)}${esc(g.city)}</span><ol class="fcards vitems">${g.items.map(item).join("")}</ol></li>`;
  return `<h2>会場の一覧</h2><p class="meta">会場名を押すと、地図がその場所へ移動します。</p>${prefsIn.map((p) => { const gs = list.filter((g) => g.pref === p); return `<details class="rgroup"><summary>${esc(p)} <span class="meta">${gs.length}会場</span></summary><ul class="venuelist">${gs.map(venue).join("")}</ul></details>`; }).join("")}`;
};
write("dist/map.html", layout({
  title: `神楽の開催地マップ | 会場を地図で探す | ${cfg.siteName}`,
  desc: fillDesc(`これから開催される神楽と、毎晩・毎週の定期公演の会場を地図で探せます。${[...new Set([...upcoming, ...regular].map((e) => e.prefecture))].slice(0, 5).join("・")}など、${upcoming.length + regular.length}件の会場を掲載しています。`, ["地図の印から、各公演の日時・会場と公式情報を確かめられます。", "旅先の近くで開かれる神楽を探すときにも便利です。"]),
  path: "/map.html", active: "/map.html",
  head: LEAFLET,
  ld: [crumbsLd([["ホーム", "/"], ["地図で探す"]]), itemListLd("神楽の開催会場", [...upcoming.map((e) => ({ href: `/events/${e.id}.html`, name: e.name })), ...regular.map((r) => ({ href: `/regular/${r.id}.html`, name: r.name }))])].filter(Boolean),
  body: `${crumbNav([["ホーム", "/"], ["地図で探す"]])}${hero("地図で探す", "これから開催される神楽と、定期公演の会場を地図で探せます。現在地から近い順にも探せます。")}
<div class="nearbar"><button type="button" class="btn" id="nearme" hidden>現在地から近くの開催を探す</button></div>
<p class="meta" id="nearmsg" aria-live="polite"></p>
<div class="mapbox"><div id="map" role="region" aria-label="開催場所の地図"></div><button type="button" class="maplock" id="maplock" aria-pressed="false" hidden>地図を動かす</button></div>
<p class="legend meta"><span><span class="pin ev"></span>日付のある開催</span><span><span class="pin reg"></span>定期公演</span><span><span class="pin mix"></span>両方</span><span>数字は、同じ場所での件数です。</span></p>
<p class="meta" id="mapmsg" aria-live="polite"></p>
<p class="meta">地図: <a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">国土地理院(淡色地図)</a></p>
<section id="nearlist" class="nearbox" aria-labelledby="near-h" hidden></section>${adSlot(cfg.adsense.slotList)}
${venueList()}
${prStripFor("/map.html")}
${clientJs("map")}`,
}));

// ---------- 公演検索(/calendar.html。URL は前のカレンダーのまま) ----------
// 「いつ」(今週末・今月・来月・日付の範囲)と「どこ」(地方 → 都道府県)で、開催予定を絞り込む。条件は URL に残す(共有・戻るで同じ結果)
// 地方・都道府県の選択肢: 開催のある県([県, 終わった開催だけか])。終わった開催だけの県(data-past)は、「終了した開催も含める」のときだけ選べる
// (2026-11-18 運営者の指摘「終了した開催にチェックしても、長崎県が出てこない」。以前は開催予定のある県だけだった)
const finderPrefs = REGIONS.map(([r, ps]) => [r, ps.filter((p) => events.some((e) => e.prefecture === p)).map((p) => [p, !upcoming.some((e) => e.prefecture === p)])]).filter(([, ps]) => ps.length);
// 検索の結果の途中にはさむ帯(スクリプトの中に文字として持つ。「<」は、スクリプトの終わりと見まちがえられないように書き換える)。
// 帯の形は、1〜4本目(公演の掲載・宿・協賛のご案内・体験と行き方)と、5本目からの形(先頭のバナーをずらした数だけ)を持つ。先頭のマス(@LEAD@: 直前の5件に当てはまる協賛)と帯の番号(@N@)は、ブラウザで検索の結果から入れる(inlist-pr.mjs の inlistLead を、そのままスクリプトに入れる)
const jsVal = (v) => JSON.stringify(v).replace(/</g, "\\u003c");
const finderBannerN = rakutenOn ? stripIdsFor("/calendar.html").filter((id) => !RAIL_BANNERS.find((b) => b.id === id)?.vc).length : 0;
// 帯には1個だけ出すので、形ごとに「先頭のマスを入れる形(l)」と「バナーだけの形(b。先頭のマスがないとき)」を持つ
const finderStrips = jsVal(Array.from({ length: INLIST_THEMES.length + finderBannerN }, (_, k) => ({ l: inlistStrip("/calendar.html", k, { lead: ["@LEAD@"], tag: "list@N@", land: true }), b: inlistStrip("/calendar.html", k, { tag: "list@N@", land: true }) })));
// 契約中の協賛が当てはまる開催だけ(開催のID → 協賛のマス)。協賛がなければ空
const finderSponsors = jsVal(Object.fromEntries(upcoming.map((e) => [e.id, listSponsorTile(sponsorsNow, "event", e, { esc })]).filter(([, h]) => h)));
const finderLead = `var LO={sponsorTile:function(x){return SP[x.id]||''}},SP=${finderSponsors};
${inlistLead}`;
write("dist/calendar.html", layout({
  title: `日付・会場・キーワードから神楽を探す | 開催日程の検索 | ${cfg.siteName}`,
  desc: clip(`全国の神楽の開催予定を、公演名・会場・市町村・出演団体のキーワードと、日付・地域で絞り込めます。今週末・今月の開催もすぐに探せます。公式情報をもとに日程を掲載しています。`),
  path: "/calendar.html", active: "/calendar.html", alts: [["en", "/en/calendar.html"]], ld: crumbsLd([["ホーム", "/"], ["公演検索"]]),
  body: `${crumbNav([["ホーム", "/"], ["公演検索"]])}${hero("公演検索")}
<details class="filter-box" open hidden><summary><span id="conditions">条件を選ぶ</span></summary>
<form class="finder" id="finder" role="search" aria-label="開催を探す" hidden>
<div class="fpanel" id="panel-dp">
<fieldset><legend>いつ</legend><div class="regions" role="group" aria-label="期間"><button type="button" data-w="all" aria-pressed="true">すべて</button><button type="button" data-w="weekend" aria-pressed="false">今週末</button><button type="button" data-w="month" aria-pressed="false">今月</button><button type="button" data-w="next" aria-pressed="false">来月</button><button type="button" data-w="range" aria-pressed="false">日付を指定</button></div>
<div class="range" id="range" hidden><label><input type="date" id="from" aria-label="いつから"> から</label><label><input type="date" id="to" aria-label="いつまで"> まで</label></div></fieldset>
<fieldset><legend>どこ</legend><div class="where"><label for="region" class="sr">地方</label><select id="region"><option value="">全国</option>${finderPrefs.map(([r, ps]) => `<option value="${r}"${ps.every(([, past]) => past) ? ' data-past="1"' : ""}>${r}</option>`).join("")}</select>
<label for="pref" class="sr">都道府県</label><select id="pref"><option value="">すべての都道府県</option>${finderPrefs.map(([r, ps]) => ps.map(([p, past]) => `<option value="${p}" data-r="${r}"${past ? ' data-past="1"' : ""}>${p}</option>`).join("")).join("")}</select></div></fieldset>
</div>
<div class="fpanel keyword" id="panel-kw"><label for="keyword">キーワード</label><input type="search" id="keyword" enterkeyhint="search" name="q" maxlength="100" placeholder="公演名・会場・市町村・神楽団名" aria-describedby="keyword-help"><p class="meta" id="keyword-help">スペースで区切ると、複数の言葉で絞り込めます。</p></div>
<p class="fpast"><label><input type="checkbox" id="past"> 終了した開催も含める</label></p>
<p class="freset" hidden><button type="button" class="linkbtn" id="reset">条件をリセット</button></p>
</form></details>
<p class="count" id="count" tabindex="-1" aria-live="polite"></p>
<div class="results" id="results" aria-label="当てはまる開催"></div>
<div id="weekend-empty" hidden><p><a class="btn" href="/weekend.html">今週末の定期公演の案内も見る</a></p><p class="meta">定期公演は、別の一覧にまとめています。公演日は、主催者の最新案内でご確認ください。</p></div>
<p class="meta" id="regular-tip">定期公演は、<a href="/weekend.html">今週末の神楽</a>・<a href="/this-month.html">今月の神楽</a>のページにまとめています。</p>
${adSlot(cfg.adsense.slotList)}
${furusatoNational(upcoming, "calendar_furusato")}
${prStripFor("/calendar.html")}${months.length ? `<h2>月ごとの一覧</h2>${monthLinks()}` : ""}
<p><a class="btn ghost gcal" href="${GCAL_SUBSCRIBE}" target="_blank" rel="noopener">すべての開催をGoogleカレンダーに追加</a></p>
<p class="meta">新しい開催も自動で反映されます。</p>
<script>
(function(){
var f=document.getElementById('finder'),out=document.getElementById('results'),cnt=document.getElementById('count');
var rg=document.getElementById('region'),pf=document.getElementById('pref'),fr=document.getElementById('from'),to=document.getElementById('to'),rangeBox=document.getElementById('range'),rs=document.getElementById('reset');
var kw=document.getElementById('keyword'),pastBox=document.getElementById('past');
function normalize(v){return String(v||'').normalize('NFKC').toLowerCase().trim()}
var list=[],loaded=false,failed=false,when='all',regionOf=Object.create(null);
var strips=${finderStrips},EVERY=${STRIP_EVERY};
var THEMES=${INLIST_THEMES.length};
[].forEach.call(pf.options,function(o){if(o.value)regionOf[o.value]=o.dataset.r});
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var WD=['日','月','火','水','木','金','土'];
${finderLead}
f.hidden=false;
// 期間: [はじめ, おわり](日付の文字列。空は「制限なし」)。今週末は、土曜と日曜(日曜に見たときは、その日だけ)
function span(){
  // 端末の時間帯に依存させず、一覧と同じ日本時間・祝日・連休の定義を用いる。
  if(when==='weekend')return['${wk.start}','${wk.end}'];
  if(when==='month')return['${today}','${monthEnd}'];
  if(when==='next')return['${nextMk}-01','${lastOfMonth(nextMk)}'];
  if(when==='range')return[fr.value||'',to.value||''];
  return['',''];
}
// 地方を選ぶと、都道府県の選択肢を、その地方だけにする。終わった開催だけの地方・県(data-past)は、「終了した開催も含める」のときだけ選べる
function syncPrefs(){
  var p=pastBox.checked;
  [].forEach.call(rg.options,function(o){if(o.value)o.hidden=o.disabled=!!o.dataset.past&&!p});
  if(rg.value&&rg.options[rg.selectedIndex].disabled)rg.value='';
  [].forEach.call(pf.options,function(o){if(o.value)o.hidden=o.disabled=(!!rg.value&&o.dataset.r!==rg.value)||(!!o.dataset.past&&!p)});
  if(pf.value&&(pf.options[pf.selectedIndex].disabled||regionOf[pf.value]!==rg.value&&rg.value))pf.value='';
}
function draw(){
  var sp=span(),a=sp[0],b=sp[1],words=normalize(kw.value).split(/\\s+/).filter(Boolean),withPast=pastBox.checked;
  // 終了した開催は「終了した開催も含める」のときだけ(2026-11-18 運営者の依頼)。これからの開催の後ろに、新しい順で分けて出す
  var all=list.filter(function(x){
    if(!x.up&&!withPast)return false;
    var s=x.start.slice(0,10),e=(x.end||x.start).slice(0,10);
    if(words.length){var text=normalize([x.name,x.kagura,x.prefecture,x.city,x.venue,x.description].join(' '));if(!words.every(function(w){return text.indexOf(w)>=0}))return false}
    if(a&&e<a)return false;if(b&&s>b)return false;
    if(pf.value)return x.prefecture===pf.value;
    if(rg.value)return regionOf[x.prefecture]===rg.value;
    return true;
  });
  var hit=all.filter(function(x){return x.up}),done=all.filter(function(x){return !x.up}).reverse();
  // 月ごとに折りたたむ(最初の月だけ開く)
  var groups=[],byM={};hit.forEach(function(x){var m=x.start.slice(0,7);if(!byM[m]){byM[m]=[];groups.push(m)}byM[m].push(x)});
  // 帯の番号は、月をまたいで通して数える(都道府県のページ・トップと同じ。月ごとに1本目に戻ると、同じ「公演を掲載しませんか」が何度も出る。2026-11-15 の監査)
  var K=0,TOT=groups.reduce(function(n,m){return n+Math.max(0,Math.floor((byM[m].length-1)/EVERY))},0);
  out.innerHTML=groups.map(function(m,i){return '<details class="rgroup"'+(i?'':' open')+'><summary>'+(+m.slice(0,4))+'年'+(+m.slice(5,7))+'月 <span class="meta">'+byM[m].length+'件</span></summary><ol class="fcards">'+rows(byM[m])+'</ol></details>'}).join('')
    +(done.length?'<details class="rgroup rpast"'+(groups.length?'':' open')+'><summary>終了した開催 <span class="meta">'+done.length+'件</span></summary><ol class="fcards">'+done.map(row).join('')+'</ol></details>':'');
  window.dispatchEvent(new Event("kagura:results-ready"));
  // 5件ごとに、帯をはさむ(その月に、まだ続きがあるときだけ)
  // 帯の先頭には、その帯の直前の5件に合わせた宿・協賛を入れる。帯の番号(list1・list2…)は、クリックの名前に入る
  function rows(xs){var o='',tot=TOT;xs.forEach(function(x,i){o+=row(x);if(strips.length&&(i+1)%EVERY===0&&i+1<xs.length){var k=K++,its=xs.slice(i+1-EVERY,i+1).map(function(y){return{prefecture:y.prefecture,city:y.city,day:y.start.slice(0,10),id:y.id}}),h=inlistLead(its,k,tot,LO)[0]||'',s=strips[k<THEMES?k:THEMES+(k-THEMES)%Math.max(1,strips.length-THEMES)],v=s?(h?s.l:s.b):'';if(v)o+='<li class="pr-li">'+v.replace(/@N@/g,String(k+1)).replace('@LEAD@',function(){return h})+'</li>'}});return o}
  // 時刻が未確認なら、内部の仮の開始時刻は出さない。
  function row(x){var d=new Date(+x.start.slice(0,4),+x.start.slice(5,7)-1,+x.start.slice(8,10));
    return '<li class="card'+(x.up?'':' past')+'"><div class="date"><small>'+(d.getMonth()+1)+'月</small><b>'+d.getDate()+'</b><small>'+WD[d.getDay()]+'曜</small></div><div><h3><a href="/events/'+esc(x.id)+'.html">'+esc(x.name)+'</a></h3><p class="hit-when">'+esc([x.prefecture,x.city].filter(Boolean).join(' '))+'　'+esc(x.timeUnknown?(x.annual?'例年の日程・':'')+'時刻未確認':(x.sessions||[]).length?x.sessions.join('・'):x.start.slice(11,16)+(x.endEstimated && x.end?'〜'+x.end.slice(11,16)+'(終演予定)':''))+(!x.timeUnknown&&x.timeNotice?'<br>'+esc(x.timeNotice):'')+(x.ticketNote?'<br>'+esc(x.ticketNote):'')+'</p><div class="meta event-facts"><div><span class="k">会場:</span><span>'+(x.venue?esc(x.venue):'<span class="tbd">未確認</span>')+'</span></div></div>'+(x.up?'':'<p class="meta past-note">'+(+x.start.slice(0,4))+'年の開催(終了)</p>')+'</div></li>'}
  cnt.textContent=failed?'開催情報を読み込めませんでした。時間をおいて再読み込みしてください。':!loaded?'読み込んでいます…':withPast&&all.length?'これからの開催 '+hit.length+'件・終了した開催 '+done.length+'件':hit.length?'当てはまる開催 '+hit.length+'件':'条件に合う日付付きの公演情報はありません。キーワードや期間を変えてみてください。'+(withPast?'':'終わった開催は「終了した開催も含める」で探せます。');
  var weekendEmpty=loaded&&!failed&&!all.length&&!words.length&&when==='weekend';
  document.getElementById('weekend-empty').hidden=!weekendEmpty;
  document.getElementById('regular-tip').hidden=weekendEmpty;
  var q=new URLSearchParams();if(kw.value.trim())q.set('q',kw.value.trim());if(when!=='all')q.set('when',when);if(when==='range'){if(fr.value)q.set('from',fr.value);if(to.value)q.set('to',to.value)}if(rg.value)q.set('region',rg.value);if(pf.value)q.set('pref',pf.value);
  if(withPast)q.set('past','1');
  var s=q.toString();try{history.replaceState(null,'',location.pathname+(s?'?'+s:''))}catch(e){}
  rs.parentNode.hidden=!s;
  var period=when==='range'?(fr.value && fr.value===to.value?fr.value:(fr.value||'')+'〜'+(to.value||'')):when==='all'?'':f.querySelector('[data-w="'+when+'"]').textContent;
  document.getElementById('conditions').textContent=[period,pf.value||rg.value,kw.value.trim(),withPast?'終了分を含む':''].filter(Boolean).join(' ・ ')||'条件を選ぶ';
}
function setWhen(v){when=v;[].forEach.call(f.querySelectorAll('[data-w]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.w===v))});rangeBox.hidden=v!=='range'}
f.addEventListener('click',function(ev){var b=ev.target.closest('[data-w]');if(!b)return;setWhen(b.dataset.w);draw();if(when==='range'&&!fr.value){fr.focus();try{fr.showPicker()}catch(e){}}});
rs.addEventListener('click',function(){setWhen('all');rg.value='';pf.value='';fr.value='';to.value='';kw.value='';pastBox.checked=false;syncPrefs();draw();f.querySelector('[data-w=all]').focus()});
kw.addEventListener('input',function(ev){if(!ev.isComposing)draw()});
kw.addEventListener('compositionend',draw);
rg.addEventListener('change',function(){syncPrefs();draw()});
pf.addEventListener('change',function(){if(pf.value)rg.value=regionOf[pf.value];syncPrefs();draw()});
fr.addEventListener('change',function(){if(to.value&&fr.value&&to.value<fr.value)to.value=fr.value;draw()});
to.addEventListener('change',function(){if(fr.value&&to.value&&fr.value>to.value)fr.value=to.value;draw()});
f.addEventListener('submit',function(ev){ev.preventDefault();draw();cnt.focus()});
pastBox.addEventListener('change',function(){syncPrefs();draw()});
// URL の条件を戻す(共有されたリンク・戻る)
var u=new URLSearchParams(location.search),okDate=function(v){return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v||'')};
kw.value=(u.get('q')||'').slice(0,100);
if(['weekend','month','next','range'].indexOf(u.get('when'))>=0)setWhen(u.get('when'));
if(okDate(u.get('from')))fr.value=u.get('from');if(okDate(u.get('to')))to.value=u.get('to');
if(fr.value && to.value && fr.value>to.value){var temp=fr.value;fr.value=to.value;to.value=temp}
if(u.get('region')&&[].some.call(rg.options,function(o){return o.value&&o.value===u.get('region')}))rg.value=u.get('region');
if(regionOf[u.get('pref')]){pf.value=u.get('pref');rg.value=regionOf[pf.value]}
if(u.get('past')==='1')pastBox.checked=true;
syncPrefs();draw();
f.parentNode.open=rs.parentNode.hidden;
f.parentNode.hidden=false;
fetch('/events.json').then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(l){list=l.sort(function(a,b){return a.start<b.start?-1:a.start>b.start?1:0});loaded=true;draw()}).catch(function(){failed=true;draw()});
})();
</script>`,
}));

// ---------- 神楽の種類 一覧 + 個別 ----------
// 一覧の名前は「流派・系統」とは呼ばない(2026-11-26)。名前の性格の断り書きは、読む人に要らない説明なので出さない(2026-12-20 運営者の依頼)
write("dist/kagura/index.html", layout({
  title: `神楽の種類一覧 | 地域・行事から探す | ${cfg.siteName}`,
  // 説明文: 「神楽 種類」「神楽 種類 一覧」で探す人に、先に「一覧」と数を答える。例に挙げるのは、これからの開催・定期公演の多い神楽(以前は並びの先頭=北の神楽で、知られた名前が出なかった。SEO-20261124-4)
  desc: fillDesc(`神楽の種類一覧。${[...kaguras].sort((a, b) => [...upcoming, ...regular].filter((x) => x.kagura === b).length - [...upcoming, ...regular].filter((x) => x.kagura === a).length).slice(0, 4).join("・")}など${kaguras.length}種類の特徴と、開催日程・定期公演を探せます。`, ["地方ごとに、北から南へ並べています。", "公式情報をもとに、出典と確認日をつけて掲載しています。"]),
  path: "/kagura/", active: "/kagura/", alts: [["en", "/en/kagura.html"]],
  ld: crumbsLd([["ホーム", "/"], ["神楽の種類"]]),
  // 地方ごとの見出しで区切る(北から南へ。並び順はこれまでと同じ)。「どこの神楽か」を見出しで拾えるようにし、先頭に地方への近道を置く
  body: `${crumbNav([["ホーム", "/"], ["神楽の種類"]])}${hero("神楽の種類", "地域や行事ごとの神楽から、開催情報を探せます。")}${(() => {
    const kcard = (k) => `<div class="card"><div><h3><a href="${kaguraHref(k)}">${esc(k)}</a></h3>${kaguraInfo[k]?.tagline ? `<p class="tagline">${esc(kaguraInfo[k].tagline)}</p>` : ""}<div class="meta">${countLine(upcoming.filter((e) => e.kagura === k).length, regular.filter((r) => r.kagura === k).length)}</div></div></div>`;
    const groups = [...REGIONS.map(([r]) => [r, kaguras.filter((k) => regionOf(kaguraHome(k)) === r)]), ["そのほか", kaguras.filter((k) => !REGIONS.some(([r]) => regionOf(kaguraHome(k)) === r))]].filter(([, ks]) => ks.length);
    if (!groups.length) return empty("掲載中の神楽の種類は、まだありません。");
    const jump = groups.length > 1 ? `<nav class="kagura-regions chiprow" aria-label="地方へ移動"><span class="meta">地方から探す</span>${groups.map(([r], i) => `<a class="chip" href="#kagura-region-${i + 1}">${esc(r)}</a>`).join("")}</nav>` : "";
    return jump + groups.map(([r, ks], i) => `<section class="kagura-region" aria-labelledby="kagura-region-${i + 1}"><h2 id="kagura-region-${i + 1}">${esc(r)}の神楽</h2><div class="cardgrid">${ks.map(kcard).join("")}</div></section>`).join("");
  })()}${prStripFor("/kagura/")}${adSlot(cfg.adsense.slotList)}`,
}));
// タイトルに入れる年(「◯◯神楽 2026」のような検索に合わせる)。これからの開催の年の範囲。なければ今年
// 題・説明文の年(冬の神楽は、10〜12月に今年〜翌年。scripts/lib/dates.mjs の titleYears。SEO-20261220-3)
const yearsOf = (list) => titleYears(list.map((e) => e.start), nowJst);
// 開催の月の範囲(「2026年11月〜2027年1月」。同じ月だけなら「2026年12月」と1回だけ書く)
const monthSpan = (list) => { if (!list.length) return ""; const ks = list.map((e) => ym(e.start)).sort(), a = ks[0], b = ks[ks.length - 1]; return a === b ? monthLabel(a) : `${monthLabel(a)}〜${monthLabel(b)}`; };
// 市区町村の名前から、郡の部分を除く(「北設楽郡東栄町」→「東栄町」)
const townOf = (city = "") => city.replace(/^.+?郡/, "");
// 「11月13日 小林」のように、日付と、名前のかっこ内の地区名(町名は除く)を並べる
const districtOf = (e, town) => (e.name.match(/[(（]([^()（）]+)[)）]$/)?.[1] ?? "").replace(town, "").trim();
// 毎年決まった奉納日(鷲宮催馬楽神楽など。SEO-20261117-2): 冒頭の「〇〇とは」の中に、日と祭礼の表。
// 掲載中の開催(match の語を名前に含む、いちばん近いもの)があれば、その日付と開催ページへのリンクを添える。公式で確かめた日だけを data/kagura-info.json の fixedDays に書く
const fixedDayEvent = (it, list) => (it.match ? list.find((e) => e.name.includes(it.match)) : undefined);
const fixedDaysHtml = (info, list) => {
  const d = info?.fixedDays;
  if (!d?.items?.length) return "";
  const rows = d.items.map((it) => {
    const ev = fixedDayEvent(it, list);
    return `<tr><th scope="row">${esc(it.date)}</th><td><b>${esc(it.name)}</b>${it.note ? `<span class="fd-note">${esc(it.note)}</span>` : ""}${ev ? `<a class="textlink fd-next" href="/events/${esc(ev.id)}.html">${cl(`${dayLabel(ev.start.slice(0, 10))}の開催を見る`)}</a>` : ""}</td></tr>`;
  }).join("");
  const src = d.source?.url ? `<p class="meta">出典: <a href="${esc(d.source.url)}" target="_blank" rel="noopener">${esc(d.source.name)}</a>${d.checked ? `(${esc(jpDate(d.checked))}確認)` : ""}</p>` : "";
  return `<section class="fixed-days" aria-labelledby="k-days"><h3 id="k-days">${esc(d.heading)}</h3><table class="info fd-table">${rows}</table>${d.note ? `<p class="fd-lead">${cl(d.note)}</p>` : ""}${src}</section>`;
};
// 説明文の {next}: 掲載中のいちばん近い奉納日(「次は12月1日(火)の大酉祭。」)。なければ消す
const fixedNextText = (info, list) => {
  const ev = list[0], it = ev && info?.fixedDays?.items?.find((x) => fixedDayEvent(x, [ev]));
  return ev && it ? `次は${mdw(ev.start.slice(0, 10))}の${it.name}。` : "";
};
// 来年の日付だけ年を付ける(「11月27日(金)」「2027年1月2日(土)」)
const dayShort = (d) => dayLabel(d, d.slice(0, 4) !== today.slice(0, 4));
const startTime = (e) => (e.timeUnknown ? "" : `${e.start.slice(11, 16)}〜`);
// 説明文の {upcoming}: 掲載中のいちばん近い開催(同じ名前・会場で続く日は、まとめて書く)。なければ消す(SEO-20261123-2)
// 例: 「次に観られるのは11月27日(金)・11月28日(土)18:00〜、厚木市の神奈川工科大学厚木市子ども科学館。」
const upcomingText = (list) => {
  const ev = list[0];
  if (!ev) return "";
  const same = list.filter((e) => e.name === ev.name && e.venue === ev.venue).slice(0, 3);
  const place = [townOf(ev.city ?? ""), (ev.venue ?? "").replace(/[(（].*$/, "")].filter(Boolean).join("の");
  return `次に観られるのは${same.map((e) => mdw(e.start.slice(0, 10))).join("・")}${same.every((e) => startTime(e) === startTime(ev)) ? startTime(ev) : ""}${place ? `、${place}` : ""}。`;
};
// 説明文の {counts}: 「開催予定19件・定期公演5件」(SEO-20261123-3)
const countsText = (list, reg) => [list.length ? `開催予定${list.length}件` : "", reg.length ? `定期公演${reg.length}件` : ""].filter(Boolean).join("・");
// 「次に観られる公演」(seo.nextBox): 冒頭の「〇〇とは」の段の中に、近い開催を3件まで。日時・名前(開催ページへ)・会場(SEO-20261123-2)
const nextShowsHtml = (list) => {
  const xs = list.slice(0, 3);
  if (!xs.length) return "";
  return `<section class="next-shows" aria-labelledby="k-next"><h3 id="k-next">次に観られる公演</h3><ul>${xs.map((e) => `<li><b>${nobr(esc(dayShort(e.start.slice(0, 10))))}${startTime(e) ? ` ${esc(startTime(e))}` : ""}</b><a href="/events/${esc(e.id)}.html">${esc(e.name)}</a><span class="ns-where">${esc([e.venue, e.city].filter(Boolean).join("・"))}</span></li>`).join("")}</ul>${list.length > xs.length ? `<p class="meta">ほかの${list.length - xs.length}件は、下の「開催予定」に載せています。</p>` : ""}</section>`;
};
// 「毎晩の公演と予約」(seo.regularBox): 冒頭の「〇〇とは」の段の中に、定期公演の曜日・時刻・料金と、予約の流れへの近道(SEO-20261124-3)。
// 「高千穂神楽 予約」で種類のページに来た人を、予約の答えのある定期公演のページへ渡す
const regularBoxHtml = (reg) => {
  if (!reg.length) return "";
  const head = reg.length === 1 && reg[0].badge ? `${reg[0].badge}の公演と予約` : "定期公演と予約";
  return `<section class="next-shows reg-box" aria-labelledby="k-reg"><h3 id="k-reg">${esc(head)}</h3><ul>${reg.map((r) => `<li><b>${esc(regPause(r) || r.schedule)}</b><a href="/regular/${esc(r.id)}.html">${esc(r.name)}</a>${r.fee ? `<span class="ns-where">${esc(r.fee)}</span>` : ""}${r.bookingFlow ? `<a class="textlink" href="/regular/${esc(r.id)}.html#booking-flow-h">予約と当日の流れを見る</a>` : ""}</li>`).join("")}</ul></section>`;
};
// 月ごとの日程の表(seo.monthTable): 冒頭の「〇〇とは」の段の中に、これからの開催を月ごとに1行、その下に定期公演の曜日・時刻(SEO-20261123-3)
const monthTableHtml = (k, list, reg) => {
  if (!list.length && !reg.length) return "";
  const dayOf = (e) => { const d = e.start.slice(0, 10); return `${+d.slice(8, 10)}日(${WD[new Date(d + "T00:00:00Z").getUTCDay()]})`; };
  const rows = [...new Set(list.map((e) => ym(e.start)))].map((key) => `<tr><th scope="row">${esc(monthLabel(key))}</th><td><ul class="ms-list">${list.filter((e) => ym(e.start) === key).map((e) => `<li><span class="ms-day">${esc(dayOf(e))}${startTime(e) ? ` ${esc(startTime(e))}` : ""}</span><a href="/events/${esc(e.id)}.html">${esc(e.name)}</a><span class="ms-where">${esc(townOf(e.city ?? ""))}</span></li>`).join("")}</ul></td></tr>`).join("");
  const regRows = reg.map((r) => `<tr><th scope="row"><a href="/regular/${esc(r.id)}.html">${esc(r.name)}</a></th><td>${esc(regPause(r) || r.schedule)}<span class="ms-where">${esc(townOf(r.city ?? ""))}</span></td></tr>`).join("");
  return `<section class="month-schedule" aria-labelledby="k-months">${list.length ? `<h3 id="k-months">${esc(k)}スケジュール(${esc(monthSpan(list))})</h3><div class="tablewrap"><table class="info ms-table">${rows}</table></div>` : ""}${reg.length ? `<h3${list.length ? "" : ' id="k-months"'}>毎週・毎月の定期公演</h3><div class="tablewrap"><table class="info ms-table ms-reg">${regRows}</table></div>` : ""}<p class="meta">掲載している分の日程です。演目・出演や、中止・変更は、各ページの公式情報で確かめてください。</p></section>`;
};
// 県のページを作る県(これまでの開催も含めて、1件でも載せたことのある県)
const prefPageSet = new Set([...events, ...regular].map((e) => e.prefecture));
for (const k of kaguras) {
  const list = upcoming.filter((e) => e.kagura === k), reg = regular.filter((r) => r.kagura === k);
  const first = [...events, ...regular].find((e) => e.kagura === k);
  // 宿・ふるさと納税の県: これからの開催の県 → 定期公演の県 → その神楽の地元の県(kaguraHome)。
  // 以前は「最初に見つかった記録(終了した開催を含む)」の県で、南部神楽・番楽が「東京都の宿」になっていた(2026-11-15 の監査)
  const homePref = list[0]?.prefecture ?? reg[0]?.prefecture ?? kaguraHome(k) ?? first.prefecture;
  const info = kaguraInfo[k], seo = info?.seo ?? {};
  // この神楽を観られる(観られた)県のページ(ほかの探し方の先頭)。これからの開催・定期公演・これまでの開催の県と、地元の県。
  // 種類と県のページを互いにつなぐ(SEO-20261124-2。以前は種類 → 県のリンクが無く、秋田・長崎・静岡の県のページは一覧からしか辿れなかった)
  const kindPrefs = [...new Set([...list, ...reg, ...events.filter((e) => e.kagura === k), { prefecture: kaguraHome(k) }].map((x) => x.prefecture))].filter((p) => prefPageSet.has(p)).sort(byPref);

  // 開催予定がないとき: 次の日程の案内・近くの開催・これまでの開催
  const none = list.length + reg.length === 0;
  const past = pastRecords(events.filter((e) => e.kagura === k));
  const when = list.length ? `${monthSpan(list)}の開催${list.length}件` : "";
  // 町ごとに分けて見せる神楽(花祭など)。開催のある町だけを、題・説明・見出しに出す(開催のない町の名前で、検索の人を呼ばない)
  const townGroups = (seo.towns ?? []).map((t) => [t, list.filter((e) => townOf(e.city) === t)]).filter(([, xs]) => xs.length);
  const grouped = townGroups.length && townGroups.reduce((n, [, xs]) => n + xs.length, 0) === list.length;
  const townLead = grouped ? townGroups.map(([t, xs]) => `${t}: ${xs.map((e) => `${+e.start.slice(5, 7)}/${+e.start.slice(8, 10)}${districtOf(e, t) ? " " + districtOf(e, t) : ""}`).join("、")}`).join("。") + "。" : "";
  // 日程の一覧は別のページ(県のページ)が受け持つ神楽: 説明を先に、日程へのリンクを目立たせる(同じ検索語で2ページが競らないように)
  const hub = seo.scheduleHub && [...events, ...regular].some((e) => e.prefecture === seo.scheduleHub) ? seo.scheduleHub : "";
  const kAll = events.filter((e) => e.kagura === k), season = seasonLabel(seasonYear(kAll, list)), townNames = townGroups.map(([t]) => t).join("・") || first.city;
  const title = seo.title ? seo.title.replace("{years}", yearsOf(list).replace(/年$/, "")).replace("{season}", season).replace("{towns}", townNames) : `${k}の日程【${yearsOf(list)}】公演・開催情報`;
  // 一覧の途中の帯(スマホなど、両サイドのPR枠が出ない画面だけ。都道府県のページと同じく、開催予定と定期公演を通して5件ごと。2026-11-15 の監査)
  const kOrder = grouped ? townGroups.flatMap(([, xs]) => xs) : foldSeries(list);
  const kAfter = stripAfter([...kOrder.map((e) => listItem(e, e.start.slice(0, 10), "event")), ...reg.map((r) => listItem(r, today, "regular"))], "/kagura/", {});
  // 「神楽の町を応援する」(ふるさと納税)は、都道府県のページと同じく、一覧の途中の最初の月の変わり目(町ごとに分ける神楽は、最初の町のあと)。
  // 月が1つだけなら開催予定の一覧の後、開催予定がなく定期公演だけならその一覧の後(2026-11-15 運営者の依頼「各神楽のページも県のページと同じ並びに」)
  const kFurusato = list.length + reg.length ? furusatoBlock(moreOffers, { prefecture: homePref, towns: [...list, ...reg].map((x) => x.city) }, today, "kagura_furusato") : "";
  const kBoundary = grouped ? (townGroups.length > 1 ? townGroups[0][1].length - 1 : -1) : kOrder.findIndex((e, i) => i + 1 < kOrder.length && kOrder[i + 1].start.slice(0, 7) !== e.start.slice(0, 7));
  const kFurusatoAt = kBoundary >= 0 ? kBoundary : kOrder.length ? kOrder.length - 1 : reg.length - 1;
  const kFurusatoTop = FURUSATO_FIRST_KAGURA.has(k);
  const kAt = (i) => kAfter(i) + (i === kFurusatoAt && !kFurusatoTop ? kFurusato : "");
  const listHtml = grouped
    ? townGroups.map(([t, xs]) => `<section class="town-group" aria-labelledby="town-${esc(t)}"><h3 id="town-${esc(t)}">${esc(t)}の${esc(k)}</h3>${xs.map((e) => card(e, "h4", true, false) + kAt(kOrder.indexOf(e))).join("")}</section>`).join("")
    : list.length ? cardsByMonth(kOrder, false, kAt) : "";
  // 日程の一覧は県のページが受け持つ神楽(seo.scheduleHub): 開催予定の欄の先頭に、県のスケジュールへの入口
  const hubHtml = hub ? `<section class="schedule-hub" aria-label="公演スケジュール"><p>${esc(hub)}の神楽の公演は、月別のスケジュールで探せます。会場・料金・予約の要否もまとめています。</p><a class="btn" href="${prefHref(hub)}">${esc(hub)}の神楽スケジュールを見る</a></section>` : "";
  // 冒頭の要約: 「〇〇とは」と概要(3行ほど)。その下に折り畳みの5つの欄(kaguraFolds)
  // 英語版のページ(訳があるとき)。日本語のページと hreflang で対にし、冒頭の要約の下に小さく案内する
  const enPath = kaguraInfoEn[k] ? enStylePath(k) : null;
  const enLink = enPath ? `<p class="en-link"><a href="${enPath}" hreflang="en" lang="en">In English: ${esc(KAGURA_EN.find((x) => x.key === k).name)}</a></p>` : "";
  const citations = (info?.naming ? `<p class="naming">${cl(info.naming)}</p>` : "") +
    (info?.source ? `<p class="meta">出典: ${esc(info.source)}</p>` : "");
  const summaryHtml = `<section class="about kagura-summary" aria-labelledby="k-about"><h2 id="k-about">${esc(k)}とは</h2>${info?.intro ? `<p>${cl(info.intro)}</p>` : NO_INFO}
${supplement(info?.naming ? "呼び名と出典" : "出典", citations)}${enLink}
${fixedDaysHtml(info, list)}${seo.regularBox ? regularBoxHtml(reg) : ""}
${supplement("直近の日程を確認", seo.nextBox ? nextShowsHtml(list) : "")}
${supplement("月別の早見表", seo.monthTable ? monthTableHtml(k, list, reg) : "")}</section>`;
  const scheduleHtml = `${hubHtml}${k === "庄内神楽" && !none ? upcomingSummary(list, { formatWhen: whenOf, level: "h3" }) : ""}${listHtml}${reg.length ? `${list.length ? `<p class="mhead">毎週・毎晩の定期公演</p>` : ""}${reg.map((r, j) => regCard(r, { withTag: false }) + kAt(kOrder.length + j)).join("")}` : ""}${none ? pendingBlock({ label: k, past, near: nearbyUpcoming([...new Set(past.map((e) => e.prefecture).concat(first.prefecture))]), pastId: "k-past", withKagura: false, h: "h3" }) : pastMore(past, { withKagura: false })}`;
  write(`dist/kagura/${k}.html`, layout({
    title: `${title} | ${cfg.siteName}`,
    desc: fillDesc(seo.desc?.replace("{towns}", townNames).replace("{season}", season).replace("{townLead}", townLead).replace("{next}", fixedNextText(info, list)).replace("{upcoming}", upcomingText(list)).replace("{counts}", countsText(list, reg)).replace("{years}", yearsOf(list).replace(/年$/, "")) ?? (none && past.length ? `${k}の日程。現在の開催予定はありません。直近では${jpDate(past[0].start.slice(0, 10))}に${past[0].name}が開かれました。${info ? info.intro : ""}` : k === "庄内神楽" ? `${k}の日程。${upcomingSummaryDescription(list, { formatWhen: whenOf })}` : grouped ? `${k}${seo.title?.match(/^[^(（]+([(（][^)）]+[)）])/)?.[1] ?? ""}の日程。${townLead}会場・料金をまとめています。${info ? info.intro : ""}` : `${k}の公演日程・会場・料金をまとめています。${when ? when + (reg.length ? "、" : "。") : ""}${reg.length ? "定期公演" + reg.length + "件。" : ""}${info ? info.intro : ""}`), [placesOf([...list, ...reg], true) && `主な開催地は${placesOf([...list, ...reg], true)}です。`, "日時・会場・料金と、公式情報へのリンクを載せています。", info && `${k}の特徴や見どころも紹介しています。`]),
    path: kaguraHref(k), active: "/kagura/", noindex: !kaguraIndexed(k), alts: enPath ? [["en", enPath]] : [],
    ...regionalGuide({
      title: k, crumbs: [["ホーム", "/"], ["神楽の種類", "/kagura/"], [k]],
      prefecture: homePref, kagura: k, list, reg, schedule: "k-schedule",
      // 一言の紹介(tagline)は、すぐ下の「〇〇とは」の概要と同じことを言うので、概要のない種類だけに出す(2026-12-20 運営者の依頼)
      lead: info?.tagline && !info?.intro ? `<p class="lead kagura-lead">${cl(info.tagline)}</p>` : "",
      listings: summaryHtml + supplement("地区別の日程表", districtTableHtml(k, info, kAll, list)) + kaguraFolds(k, info, scheduleHtml),
      after: kFurusatoTop ? kFurusato : "",
      links: kindPrefs.map(p => [prefHref(p), `${esc(p)}の神楽`]),
    }),
  }));
}

// やめた種類のページ(data/kagura-names.json の moved): 古い URL に、新しいページへすぐ移る案内のページを置く(検索には載せない)。
// GitHub Pages ではサーバーの転送を設定できないため、meta refresh と本文のリンクで案内する
// 移り先のページがまだ無いとき(その種類・県の掲載が1件もない)は、種類の一覧へ
const movedOk = (m) => (m.to.kagura ? kaguras.includes(m.to.kagura) : prefPageSet.has(m.to.prefecture));
const movedTarget = (m) => (!movedOk(m) ? "/kagura/" : (m.to.kagura ? kaguraHref(m.to.kagura) : prefHref(m.to.prefecture)) + (m.to.hash ? `#${m.to.hash}` : ""));
const movedName = (m) => (!movedOk(m) ? "神楽の種類" : m.to.kagura ?? `${m.to.prefecture}の神楽`);
for (const m of kaguraNames.moved ?? []) {
  if (kaguras.includes(m.from)) continue; // まだその名前の開催が載っているなら、種類のページを消さない
  const to = movedTarget(m);
  write(`dist/kagura/${m.from}.html`, layout({
    title: `${m.from}のページは移しました | ${cfg.siteName}`, desc: `「${m.from}」のページは、「${movedName(m)}」のページにまとめました。`,
    path: `/kagura/${encodeURIComponent(m.from)}.html`, active: "/kagura/", noindex: true,
    head: `<meta http-equiv="refresh" content="0;url=${esc(to)}">`,
    body: `${crumbNav([["ホーム", "/"], ["神楽の種類", "/kagura/"], [m.from]])}${hero(`${esc(m.from)}のページは移しました`, "")}<p class="lead">「${esc(m.from)}」のページは、「${esc(movedName(m))}」のページにまとめました。</p><p><a class="btn" href="${esc(to)}">${esc(movedName(m))}のページへ</a></p>`,
  }));
}

// ---------- 都道府県ページ ----------
for (const p of prefPageSet) {
  const list = events.filter((e) => e.prefecture === p && isUpcoming(e)), reg = regular.filter((r) => r.prefecture === p);
  const kinds = [...new Set([...list, ...reg].map((x) => x.kagura).filter((k) => k && !prefOnly[k]))];
  const none = list.length + reg.length === 0;
  const past = pastRecords(events.filter((e) => e.prefecture === p));
  // 広島県: 開催月へのリンクと月別見出しで公演を探しやすくする。
  const isHiroshima = p === "広島県";
  // 広島県の冒頭: 公演はすぐ下の月別のカードで見せる(同じ公演を箇条書きで重ねない)。掲載範囲の注意と、定期公演への近道だけ
  // 検索へのリンク(calendar.html の when / pref を再利用)。今月に開催が残っていない月末は、「今月」でなく来月に切り替える。定期公演は検索に入らないので、そう書く
  const findLink = (when, label) => `<a class="chip" href="/calendar.html?when=${when}&amp;pref=${encodeURIComponent(p)}">${label}</a>`;
  const monthKey0 = nowJst.slice(0, 7), nextKey0 = new Date(Date.UTC(+monthKey0.slice(0, 4), +monthKey0.slice(5, 7), 1)).toISOString().slice(0, 7);
  const monthFind = list.some((e) => e.start.startsWith(monthKey0)) ? findLink("month", "今月") : list.some((e) => e.start.startsWith(nextKey0)) ? findLink("next", "来月") : "";
  const upcomingIntro = isHiroshima ? `<section class="pref-upcoming" aria-label="掲載の範囲と定期公演"><p>掲載分の日程です。県内のすべての公演ではありません。${reg.length ? '<a href="#hiroshima-regular">定期公演の曜日・受付方法を見る</a>' : ''}</p><p class="pref-find"><span>日程を検索</span>${findLink("weekend", "今週末")}${monthFind}${reg.length ? '<span class="meta">定期公演は含みません</span>' : ''}</p></section>` : '';
  // 「開催月から探す」の目次と「観覧前に確認」の案内は、2026-11-15 運営者の依頼で削除した(月別の見出しのまとまりは残す)
  const monthKeys = [...new Set(list.map((e) => e.start.slice(0, 7)))];
  // 一覧の途中の帯(スマホなど、両サイドのPR枠が出ない画面だけ。2026-11-15 運営者の依頼「ほかのページに合わせて」)。開催予定と定期公演を通して5件ごと
  const shown = foldSeries(list);
  const stripAt = stripAfter([...shown.map((e) => listItem(e, e.start.slice(0, 10), "event")), ...reg.map((r) => listItem(r, today, "regular"))], "/pref/", {});
  // 「神楽の町を応援する」(ふるさと納税)は、一覧の途中の最初の月の変わり目に置く(2026-11-15 運営者の依頼「一覧の途中(月をまたぐ間)に」)。
  // 月が1つだけなら、開催予定の一覧のすぐ後(定期公演の前)。開催予定がなく定期公演だけなら、その一覧の後
  const furusato = list.length + reg.length ? furusatoBlock(moreOffers, { prefecture: p, towns: [...list, ...reg].map((x) => x.city) }, today, "pref_furusato") : "";
  const boundary = shown.findIndex((e, i) => i + 1 < shown.length && shown[i + 1].start.slice(0, 7) !== e.start.slice(0, 7));
  const furusatoAt = boundary >= 0 ? boundary : shown.length ? shown.length - 1 : reg.length - 1;
  const after = (i) => stripAt(i) + (i === furusatoAt ? furusato : "");
  const scheduleHtml = isHiroshima && list.length
    ? monthKeys.map((key) => `<section class="pref-month" aria-labelledby="hiroshima-${key}"><h2 id="hiroshima-${key}">${esc(monthLabel(key))}の開催予定</h2><p class="meta"><a class="textlink" href="/month/${key}.html">${esc(monthLabel(key))}の全国日程を見る</a></p>${shown.filter((e) => e.start.startsWith(key)).map((e) => card(e, "h3", true, true, { others: seriesOthers.get(e.id) ?? [] }) + stripAt(shown.indexOf(e))).join("")}</section>${shown[furusatoAt]?.start.startsWith(key) ? furusato : ""}`).join("")
    : list.length ? `<h2 id="pref-dates">開催予定</h2>${cardsByMonth(shown, true, after)}` : "";
  const regularId = isHiroshima ? "hiroshima-regular" : "pref-regular";
  const regHtml = reg.length ? `<h2 id="${regularId}">毎週・毎晩の定期公演</h2>${reg.map((r, j) => regCard(r) + after(shown.length + j)).join("")}` : "";
  // 広島県の説明文の先頭: 今月・来月の開催の件数と、無料の公演の件数(「広島 神楽 スケジュール」「神楽 広島 無料」で探す人に、最初に答える)。
  // 「広島神楽」は系統の名前ではないので、題は「広島県の神楽」と書く(2026-11-26。県や観光連盟の総称「ひろしま神楽」は、説明文にかっこで添える)
  const thisKey = nowJst.slice(0, 7), nextKey = new Date(Date.UTC(+thisKey.slice(0, 4), +thisKey.slice(5, 7), 1)).toISOString().slice(0, 7);
  const monthCount = (key) => `${+key.slice(5, 7)}月${list.filter((e) => e.start.startsWith(key)).length}件`;
  const freeCount = list.filter((e) => /無料/.test(e.fee ?? "")).length;
  write(`dist/pref/${p}.html`, layout({
    title: isHiroshima ? `広島県の神楽スケジュール${yearsOf(list).replace(/年$/, "")}｜日程・会場一覧 | ${cfg.siteName}` : `${p}の神楽 日程【${yearsOf(list)}】開催・会場一覧 | ${cfg.siteName}`,
    desc: isHiroshima && list.length ? clip(`広島県の神楽(ひろしま神楽)のスケジュール。${monthCount(thisKey).replace("月", "月の開催")}・${monthCount(nextKey)}など、月別スケジュールで掲載${freeCount || reg.length ? `(${[freeCount ? `無料の公演${freeCount}件` : "", reg.length ? `定期公演${reg.length}件` : ""].filter(Boolean).join("、")})` : ""}。会場・料金・予約要否は確認できた情報を掲載。県内すべての公演ではありません。公式情報をご確認ください。`) : none ? clip(`${p}の神楽の日程と会場をまとめています。現在の開催予定はありません。${past.length ? `これまでの開催(${[...new Set(past.map((e) => e.kagura).filter(Boolean))].slice(0, 3).join("、") || past[0].name}など${past.length}件)も載せています。` : ""}公式情報をもとに、出典と確認日をつけて掲載しています。`) : fillDesc(`${p}で開催される神楽の日程と会場をまとめています。${list.length ? "開催予定" + list.length + "件" : ""}${reg.length ? (list.length ? "、" : "") + "定期公演" + reg.length + "件" : ""}。${kinds.length ? kinds.join("、") + "などを紹介します。" : ""}公式情報をもとに、出典と確認日をつけて掲載しています。`, [placesOf([...list, ...reg]) && `主な開催地は${placesOf([...list, ...reg])}です。`, prefLeads[p] && `${p}の神楽の特徴も紹介しています。`, "開催月ごとに、日時・会場・料金を確かめられます。"]),
    path: prefHref(p), noindex: !prefIndexed(p),
    ...regionalGuide({
      title: `${p}の神楽`, crumbs: [["ホーム", "/"], [`${p}の神楽`]],
      prefecture: p, list, reg, hiroshima: isHiroshima,
      schedule: !list.length ? regularId : isHiroshima ? `hiroshima-${monthKeys[0]}` : "pref-dates",
      lead: prefLead(p, kinds) + (prefGroups(p) ? `<p class="meta"><a class="textlink" href="#pref-groups">${esc(prefInfo[p].groupsTitle)}を見る</a></p>` : ""),
      listings: upcomingIntro + scheduleHtml + regHtml + (none ? pendingBlock({ label: p, past, near: nearbyUpcoming([p]), pastId: "pref-past" }) : pastMore(past)),
    }),
  }));
}

// ---------- 詳細ページ(日付のある開催) ----------
// iCalendar(RFC 5545): UID/DTSTAMP 必須、CRLF 改行、文字のエスケープ、時間未定は終日扱い
const ie = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const ymd = (s) => s.slice(0, 10).replace(/-/g, "");
const dt = (s) => `${ymd(s)}T${s.slice(11, 13)}${s.slice(14, 16)}00`;
const nextDay = (s) => new Date(asMs(s.slice(0, 10) + "T00:00") + 864e5).toISOString().slice(0, 10).replace(/-/g, "");
const veventLines = (e) => [
  "BEGIN:VEVENT", `UID:${e.id}@${cfg.domain || "kagura"}`, `DTSTAMP:${nowJst.slice(0, 10).replace(/-/g, "")}T000000Z`,
  `SUMMARY:${ie(e.name + calendarNotice(e).suffix)}`,
  ...(calendarNotice(e).text ? [`DESCRIPTION:${ie(calendarNotice(e).text)}`] : []),
  ...(e.timeUnknown ? [`DTSTART;VALUE=DATE:${ymd(e.start)}`, `DTEND;VALUE=DATE:${nextDay(e.end || e.start)}`]
    : [`DTSTART;TZID=Asia/Tokyo:${dt(e.start)}`, `DTEND;TZID=Asia/Tokyo:${dt(e.end || new Date(asMs(e.start) + 2 * 3600e3).toISOString().slice(0, 16))}`]),
  `LOCATION:${ie(`${e.venue ?? ""} ${e.prefecture}${e.city ?? ""}`.trim())}`,
  `URL:${cfg.baseUrl}/events/${e.id}.html`,
  "END:VEVENT",
];
// Googleカレンダーの予定作成画面を、この開催の内容を入れた状態で開くリンク(日時・終日の扱いは、ICS と同じ)
const gcalEvent = (e) => {
  const dates = e.timeUnknown ? `${ymd(e.start)}/${nextDay(e.end || e.start)}` : `${dt(e.start)}/${dt(e.end || new Date(asMs(e.start) + 2 * 3600e3).toISOString().slice(0, 16))}`;
  const details = [calendarNotice(e).text, `${cfg.siteName}: ${cfg.baseUrl}/events/${e.id}.html`, e.url ? `公式情報: ${e.url}` : "", "※ 日時や会場は変わることがあります。出かける前に公式情報をご確認ください。"].filter(Boolean).join("\n");
  const location = `${e.venue ?? ""} ${e.prefecture}${e.city ?? ""}${e.address ?? ""}`.trim();
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: e.name + calendarNotice(e).suffix, dates, ctz: "Asia/Tokyo", location, details })}`;
};
const vcal = (list) => ["BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:-//${cfg.siteName}//JA`, "CALSCALE:GREGORIAN", `X-WR-CALNAME:${ie(cfg.siteName)}`, "X-WR-TIMEZONE:Asia/Tokyo", ...list.flatMap(veventLines), "END:VCALENDAR"].join("\r\n") + "\r\n";
// 共有: LINE で送る・リンクをコピー(押したときだけ、外部へ移動する。コピーはこのページの中だけで動く)
// 公演ページ共通の見出し、基本情報、旅の案内。
function performanceHeader(x, { regular = false, ended = false } = {}) {
  const status = regular ? '<span class="tag">定期公演</span>' : ended ? '<span class="tag">終了しました</span>' : untilBadge(x);
  return guideHeader({
    crumbs: [["ホーム", "/"], [x.prefecture, prefHref(x.prefecture)], [x.name]], title: x.name,
    meta: kaguraTag(x.kagura, undefined, kindLabel(x)) + status, official: x.url,
    travel: !ended && showTravel(x) && !(regular && regPause(x)),
  });
}

function performanceInfo(x, { regular = false, ended = false } = {}) {
  const booking = reservationLabel(x);
  // 定期公演は「予約・受付方法」の1欄にまとめる。確認済みの区分がないときに「予約要否: 未確認」と
  // 「予約は不要です」が並んで食い違わないように、受付方法の文があればそれだけを出す(文から要否は推測しない)
  const regularBooking = regular && [booking !== "要確認" ? booking + "。" : "", x.booking ?? ""].join("").trim();
  const unknown = (!regular && x.timeUnknown) || !x.venue || !x.fee || (regular ? !regularBooking : booking === "要確認");
  const row = (label, html) => html ? `<tr><th>${label}</th><td>${html}</td></tr>` : "";
  const textRow = (label, text) => row(label, text && cellLines(text));
  const calendar = regular || ended ? "" : `<a class="tocal" href="${esc(gcalEvent(x))}" target="_blank" rel="noopener">Googleカレンダーに追加</a>`; // 終了時刻が分からないことは、カレンダーの予定の題と説明に書く(calendar-notice.mjs)。リンクの文字には書かない(2026-12-20)
  const dates = regular
    ? row("公演日時", x.schedule && scheduleCell(x.schedule)) + textRow("期間", x.season) +
      textRow("休演日", x.closed || x.closedDates?.map(d => `${+d.slice(0, 2)}月${+d.slice(3)}日`).join("、"))
    : row("日時", `<span class="when">${nobr(whenOf(x))}</span>${isAnnual(x) ? `<span class="date-basis">${ANNUAL_NOTE}</span>` : ""}${x.timeNotice ? `<span class="time-notice">${nobr(esc(x.timeNotice))}</span>` : ""}${calendar}`);
  const description = (ended ? descParas : programIntro)(shownDesc(x, unknown));
  return `<div class="keyinfo" id="performance-info" tabindex="-1"><table class="info">${dates}${row("会場", venueCell(x))}${textRow("料金", x.fee || "未確認")}${regular ? textRow("予約・受付方法", regularBooking || "未確認") : textRow("予約要否", unknownAs(booking))}</table>${unknownNote(unknown)}${glossHtml(x, { esc })}</div>
${description ? `<div class="desc-lead">${description}</div>` : ""}`;
}

// 公演ページの宿・周辺体験・行き帰りは「旅の準備」の1枠にまとめ、「PR」は枠の下に1つだけ置く(2026-12-20 運営者の依頼。
// 広告の枠が4つ続き、それぞれに PR が付いて、案内より広告が目立っていた)。中の見出しは h3 に下げ、計測の名前・リンクは変えない
const PR_MARK = '<span class="pr pr-foot">PR</span>';
const packPart = (html) => html.split(PR_MARK).join("").replace(/<h2(\s[^>]*)?>/g, (_, a = "") => `<h3${a}>`).replace(/<\/h2>/g, "</h3>");
function performanceAside(x, type) {
  const stay = type === "event" ? stayBlock(x) : affiliateBlock(x);
  const move = prStrip(x, `${type}_rental`).replace('aria-label="旅の手配(広告)"', 'aria-label="行き帰り"').replace("<h2>旅の手配</h2>", "<h2>行き帰り</h2>");
  const parts = [stay, planningLinks(x, today, experienceAff, { prep: false, rakuten: rakutenOn }), move].map(packPart).join("");
  const sponsored = /rel="[^"]*sponsored|data-vc-ad=/.test(parts);
  return `<div class="d-side">${sponsorFor(type, x, { side: true })}<section class="trip-pack" aria-labelledby="trip-pack-h"><h2 id="trip-pack-h">旅の準備</h2>${parts}${sponsored ? PR_MARK : ""}</section></div>`;
}

// 開催ごとの注意事項と定期公演の予約手順・出演表だけを差し替える。
// 客席で開くページ(演目の順番・あらすじ)。演目が発表された公演だけ。中身は scripts/lib/program.mjs、データは data/programs.json
const programs = loadPrograms(readJson("data/programs.json"), events);
const programOf = new Map(programs.map((p) => [p.event.id, p]));
function performancePage(x, type) {
  const regular = type === "regular", ended = !regular && !isUpcoming(x);
  const path = `/${regular ? "regular" : "events"}/${x.id}.html`;
  const status = { regular, ended };
  const others = regular ? [] : sameSeries(x).filter(isUpcoming);
  const dates = others.length ? `<p class="dates"><span class="meta">ほかの日程:</span> ${others.map(e => `<a class="chip" href="/events/${e.id}.html">${esc(mdw(e.start.slice(0, 10)))}</a>`).join("")}</p>` : "";
  // ふるさと納税の枠は、神楽の種類・都道府県のページだけに出す(2026-12-20 運営者の依頼。公演ページは日程と行き方を先に)
  const offers = ended ? "" : offerCards(visitorPlanning, "experiences", x, today, `${type}_experiences`)
    + learnBlock(moreOffers, { kagura: x.kagura, prefecture: x.prefecture }, today, `${type}_learn`);
  // あわせて観たい神楽は、要点のまとまり(d-top)の最後に置く。スマホで、旅の準備の枠より先に、次に観られる公演が見えるように(2026-12-20)
  return `${performanceHeader(x, status)}
<div class="dpage"><div class="d-top">
${ended ? endedNote(x) : regular ? nextProgramHtml(x) : ""}${performanceInfo(x, status)}
${regular ? bookingFlowHtml(x) : noteBlock(x)}
${regular ? programTable(x) : programLink(programOf.get(x.id)) + dates}
${shareBlock(path, x.name)}${lineFollow()}
${ended ? "" : related(x)}</div>
${ended ? "" : performanceAside(x, type)}<div class="d-rest">
${ended ? related(x) : ""}${sourceNote(x)}
${offers}
${otherWays()}
${adSlot(cfg.adsense.slotDetail)}</div></div>`;
}

const shareBlock = (path, title) => { const url = `${cfg.baseUrl}${path}`; return `<p class="share"><span class="meta">共有</span><a class="btn ghost sm" href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}" target="_blank" rel="noopener" data-goatcounter-click="share-line">LINEで送る</a><button type="button" class="btn ghost sm" data-copy="${esc(url)}">リンクをコピー</button></p>${clientJs("share")}`; };
// LINE公式アカウントの友だち追加(config.json の line.basicId が空なら出さない)。配信は scripts/line-digest.mjs
const lineFollow = () => cfg.line?.basicId ? `<p class="share line-follow"><span class="meta">LINEでお知らせ</span><a class="btn sm" href="${esc(followUrl(cfg.line.basicId))}" target="_blank" rel="noopener" data-goatcounter-click="line-follow">これから2週間の神楽を、2週に1回受け取る</a></p>` : "";
// 開催までの日数(毎日のビルドで更新される)。当日・翌日は言葉で、それ以降は「あと◯日」
const daysUntil = (ymd) => Math.round((Date.parse(`${ymd}T00:00Z`) - Date.parse(`${nowJst.slice(0, 10)}T00:00Z`)) / 864e5);
const untilBadge = (e) => {
  if (!isUpcoming(e)) return "";
  const d = daysUntil(e.start.slice(0, 10));
  return `<span class="until${d <= 7 ? " soon" : ""}">${d <= 0 ? "本日開催" : d === 1 ? "明日開催" : `開催まで あと${d}日`}</span>`;
};
// 右の列にあった、日時・会場と「公式情報を見る」の枠(要点の表が隠れると出る)は、やめた(2026-11-15 運営者の依頼)
// 開催ページ・定期公演ページの並び(共通): 要点(日時・会場・料金) → 説明 → この開催のポイント・ほかの日程 → 共有 → あわせて観たい神楽(ここまでが d-top。スマホでは旅の準備より先) → 旅の準備(宿・周辺体験・行き帰りの1枠。d-side) → 出典 → ほかの探し方 → 広告
// あわせて観たい神楽: 同じ種類の開催予定を先に、同じ県の開催予定を後に(開催・定期公演のどちらのページでも使う)
const related = (e) => {
  const uniq = (arr) => arr.filter((x, i) => arr.findIndex((y) => seriesKey(y) === seriesKey(x)) === i && seriesKey(x) !== seriesKey(e) && editionKey(x) !== editionKey(e));
  const same = uniq(upcoming.filter((x) => x.id !== e.id && x.kagura && x.kagura === e.kagura)).slice(0, 4);
  const near = uniq(upcoming.filter((x) => x.id !== e.id && x.prefecture === e.prefecture && !same.includes(x))).slice(0, 4);
  const seen = new Set([seriesKey(e)]);
  const list = [...same, ...near].filter((x) => !seen.has(seriesKey(x)) && seen.add(seriesKey(x))).sort((a, b) => a.start.localeCompare(b.start));
  return list.length ? `<h2>あわせて観たい神楽</h2><ol class="monthlist">${list.map((x) => `<li><span class="md">${esc(mdw(x.start.slice(0, 10)).replace(/\((.)\)$/, ""))}<small>(${WD[parts(x.start).wd]})</small></span><span><a href="/events/${x.id}.html">${esc(x.name)}</a><span class="meta">${sepList([x.kagura ? esc(x.kagura) : "", `${esc(x.prefecture)}${esc(x.city ?? "")}`])}</span></span></li>`).join("")}</ol>` : "";
};
// 終わった開催のページの冒頭: 終了したこと・次の回(あれば、そのページへ)・同じ種類と県の日程への入口
// 次の回がもう終わっていれば、その次へたどり、これからの回を案内する(なければ、いちばん新しい回)
const shownNext = (e) => { let n = pastOf.get(e.id)?.next ?? null; while (n && !isUpcoming(n) && pastOf.get(n.id)?.next) n = pastOf.get(n.id).next; return n; };
const endedNote = (e) => {
  const n = shownNext(e), sd = e.start.slice(0, 10), ed = (e.end || e.start).slice(0, 10);
  const held = `${dayLabel(sd)}${ed !== sd ? `〜${dayLabel(ed, ed.slice(0, 4) !== sd.slice(0, 4))}` : ""}`;
  const nextHtml = n
    ? (isUpcoming(n)
      ? `<p class="ended-next">次の回は <strong>${nobr(esc(dayLabel(n.start.slice(0, 10))))}</strong> です。</p><p class="actions"><a class="btn" href="/events/${n.id}.html" data-goatcounter-click="ended-next">次の回のページを見る</a></p>`
      : `<p class="ended-next">その後の回(${nobr(esc(dayLabel(n.start.slice(0, 10))))})も終了しました。<a href="/events/${n.id}.html">いちばん新しい回のページ</a>に、確かめた情報をまとめています。</p>`)
    : "";
  const hasUpcomingEdition = n && isUpcoming(n);
  const prefLink = `<a href="${prefHref(e.prefecture)}">${esc(e.prefecture)}の神楽の日程</a>`;
  const prefAction = !hasUpcomingEdition && upcoming.some((x) => x.prefecture === e.prefecture)
    ? `<p class="actions"><a class="btn" href="${prefHref(e.prefecture)}" data-goatcounter-click="ended-pref">${esc(e.prefecture)}で次に観られる神楽を探す</a></p>` : "";
  const links = [e.kagura && !prefOnly[e.kagura] ? `<a href="${kaguraHref(e.kagura)}">${esc(e.kagura)}の日程</a>` : "", prefAction ? "" : prefLink].filter(Boolean);
  // 文(2026-11-18 運営者の依頼で直した): 「終了しました」「開かれました」の重なりをまとめ、要点が当時の情報だと具体的に書く。一文ずつ段落を分ける。
  // 次の回がまだ載っていないときは、載るかどうか分からないので、次の回のことは書かない
  return `<section class="ended-note" aria-label="開催の終了"><p><strong>${nobr(esc(held))}に開かれ、終了しました。</strong></p><p>下記の日時や料金などは、そのときの情報です。</p>${nextHtml}${prefAction}${nySeason && !hasUpcomingEdition ? `<p class="actions"><a class="btn" href="/shogatsu.html" data-goatcounter-click="ended-shogatsu">お正月(三が日)に観られる神楽 ${nyEvents.length}件を見る</a></p>` : ""}${links.length ? `<p class="meta">ほかの開催は、${links.join("や")}から探せます。</p>` : ""}</section>`;
};
for (const e of events) {
  const JST = "+09:00";
  const ld = {
    "@context": "https://schema.org", "@type": "Event", name: e.name,
    startDate: e.timeUnknown ? e.start.slice(0, 10) : e.start + JST,
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode", eventStatus: "https://schema.org/EventScheduled",
    location: { "@type": "Place", name: e.venue || `${e.prefecture}${e.city}`, address: { "@type": "PostalAddress", addressRegion: e.prefecture, addressLocality: e.city, ...(e.address ? { streetAddress: e.address } : {}), addressCountry: "JP" } },
    url: `${cfg.baseUrl}/events/${e.id}.html`,
  };
  if (e.end) ld.endDate = e.timeUnknown ? e.end.slice(0, 10) : e.end + JST;
  ld.image = [ogUrl(false)];
  if (e.description) ld.description = e.description;
  Object.assign(ld, eventFeeSchema(e.fee)); // 残席・券種別価格・販売URLは未確認。料金原文は本文に維持。
  if (e.lat != null) ld.location.geo = { "@type": "GeoCoordinates", latitude: e.lat, longitude: e.lng };
  // 出演: 名前の最後のかっこに書かれた社中・神楽団だけ(scripts/lib/event-ld.mjs。SEO-20261220-2)
  const performer = performerLd(performerOf(e.name));
  if (performer) ld.performer = performer;
  // 例年の日程(dateBasis: annual)は、その年の発表がまだなので、検索エンジンへ催しの日付として渡さない(パンくずだけ)
  write(`dist/events/${e.id}.html`, layout({
    // 検索結果で切れないよう、長い名称はタイトルでは短くする(ページの見出しは、名称のまま)
    // titleName: 検索語に合わせたタイトルの名称の部分(出演団体名を先に出すなど)。seoDesc: 検索語に合わせた説明文(どちらも、公式の情報で確かめたことだけを書く)
    // 神楽会館の毎月の一般公演は、毎回同じ形のタイトル・説明文(SEO-20261110-3。scripts/lib/kagura-kaikan-seo.mjs)
    title: !e.titleName && isKaguraKaikanMonthly(e) ? `${kaguraKaikanTitle(e)} | ${cfg.siteName}`
      : `${e.titleName ? e.titleName : e.name.length > 36 ? e.name.slice(0, 35) + "…" : e.name}(${jpDate(e.start.slice(0, 10))}) | ${e.prefecture} | ${cfg.siteName}`,
    desc: e.seoDesc ? clip(e.seoDesc, 150) : isKaguraKaikanMonthly(e) ? clip(kaguraKaikanDesc(e), 125) : padDesc(clip(`${fmt(e.start).replace(e.timeUnknown ? / \d\d:\d\d$/ : /$^/, "")}、${e.venue ? e.venue + "(" + e.prefecture + (e.city ?? "") + ")" : e.prefecture + (e.city ?? "")}で開催${isUpcoming(e) ? "される" : "された"}${e.kagura || "神楽"}。${e.fee ? "料金: " + e.fee + "。" : ""}${e.description ?? ""}`), [`${e.prefecture}で開かれるほかの神楽の日程も、あわせて探せます。`, "日時・会場・料金を、公式情報をもとにまとめています。"]),
    path: `/events/${e.id}.html`, noindex: !isUpcoming(e) && !pastOf.get(e.id)?.indexed, ogType: "article", wide: true, ld: [...(isAnnual(e) ? [] : [ld]), crumbsLd([["ホーム", "/"], [e.prefecture, prefHref(e.prefecture)], [e.name]])],
    body: performancePage(e, "event"),
    railCar: isUpcoming(e) ? transportSection(visitorPlanning,e,today,'event_rental',{rail:true}) : "",
  }));
}

// 客席で開くページ: 試作のあいだは検索に出さない(検索で上位にある開催ページと取り合わないように)。入口は開催ページと共有リンク
for (const p of programs) {
  const e = p.event, path = programPath(e.id), crumbs = [["ホーム", "/"], [e.name, `/events/${e.id}.html`], ["演目の順番とあらすじ"]];
  write(`dist${path}`, layout({
    title: `${e.name} 演目の順番とあらすじ(${jpDate(e.start.slice(0, 10))}) | ${cfg.siteName}`,
    desc: `${e.name}(${jpDate(e.start.slice(0, 10))}、${e.venue})の演目の順番と、あらすじ・見どころを、客席で読めるように日本語と英語でまとめました。全${p.items.length}演目を、出典とあわせて載せています。`,
    path, noindex: true, ogType: "article", head: `<style>${PROGRAM_CSS}</style>`, ld: crumbsLd(crumbs),
    body: programBody(p, { crumbs: crumbNav(crumbs), dateJa: dayLabel(e.start.slice(0, 10)), share: shareBlock(path, e.name), script: clientJs("program") }),
  }));
}
write("dist/program/sw.js", lf(readFileSync("scripts/client/program-sw.js", "utf8")));

// 中止が公式に確認できた開催は、開催一覧には載せず、共有済みURLで中止を案内する。
for (const e of eventRecords.filter((x) => x.status === "withdrawn" && x.cancellationConfirmed === true)) {
  const path = `/events/${e.id}.html`;
  const date = jpDate(e.start.slice(0, 10));
  const notice = `${date}に予定されていた「${e.name}」は中止になりました。`;
  const prefLink = upcoming.some((x) => x.prefecture === e.prefecture) || rawRegular.some((x) => x.prefecture === e.prefecture);
  write(`dist${path}`, layout({
    title: `【開催中止】${e.name}(${jpDate(e.start.slice(0, 10))}) | ${cfg.siteName}`, desc: notice, path, noindex: true,
    body: `${hero(esc(e.name), "開催中止")}<p class="lead"><strong>${esc(notice)}</strong></p>
<p class="actions"><a class="btn" data-official-link href="${esc(e.url)}" rel="noopener" target="_blank">公式の中止案内を見る</a></p>
<p><a href="${prefLink ? prefHref(e.prefecture) : "/calendar.html"}">${esc(prefLink ? `${e.prefecture}で次に観られる神楽を探す` : "ほかの神楽を探す")}</a></p>`,
  }));
}

// ---------- 詳細ページ(定期公演) ----------
// 公式の日ごとの日程表(program)がある公演: 今日以降の公演日を表で出す
const programTable = (r) => {
  const rows = (r.program ?? []).filter((p) => p.date >= today);
  if (!rows.length) return "";
  const label = (d) => { const [y, m, dd] = d.split("-").map(Number); return `${y !== +today.slice(0, 4) ? y + "年" : ""}${m}月${dd}日(${"日月火水木金土"[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()]}${holidayName(d) ? "・祝" : ""})`; };
  return `<section class="program" aria-labelledby="program-h"><h2 id="program-h">公演日程(${esc(r.programSource ?? "公式の日程表")})</h2>
<div class="tablewrap"><table class="program-table"><thead><tr><th scope="col">日付</th><th scope="col">時間</th><th scope="col">出演</th><th scope="col">会場</th></tr></thead><tbody>
${rows.map((p) => `<tr><td>${label(p.date)}</td><td>${esc(p.time ?? "")}</td><td>${esc(p.troupe)}</td><td>${esc(p.hall ?? "")}</td></tr>`).join("")}
</tbody></table></div>${r.programNote ? `<p class="meta annotation">${esc(r.programNote)}</p>` : ""}${r.programNotice?.date >= today && HTTP_URL.test(r.programNotice.url ?? "") ? `<p class="meta program-notice">${esc(r.programNotice.text)} <a href="${esc(r.programNotice.url)}" rel="noopener noreferrer" target="_blank">公式の変更案内</a></p>` : ""}</section>`;
};
// 「予約と当日の流れ」(bookingFlow: { lead, steps: [{ t, d }] }): 予約の語で探して来た人に、予約が要るか・当日の受付・料金をページの最初に答える。
// 受付の手順は共通の基本情報と公演説明のあとに置く。
// 文は公式の案内で確かめた事実だけ(SEO-20261117-1。高千穂神社の神楽殿の毎晩の神楽から)
// 次の公演(日ごとの日程表 program のうち、今日以降でいちばん近い回)。説明文の {next} と、ページの先頭の段に出す(SEO-20261123-1)
const nextProgram = (r) => (r.program ?? []).find((p) => p.date >= today);
const nextProgramText = (r) => { const p = nextProgram(r); return p ? `次の公演は${mdw(p.date)}${(p.time ?? "").replace(/\s+/g, "")}、${p.troupe}${p.hall ? `(${p.hall})` : ""}。` : ""; };
const nextProgramHtml = (r) => {
  const p = nextProgram(r);
  if (!p) return "";
  return `<p class="next-show"><span class="ns-label">次の公演</span><b>${nobr(esc(mdw(p.date)))}${p.time ? ` ${esc(p.time)}` : ""}</b><span class="ns-who">${esc([p.troupe, p.hall].filter(Boolean).join("・"))}</span><a class="textlink" href="#program-h">日程表を見る</a></p>`;
};
const bookingFlowHtml = (r) => {
  const b = r.bookingFlow;
  if (!b?.steps?.length) return "";
  return `<section class="booking-flow" aria-labelledby="booking-flow-h"><h2 id="booking-flow-h">予約と当日の流れ</h2>${b.lead ? phrasesHtml(`<p class="bf-lead">${esc(b.lead)}</p>`) : ""}${flowFig(b.steps.map((s) => ({ t: esc(s.t), d: s.d ? esc(s.d) : "" })), "予約と当日の流れ")}</section>`;
};
for (const r of regular) {
  write(`dist/regular/${r.id}.html`, layout({
    // seoTitle: 検索語に合わせたタイトル(なければ、名前と公演日時から作る)。seoDesc: 検索語に合わせた説明文(どちらも、公式の情報で確かめたことだけを書く)
    title: r.seoTitle ? `${r.seoTitle} | ${cfg.siteName}` : `${r.name} | ${r.schedule.replace(/\(.*$/, "").trim()} | ${cfg.siteName}`,
    // seoDesc の {next}: 次の公演の日・開演時刻・出演(日程表 program から。なければ消す)。文の切れ目で切り、短ければ補う
    desc: r.seoDesc?.includes("{next}") ? padDesc(r.seoDesc.replace("{next}", nextProgramText(r))) : r.seoDesc ? clip(r.seoDesc, 150) : padDesc(clip(`${r.prefecture}${r.city ?? ""}${r.venue ? "の" + r.venue : ""}で観られる、${r.kagura || "神楽"}の定期公演です。公演日時: ${r.schedule.replace(/。$/, "")}。${r.fee ? "料金: " + r.fee.replace(/。$/, "") + "。" : ""}${r.description ?? ""}`)),
    // これからの公演日ごとの Event(30日先まで・8件まで。同じ日の開催ページがある日は除く。scripts/lib/event-ld.mjs。SEO-20261220-1)
    path: `/regular/${r.id}.html`, wide: true, ld: [...regularEventsLd(r, { today, events: upcoming, baseUrl: cfg.baseUrl, image: ogUrl(false) }), crumbsLd([["ホーム", "/"], [r.prefecture, prefHref(r.prefecture)], [r.name]])],
    body: performancePage(r, "regular"),
    railCar: transportSection(visitorPlanning,r,today,'regular_rental',{rail:true}),
  }));
}

// ---------- 月別ページ(「11月 神楽 開催」のような、日付の検索に当てる。日付・場所の検索はJSで結果を出すため、検索エンジンには中身が見えない) ----------
months.forEach((k) => {
  const list = monthMap.get(k), label = monthLabel(k);
  const prefsIn = [...new Set(list.map((e) => e.prefecture))], kindsIn = [...new Set(list.map((e) => e.kagura).filter((k) => k && !prefOnly[k]))];
  write(`dist/month/${k}.html`, layout({
    title: `${label}の神楽 開催日程(${list.length}件) | ${cfg.siteName}`,
    desc: fillDesc(`${label}に開催される神楽の日程一覧です。${prefsIn.join("・")}の${list.length}件${kindsIn.length ? "(" + kindsIn.join("、") + ")" : ""}を日付順に掲載しています。会場や料金、公式情報へのリンクつき。`, ["公式情報をもとに、出典と確認日をつけて掲載しています。", "週末や旅の予定に合わせて、観に行ける神楽を探せます。"]),
    path: `/month/${k}.html`, active: "/month/",
    ld: [crumbsLd([["ホーム", "/"], ["公演検索", "/calendar.html"], [label]]), itemListLd(`${label}の神楽`, list.map((e) => ({ href: `/events/${e.id}.html`, name: e.name })))],
    body: `${crumbNav([["ホーム", "/"], ["公演検索", "/calendar.html"], [label]])}${hero(`${label}の神楽`, countLine(list.length, 0))}
<p class="lead">${label}に開催される神楽を、日付順にまとめています。</p>${k === `${nyYear}-01` && nyEvents.length ? `<p class="meta"><a class="textlink" href="/shogatsu.html">三が日に観られる神楽(${nyEvents.length}件)をまとめて見る ›</a></p>` : ""}
<nav class="month-regions chiprow" aria-label="${label}に開催のある県"><span class="meta">各県の全日程を見る</span>${prefsIn.map((p) => `<a class="chip" href="${prefHref(p)}">${esc(p)}</a>`).join("")}</nav>
${adSlot(cfg.adsense.slotList)}<h2 class="sr">${label}の開催一覧</h2>${withStrips(list.map((e) => ({ html: card(e), item: listItem(e, e.start.slice(0, 10), "event") })), "/month/", {})}
${furusatoNational(list, "month_furusato")}
<h2>ほかの月</h2><div class="taglist">${months.filter((m) => m !== k).map((m) => `<a class="tag" href="/month/${m}.html">${monthLabel(m)}</a>`).join("")}</div>
${regular.length ? `<h2>毎週・毎晩の定期公演</h2>${regular.map((r) => regCard(r)).join("")}` : ""}
${prStripFor("/month/")}
${otherWays(`/month/${k}.html`, { withMonths: false })}`,
  }));
});

// ---------- 今週末の神楽・今月の神楽(「神楽 今週末」「今月 神楽」のような検索と、ブックマークに当てる。URLは固定で、中身が日付で変わる) ----------
const occCard = (r, d) => {
  const p = parts(`${d}T00:00`);
  return `<div class="card reg occ"><div class="date"><small>${p.mo}月</small><b>${p.d}</b><small>${WD[p.wd]}曜</small></div><div>
<h3><a href="/regular/${r.id}.html">${esc(r.name)}</a></h3>
<div class="meta">${sepList(["定期公演", nobr(esc(r.schedule)), placePh(r.prefecture, r.city)])}</div>
${cardFacts(r)}${kaguraTag(r.kagura)}</div></div>`;
};
const dailyBlock = (list) => (list.length ? `<h2>毎晩の定期公演</h2>${list.map(({ r, closed }) => regCard(r) + (closed.length ? `<p class="meta">※ ${closed.map(mdLabel).join("・")}は、休演です。</p>` : "")).join("")}` : "");

{
  const items = [...wkEvents.map((e) => ({ k: e.start, html: card(e), item: listItem(e, e.start.slice(0, 10), "event") })), ...wkRegs.flatMap(({ r, dates }) => dates.map((d) => ({ k: `${d}T${timeOf(r)}`, html: occCard(r, d), item: listItem(r, d, "regular") })))].sort((a, b) => a.k.localeCompare(b.k));
  const after = upcoming.filter((e) => e.start.slice(0, 10) > wk.end).slice(0, 5);
  const names = [...wkEvents, ...wkRegs.map((x) => x.r), ...wkDaily.map((x) => x.r)];
  const weekendRegions = [...new Set(names.map(x=>x.prefecture).filter(Boolean))];
  const sub = [wkRenkyu, wkHolidays.join("・")].filter(Boolean).join("・");
  write("dist/weekend.html", layout({
    title: `今週末の神楽(${wkLabel}) | ${cfg.siteName}`,
    desc: padDesc(clip(`今週末、${wkLabel}${wkRenkyu ? `の${wkRenkyu}` : ""}に観られる神楽の開催と定期公演を日付順にまとめています。${weekendRegions.length ? `${weekendRegions.slice(0,3).join("、")}${weekendRegions.length>3?"など":""}の開催情報を掲載しています。日時・会場と公式情報を確認できます。` : "開催情報がない週は、その先の開催をご案内します。"}毎日自動で更新しています。`)),
    path: "/weekend.html", active: "/weekend.html", wide: true,
    ld: [crumbsLd([["ホーム", "/"], ["公演検索", "/calendar.html"], ["今週末の神楽"]]), itemListLd(`今週末の神楽(${wkLabel})`, [...wkEvents.map((e) => ({ href: `/events/${e.id}.html`, name: e.name })), ...[...wkRegs, ...wkDaily].map(({ r }) => ({ href: `/regular/${r.id}.html`, name: r.name }))])].filter(Boolean),
    body: `${crumbNav([["ホーム", "/"], ["公演検索", "/calendar.html"], ["今週末の神楽"]])}${hero("今週末の神楽")}
<p class="lead">この週末${sub ? `(${esc(sub)})` : ""}に観られる神楽を、日付順に並べています(${jpDate(today)}時点)。</p>
${weekendRegions.length ? `<nav class="weekend-regions chiprow" aria-label="この週末に開催のある県"><span class="meta">各県の全日程を見る</span>${weekendRegions.map(p=>`<a class="chip" href="${prefHref(p)}">${esc(p)}</a>`).join('')}</nav>` : ''}
<div class="dpage"><div class="d-lead narrow">${adSlot(cfg.adsense.slotList)}<h2>開催予定${items.length ? `(${items.length}件)` : ""}</h2></div><div class="d-top">
${withStrips(items, "/weekend.html", { wide: true }) || empty(`${esc(wkLabel)}の開催情報は、いまのところ見つかっていません。${wkDaily.length ? "毎晩の定期公演なら、今週末も観られます。" : ""}`)}
${dailyBlock(wkDaily)}
${lineFollow()}</div><div class="d-side">${tripBand("weekend", "週末の宿を探す")}${selfPair("weekend")}${prStripFor("/weekend.html", { wide: true })}</div><div class="d-rest">
${after.length ? `<h2>このあとの神楽</h2>${after.map((e) => card(e)).join("")}` : ""}
${furusatoNational([...wkEvents, ...upcoming], "weekend_furusato")}
${otherWays("/weekend.html")}</div></div>`,
  }));
}
{
  const late = monthDays.length <= 10; // 月末が近いときは、来月の予定も見せる
  const names = [...tmEvents, ...tmRegs.map((x) => x.r)];
  // 今週末と同じ「各県の全日程を見る」(2026-11-16 運営者の依頼「今月の神楽も同じ仕様に」)。並びは、一覧に出る順(開催 → 毎週・毎晩の定期公演)
  const tmRegions = [...new Set([...names, ...tmDaily.map((x) => x.r)].map((x) => x.prefecture).filter(Boolean))];
  write("dist/this-month.html", layout({
    title: `今月の神楽 ${tmLabel}の開催日程 | ${cfg.siteName}`,
    desc: padDesc(clip(`${tmLabel}、今日から月末までに観られる神楽をまとめています。${[tmEvents.length ? `開催${tmEvents.length}件` : "", tmRegs.length + tmDaily.length ? `定期公演${tmRegs.length + tmDaily.length}件の公演日` : ""].filter(Boolean).join("と、").replace(/.+/, (t) => `${t}を載せています`) || "開催情報がないときは、来月の予定をご案内します"}。${names.length ? `${listNames(names)}など。` : ""}毎日自動で更新しています。`)),
    path: "/this-month.html", active: "/this-month.html", wide: true,
    ld: [crumbsLd([["ホーム", "/"], ["公演検索", "/calendar.html"], ["今月の神楽"]]), itemListLd(`今月の神楽(${tmLabel})`, [...tmEvents.map((e) => ({ href: `/events/${e.id}.html`, name: e.name })), ...[...tmRegs, ...tmDaily].map(({ r }) => ({ href: `/regular/${r.id}.html`, name: r.name }))])].filter(Boolean),
    body: `${crumbNav([["ホーム", "/"], ["公演検索", "/calendar.html"], ["今月の神楽"]])}${hero("今月の神楽")}
<p class="lead">今日から月末までに観られる神楽を、日付順に並べています(${jpDate(today)}時点)。</p>
${tmRegions.length ? `<nav class="tm-regions chiprow" aria-label="今月これから開催のある県"><span class="meta">各県の全日程を見る</span>${tmRegions.map((p) => `<a class="chip" href="${prefHref(p)}">${esc(p)}</a>`).join("")}</nav>` : ""}
<div class="dpage"><div class="d-lead narrow">${adSlot(cfg.adsense.slotList)}<h2>開催予定${tmEvents.length ? `(${tmEvents.length}件)` : ""}</h2></div><div class="d-top">
${withStrips(tmEvents.map((e) => ({ html: card(e), item: listItem(e, e.start.slice(0, 10), "event") })), "/this-month.html", { wide: true }) || empty(`${tmLabel}の、これからの開催情報は、いまのところ見つかっていません。`)}
${months.includes(mk) ? `<p class="meta"><a class="textlink" href="/month/${mk}.html">${tmLabel}の開催一覧を見る ›</a></p>` : ""}
${tmRegs.length ? `<h2>毎週の定期公演</h2>${tmRegs.map(({ r, dates }) => `${regCard(r)}<p class="meta">今月の公演日: ${dates.map((d) => `${+d.slice(8, 10)}日`).join("・")}</p>`).join("")}` : ""}
${dailyBlock(tmDaily)}
</div><div class="d-side">${tripBand("this-month", "今月の旅の宿を探す")}${selfPair("this-month")}${prStripFor("/this-month.html", { wide: true })}</div><div class="d-rest">
${late && nmEvents.length ? `<h2>来月(${monthLabel(nextMk)})の神楽</h2>${nmEvents.slice(0, 5).map((e) => card(e)).join("")}${nmEvents.length > 5 || months.includes(nextMk) ? `<p class="meta"><a class="textlink" href="/month/${nextMk}.html">${monthLabel(nextMk)}の開催一覧(${nmEvents.length}件)を見る ›</a></p>` : ""}` : ""}
${otherWays("/this-month.html")}</div></div>`,
  }));
}

// ---------- お正月の神楽(「正月 神楽」「初詣 神楽」「三が日 神楽」の検索と、年末のSNS・noteの入口に当てる) ----------
// 次のお正月(大晦日〜1月3日)に観られる開催を、日付順に。2〜11月は翌年の分(まだ載っていなければ、案内だけ)。
// (2026-12-16 AI役員チーム: 会長の決定で「アクセス増」が最優先。正月三が日は年間の山のひとつ)
{
  const nyPeriod = `${nyYear - 1}年12月31日〜${nyYear}年1月3日`;
  const nyRegions = [...new Set(nyEvents.map((e) => e.prefecture))];
  // 日付ジャンプ: 実在する開始日だけ。最初のカードの前に錨(sticky header分は html の scroll-padding-top)
  const nyDays = [...new Set(nyEvents.map((e) => e.start.slice(0, 10)))];
  const nyDayLabel = (d) => `${+d.slice(5, 7)}月${+d.slice(8, 10)}日`;
  const nyKinds = [...new Set(nyEvents.map((e) => e.kagura).filter((k) => k && !prefOnly[k]))];
  write("dist/shogatsu.html", layout({
    title: `お正月の神楽 ${nyYear}年 三が日に観られる神楽${nyEvents.length ? `(${nyEvents.length}件)` : ""} | ${cfg.siteName}`,
    desc: padDesc(clip(`${nyPeriod}に観られる神楽を、日付順にまとめています。${nyRegions.length ? `${nyRegions.slice(0, 4).join("・")}${nyRegions.length > 4 ? "など" : ""}の${nyEvents.length}件。` : ""}初詣にあわせて、神社の神楽殿で舞われる神楽を探せます。公式情報をもとに掲載しています。`)),
    path: "/shogatsu.html", active: "/month/", noindex: !nyEvents.length,
    ld: [crumbsLd([["ホーム", "/"], ["公演検索", "/calendar.html"], ["お正月の神楽"]]), itemListLd(`お正月の神楽(${nyYear}年)`, nyEvents.map((e) => ({ href: `/events/${e.id}.html`, name: e.name })))].filter(Boolean),
    body: `${crumbNav([["ホーム", "/"], ["公演検索", "/calendar.html"], ["お正月の神楽"]])}${hero(`お正月の神楽 ${nyYear}`, nyEvents.length ? `三が日に観られる神楽 ${nyEvents.length}件` : "")}
<p class="lead">${nyPeriod}に観られる神楽を、日付順に並べています(${jpDate(today)}時点)。初詣の神社で、その年はじめての神楽が奉納されることがあります。${nyKinds.length ? `${nyKinds.slice(0, 5).join("・")}など、地域ごとに違う神楽を観られます。` : ""}</p>
${nyDays.length > 1 ? `<nav class="taglist shogatsu-days" aria-label="日付へ移動"><span class="meta">日付で探す</span>${nyDays.map((d) => `<a class="chip" href="#d-${d}">${nyDayLabel(d)}</a>`).join("")}</nav>` : ""}
${nyRegions.length ? `<nav class="chiprow" aria-label="お正月に開催のある県"><span class="meta">各県の全日程を見る</span>${nyRegions.map((p) => `<a class="chip" href="${prefHref(p)}">${esc(p)}</a>`).join("")}</nav>` : ""}
${adSlot(cfg.adsense.slotList)}<h2>お正月の開催予定${nyEvents.length ? `(${nyEvents.length}件)` : ""}</h2>
${withStrips(nyEvents.map((e, i) => ({ html: (nyEvents.findIndex((x) => x.start.slice(0, 10) === e.start.slice(0, 10)) === i ? `<span id="d-${e.start.slice(0, 10)}"></span>` : "") + card(e), item: listItem(e, e.start.slice(0, 10), "event") })), "/month/", {}) || empty(`${nyYear}年のお正月の開催情報は、まだ掲載していません。公式の発表を確かめて、順に載せます。`)}
<p class="meta">初詣の時期は、神社の周りが混み合います。時刻や奉納の有無は、出かける前に、それぞれの公式情報で確かめてください。</p>
${furusatoNational(nyEvents.length ? nyEvents : upcoming, "month_furusato")}
${otherWays("/shogatsu.html", { lead: months.includes(`${nyYear}-01`) ? [[`/month/${nyYear}-01.html`, `${nyYear}年1月の神楽`]] : [] })}`,
  }));
}

// ---------- はじめての神楽ガイド(「神楽 初めて」「夜神楽 服装」などの検索に当てる、読み物) ----------
{
  const title = "はじめての神楽ガイド 持ち物・服装・交通の準備";
  write("dist/guide.html", layout({
    title: `${title} | ${cfg.siteName}`,
    desc: "はじめての神楽観覧に向けて、見どころ・マナーと夜神楽の服装・持ち物、公共交通やレンタカーでの行き帰りを紹介。不要な場面も含めて準備を選べます。公式案内を確認し、公演前後の周辺体験もあわせて計画しましょう。",
    path: "/guide.html", active: "/guide.html", alts: [["en", "/en/guide.html"]], wide: true,
    ld: [crumbsLd([["ホーム", "/"], ["はじめての神楽ガイド"]]), {
      "@context": "https://schema.org", "@type": "Article", headline: title, inLanguage: "ja", datePublished: '2026-10-20', dateModified: GUIDE_CHECKED,
      author: ORG_LD, publisher: ORG_LD,
      mainEntityOfPage: `${cfg.baseUrl}/guide.html`, image: ogUrl(false),
    }],
    body: `${crumbNav([["ホーム", "/"], ["はじめての神楽ガイド"]])}${hero("はじめての神楽ガイド", "見どころ・マナー・服装と持ち物")}<div class="prose guide">${phrasesHtml(guideHtml({
      esc,
      supplies: offersFor(visitorPlanning, 'supplies', { guide: true }, today),
      rentalHtml:rentalSearch(visitorPlanning,{guide:true},today,'guide_rental'),
      kaguraLink: (k) => (kaguras.includes(k) ? `<a href="${kaguraHref(k)}">${esc(k)}</a>` : esc(k)),
    }))}</div>`,
  }));
}

// 周辺体験は、一般的な観覧ガイドと分けて地域・確認日を明示する。
write('dist/experiences.html',layout({
  title:`神楽の前後に楽しむ体験を全国47都道府県から探す | ${cfg.siteName}`,
  desc:padDesc('神楽の公演前後に楽しむ体験を、全国47都道府県から探せます。開催地域に合わせて陶芸やものづくり、自然体験、日帰り温泉などを検討し、リンク先で日付・所要時間・会場からの距離を確認して旅の予定を組みましょう。'),
  path:'/experiences.html',ld:[crumbsLd([['ホーム','/'],['はじめての神楽ガイド','/guide.html'],['公演前後の周辺体験']]),{'@context':'https://schema.org','@type':'Article',headline:'神楽の前後に楽しむ周辺体験',inLanguage:'ja',datePublished:PLANNING_CHECKED,dateModified:PLANNING_CHECKED,author:ORG_LD,publisher:ORG_LD,mainEntityOfPage:`${cfg.baseUrl}/experiences.html`,image:ogUrl(false)}],
  body:`${crumbNav([['ホーム','/'],['はじめての神楽ガイド','/guide.html'],['公演前後の周辺体験']])}${hero('神楽の前後も、土地を楽しむ','全国47都道府県から、もうひとつの寄り道を。')}${phrasesHtml(`<p>神楽を観に行く土地で、ものづくりや自然体験、日帰り温泉も楽しめます。行き先の都道府県から探せます。</p>${experienceDirectory(experienceAff,{rakuten:rakutenOn})}${offerCards(visitorPlanning,'experiences',{guide:true},today,'experience_guide')}<h2>神楽の予定から旅を組み立てる</h2><p><a class="btn" href="/calendar.html">公演の日付・地域を探す</a> <a class="btn ghost" href="/guide.html#transport">行き帰りの交通を確認</a> <a class="btn ghost" href="/guide.html#packing">持ち物を選ぶ</a></p>`)}`
}));

// ---------- 神楽の歴史(総論と年表、古代・中世・近世・近代の4ページ) ----------
{
  const pages = historyPages({ esc, kaguraLink: (k) => (kaguras.includes(k) ? `<a href="${kaguraHref(k)}">${esc(k)}</a>` : esc(k)) });
  for (const [key, pg] of Object.entries(pages)) {
    const path = key === "index" ? "/history/" : `/history/${key}.html`;
    const era = HISTORY_ERAS.find((e) => e.slug === key);
    const crumbs = key === "index" ? [["ホーム", "/"], ["神楽の歴史"]] : [["ホーム", "/"], ["神楽の歴史", "/history/"], [era.title]];
    write(`dist${key === "index" ? "/history/index.html" : path}`, layout({
      title: `${pg.title} | ${cfg.siteName}`, desc: clip(pg.desc, 160), path, active: "/history/", alts: key === "index" ? [["en", "/en/history.html"]] : [], wide: true,
      ld: [crumbsLd(crumbs.map(([t, h]) => [t, h])), {
        "@context": "https://schema.org", "@type": "Article", headline: pg.title, inLanguage: "ja", datePublished: HISTORY_CHECKED, dateModified: HISTORY_CHECKED,
        author: ORG_LD, publisher: ORG_LD, mainEntityOfPage: `${cfg.baseUrl}${path}`, image: ogUrl(false),
      }],
      body: `${crumbNav(crumbs)}${hero(esc(pg.h1), esc(pg.sub))}<div class="prose history">${phrasesHtml(historyReader(key, pg.body()))}</div>${key === "index" ? learnBlock(moreOffers, { kagura: "*" }, today, "history_learn") : ""}`,
    }));
  }
}

// ---------- English pages (/en/): 海外からの旅行者向け。トップ・ガイド・種類の一覧・歴史・日程・定期公演と、種類ごとのページ ----------
const enPages = (() => {
  // 種類: 日本語の「種類で探す」と同じ順番・同じ種類。県は、これからの開催・定期公演の県(なければ、その神楽の地元の県)
  const styles = kaguras.map((k) => {
    const ps = [...new Set([...upcoming, ...regular].filter((x) => x.kagura === k).map((x) => x.prefecture))];
    return { key: k, prefs: ps.length ? ps : [kaguraHome(k)].filter(Boolean), indexed: kaguraIndexed(k) };
  });
  return englishPages({ esc, upcoming, regular, styles, kaguraHref: (k) => (kaguras.includes(k) ? kaguraHref(k) : null), infoJa: kaguraInfo, infoEn: kaguraInfoEn, regularEn, prefInfo, today });
})();
{
  // 英語のトップ: 日本語のトップと同じ絵。見出しは横書きで、フレーズごとに順に現れる(題は「Kagura: …」を、コロンで分ける)
  const heroEn = (h, p) => `<section class="hero home-hero">
<picture class="hero-art"><source media="(max-width: 640px)" srcset="/hero-sp.webp" width="1122" height="1402"><img src="/hero-pc.webp" width="1774" height="887" alt="Watercolor of a masked dancer holding a paper wand, dancing in a kagura hall at night" fetchpriority="high" decoding="async"></picture>${sparksHtml}
<div class="copy"><h1>${h.split(/(?<=:) /).map((t) => `<span class="ph">${esc(t)}</span>`).join(" ")}</h1><p><span class="ph ph3">${esc(p)}</span></p></div></section>`;
  for (const pg of enPages) {
    const crumbs = pg.crumbs ?? [["Home", "/en/"], [pg.h1]];
    const top = pg.path === "/en/";
    // メニューで「いまいる場所」: 種類ごとのページは「Kagura styles」、定期公演は「Calendar」の中
    const active = pg.path.startsWith("/en/kagura/") ? "/en/kagura/" : pg.path;
    write(`dist${top ? "/en/index.html" : pg.path}`, layout({
      lang: "en", title: pg.title, desc: pg.desc, path: pg.path, active, alts: pg.ja ? [["ja", pg.ja]] : [], noindex: !!pg.noindex,
      ld: [...(top ? [] : [crumbsLd(crumbs)]), { "@context": "https://schema.org", "@type": pg.type ?? "Article", [pg.type === "CollectionPage" ? "name" : "headline"]: pg.h1, inLanguage: "en", datePublished: pg.published ?? (pg.key.startsWith("style:") || ["calendar", "regular"].includes(pg.key) ? EN_UPDATED : EN_CHECKED), dateModified: pg.modified ?? EN_UPDATED, author: ORG_LD, publisher: ORG_LD, mainEntityOfPage: `${cfg.baseUrl}${pg.path}`, image: ogUrl(true), ...(pg.about ? { about: pg.about } : {}) }],
      body: `${top ? "" : `<nav class="crumbs" aria-label="Breadcrumb"><ol>${crumbs.map(([t, h]) => (h ? `<li><a href="${h}">${esc(t)}</a></li>` : `<li aria-current="page">${esc(t)}</li>`)).join("")}</ol></nav>`}${top ? heroEn(pg.h1, pg.sub) : hero(esc(pg.h1), esc(pg.sub))}<div class="prose en">${pg.body()}</div>`,
    }));
  }
}

// 英語版の、やめた種類のページ(同じく、新しいページへ案内する)
for (const m of kaguraNames.moved ?? []) {
  if (!m.en?.slug || enPages.some((p) => p.path === `/en/kagura/${m.en.slug}.html`)) continue;
  const enTo = enPages.some((p) => p.path === m.en.to.split("#")[0]) ? m.en.to : "/en/kagura.html";
  write(`dist/en/kagura/${m.en.slug}.html`, layout({
    lang: "en", title: `${m.en.name}: this page has moved | Kagura Meguri`, desc: `Our page on ${m.en.name} has moved to a new address.`,
    path: `/en/kagura/${m.en.slug}.html`, noindex: true,
    head: `<meta http-equiv="refresh" content="0;url=${esc(enTo)}">`,
    body: `<section class="hero"><h1>This page has moved</h1></section><p class="lead">We reorganised our pages on kagura in Hiroshima Prefecture.</p><p><a class="btn" href="${esc(enTo)}">Go to the new page</a></p>`,
  }));
}

// ---------- 固定ページ ----------
// 協賛・主催者・運営者情報・規約などの本文も、ガイド・歴史と同じく、ことばの切れ目で折り返す(2026-11-15 運営者の依頼。以前は文字の途中で折り返していた)
const doc = (path, title, desc, inner, opts = {}) => {
  const crumbs = [["ホーム", "/"], ...(opts.crumbs ?? []), [title]];
  write(`dist${path}`, layout({ title: `${title} | ${cfg.siteName}`, desc, path, ld: crumbsLd(crumbs), body: `${crumbNav(crumbs)}${hero(title, opts.lead ?? "")}<div class="prose${opts.cls ? ` ${opts.cls}` : ""}">${phrasesHtml(inner)}</div>`, ...opts.layout }));
};

doc("/submit.html", "掲載の依頼", "神楽の開催情報の掲載依頼フォーム", `<p>神楽の開催情報をお送りください。公式情報で内容を確かめてから掲載します。掲載される場所や流れは<a href="/organizers.html">主催者の方へ</a>をご覧ください。</p>${submitForm(cfg)}`, { lead: "掲載は無料です。", crumbs: [["主催者の方へ", "/organizers.html"]], layout: { noindex: true, withForm: true, active: "/submit.html" } });

// 主催者の方へ(掲載の依頼を増やす。「神楽 イベント 掲載 無料」のような検索にも当てる)
doc("/organizers.html", "主催者の方へ", `神楽の主催者・神社・保存会・神楽団・自治体・観光協会の皆さまへ。${cfg.siteName}では、神楽の開催情報を無料で掲載しています。掲載される場所や送り方、掲載までの流れ、訂正・削除の方法をご案内します。`,
  organizersHtml({ esc, siteName: cfg.siteName, formReady: formReady(cfg) }),
  { lead: "神楽の開催情報を、無料で掲載します。", layout: { active: "/organizers.html" } });

// 広告・協賛のご案内(媒体資料。MON-2。2026-11-14 に作り直した。細かく書かず、内容・期間・ご予算を相談しながら決められることを伝える。例のリンクは、実在する県・種類・開催・定期公演のページ)
const kaguraEg = kaguras.find((k) => upcoming.some((e) => e.kagura === k) || regular.some((r) => r.kagura === k));
doc("/sponsor.html", "広告・協賛のご案内", `観光協会・宿・道の駅・お店の皆さまへ。${cfg.siteName}の協賛枠・記事広告・年間協賛のご案内です。神楽を観に出かける方に、地域の情報を届けます。内容・期間・ご予算は、ご相談しながら決められます。`,
  sponsorHtml({ esc, siteName: cfg.siteName,
    pref: prefs.length ? { name: prefs[0], href: prefHref(prefs[0]) } : undefined,
    kagura: kaguraEg ? { name: kaguraEg, href: kaguraHref(kaguraEg) } : undefined,
    ev: upcoming.length ? { name: upcoming[0].name, href: `/events/${upcoming[0].id}.html` } : undefined,
    reg: regular.length ? { name: regular[0].name, href: `/regular/${regular[0].id}.html` } : undefined, prices: cfg.sponsorPrices ?? {},
    facts: { events: upcoming.length, prefs: prefs.length, kaguras: kaguras.length, regular: regular.length },
    stats: statsFresh(mediaStats, today) ? mediaStats : null }),
  { lead: "神楽を観に出かける方へ、地域の情報を届けます。", cls: "sp-page", layout: { head: SPONSOR_CSS, active: "/sponsor.html" } });
// 記事広告の見本(架空の宿。noindex で、サイトマップにも入れない)。見出しは記事の題、要点に「見本」と書く
{
  const crumbs = [["ホーム", "/"], ["広告・協賛のご案内", "/sponsor.html"], ["記事広告の見本"]];
  write("dist/pr/sample.html", layout({
    title: `記事広告の見本 | ${cfg.siteName}`, desc: "記事広告(編集部が取材して書く、PR記事)の見本です。架空の温泉宿を例に、神楽の日の過ごし方を紹介する記事の形をご覧いただけます。", path: "/pr/sample.html", active: "/pr/sample.html", noindex: true, ld: crumbsLd(crumbs), head: SPONSOR_CSS,
    body: `${crumbNav(crumbs)}${hero(esc(SAMPLE_SPONSOR.article.title), "記事広告の見本です。宿は架空のものです。")}<div class="prose">${sponsorArticleSampleHtml({ esc, siteName: cfg.siteName })}</div>`,
  }));
}

doc("/about.html", "運営者情報", `${cfg.siteName}の運営者情報です。全国の神楽の開催情報をまとめる目的、運営者と連絡先、開催情報の集め方と出典の示し方、訂正のご依頼の方法、広告などによる収益について説明しています。`, `
<p class="symbol"><img src="/symbol.png" alt="${esc(op.name)}のシンボル" width="120" height="120"></p>
<table class="info"><tr><th>サイト名</th><td>${esc(cfg.siteName)}</td></tr><tr><th>運営者</th><td>${esc(op.name)}</td></tr>
<tr><th>連絡先</th><td><a class="textlink" href="/contact.html">お問い合わせフォーム</a></td></tr><tr><th>開設</th><td>${esc(op.established)}</td></tr></table>
<h2>このサイトについて</h2>
<p>${esc(cfg.siteName)}は、全国の神楽の開催情報を、探しやすくまとめたサイトです。地域の神社や保存会が受け継いできた神楽に出会うきっかけになれば、と考えています。</p>
<h2>掲載情報について</h2>
<p>開催情報は、主催者からの投稿と、公開されている情報をもとに掲載しています。日時・会場・料金の変更や、中止もあります。出かける前に、主催者の公式情報をご確認ください。</p>
<dl class="about-points"><div><dt>出典と確認日</dt><dd>主催者・自治体・観光協会などの公式情報を出典にしています。各ページの下に、出典の名前と確認した日を載せています。</dd></div>
<div><dt>更新</dt><dd>公開されている情報は、プログラムで定期的に確かめています。取得元のページから開催情報が消えたときは、掲載を取り下げます。終わった開催は、一覧と検索結果から外します。</dd></div>
<div><dt>訂正・削除</dt><dd><a href="/contact.html">お問い合わせ</a>からご連絡ください。主催者の方からのご依頼は、確認のうえ速やかに反映します。</dd></div>
<div><dt>解説の文章</dt><dd>神楽の種類や地域の解説は、文化庁の「文化遺産オンライン」や自治体、観光協会などの公開情報をもとに書き、参考にした資料へのリンクを載せています。資料の選び方と訂正の受け付けは、<a href="/editorial-policy.html">解説の編集方針</a>に書いています。</dd></div></dl>
<p>最終更新: ${esc(op.updated)}</p>
<h2>収益について</h2>
<p>${cfg.adsense.client || hasAffiliate ? `当サイトは、${[cfg.adsense.client ? "広告" : "", hasAffiliate ? "アフィリエイトプログラム" : ""].filter(Boolean).join("および")}による収益で運営しています。` : "現在、当サイトは広告やアフィリエイトによる収益を得ていません。今後導入する場合は、始める前にこの記載とプライバシーポリシーを更新します。"}</p>
<p>広告・協賛の掲載をご検討の方は、<a href="/sponsor.html">広告・協賛のご案内</a>をご覧ください。協賛の有無で、開催情報の掲載や並び順は変わりません。</p>
<p>情報の集め方や免責については、<a href="/disclaimer.html">免責事項・情報の取り扱い</a>をご覧ください。</p>`);

doc("/contact.html", "お問い合わせ", `${cfg.siteName}へのお問い合わせフォームです。掲載中の開催情報の訂正や削除のご依頼、サイトの不具合のご報告などを受け付けています。新しい開催情報の掲載は、掲載の依頼フォームをご利用ください。`, `
<p>掲載の訂正や削除、広告・協賛のご相談はこちらからお送りください。</p>
<p>サイトの不具合や、その他のお問い合わせも受け付けています。</p>
<p>新しい開催情報の掲載は、<a href="/submit.html">掲載の依頼フォーム</a>をご利用ください。</p>
${contactForm(cfg)}`, { layout: { withForm: true } });

// プライバシーポリシー・免責事項: 設定(広告・アクセス解析・アフィリエイト・フォーム送信先・自動取得)に合わせて、本文が変わる
const SOURCES_FILE = process.env.SOURCES_FILE ?? "data/sources.json";
const autoSources = existsSync(SOURCES_FILE) ? readJson(SOURCES_FILE).filter((s) => s.enabled !== false && s.termsChecked).map((s) => s.name) : [];
const policyCtx = {
  cfg, op, mailLink, auto: autoSources, autoPublish: cfg.collect?.autoPublish !== false,
  hasAds: !!cfg.adsense.client, hasGA: !!cfg.analyticsId, hasCB: true, hasGC: !!cfg.goatcounter, hasAffil: hasAffiliate,
  form: { ready: formReady(cfg), providerName: cfg.form?.providerName },
};
doc("/privacy.html", "プライバシーポリシー", `${cfg.siteName}のプライバシーポリシーです。取得する情報と利用目的、外部サービスへの情報の送信、Cookie、個人情報の開示・訂正・削除のご請求について定めています。`, privacyHtml(policyCtx));
// 解説の編集方針(2026-11-26 神楽の関係者からの指摘を受けて作った): 資料の基準、呼び名の書き方、確認日、訂正の受け付けと記録。
// 訂正の記録は data/corrections.json(新しい順に出す)。協力・監修の名前は、本人の承諾を得た場合だけ載せる
const corrections = existsSync("data/corrections.json") ? readJson("data/corrections.json") : [];
doc("/editorial-policy.html", "解説の編集方針", `${cfg.siteName}の、神楽の種類・地域・歴史の解説の書き方です。使う資料の基準、呼び名の書き方、起源の説の扱い、確認日、誤りのご指摘の受け付けかたと、これまでの訂正の記録を載せています。`, `
<p>神楽の種類、都道府県ごとの概要、神楽の歴史の解説は、編集部が公開されている資料を読んでまとめています。研究者や保存団体による監修は受けていません。</p>
<dl class="about-points"><div><dt>使う資料</dt><dd>文化庁や自治体の文化財の解説、調査報告書、研究論文、保存会・神社・神楽団の公式の案内を優先します。観光協会や広報の説明を使うときは、「〇〇によると」と出どころを書きます。Wikipedia、個人のサイト、まとめサイトは出典にしません。</dd></div>
<div><dt>呼び名</dt><dd>神楽の呼び名は、地域や立場によって違います。種類のページの冒頭に、その名前が何を指し、誰が使っている呼び名かを書きます。「種類で探す」に並ぶ名前には、地域の呼び名、祭りの名前、舞の形式の名前が混じっていて、どれも同じ意味の「流派」ではありません。</dd></div>
<div><dt>起源や成り立ち</dt><dd>説が分かれるものは、断定しません。誰の説明かを書き、複数の説明があるときは並べて書きます。</dd></div>
<div><dt>確認日</dt><dd>解説ごとに、資料を確かめた日を載せます。</dd></div>
<div><dt>誤りのご指摘</dt><dd><a href="/contact.html">お問い合わせフォーム</a>で受け付けています。資料で確かめたうえで直し、下の「訂正の記録」に残します。地域の方、保存団体の方、研究者の方からの情報をお待ちしています。</dd></div>
<div><dt>協力・監修</dt><dd>ご協力いただいた方のお名前は、ご本人の承諾を得た場合だけ載せます。</dd></div></dl>
<h2 id="corrections">訂正の記録</h2>
${corrections.length ? `<dl class="about-points corrections">${corrections.map((c, i) => [c, i]).sort((a, b) => b[0].date.localeCompare(a[0].date) || a[1] - b[1]).map(([c]) => c).map((c) => `<div><dt>${esc(jpDate(c.date))}</dt><dd>${esc(c.text)}</dd></div>`).join("")}</dl>` : `<p>まだありません。</p>`}`);
doc("/terms.html", "利用規約", `${cfg.siteName}の利用規約です。サイトの利用条件、開催情報の投稿の扱い、禁止事項、免責、規約の変更、準拠法と管轄裁判所について定めています。サイトをご利用の前にお読みください。`, termsHtml(policyCtx));
doc("/disclaimer.html", "免責事項・情報の取り扱い", `${cfg.siteName}の免責事項です。開催情報の集め方と自動処理、掲載の停止、外部サイトへのリンク、損害についての責任の範囲を説明しています。お出かけの前には、主催者の公式情報をご確認ください。`, disclaimerHtml(policyCtx));
// ---------- sitemap / robots / ads.txt / security.txt / 404 ----------
// lastmod は「そのページの中身が変わった日」(出典の確認日)にする。ビルドした日を全ページに入れると、検索エンジンに信頼されなくなる
const staticDay = (() => { const m = String(op.updated ?? "").match(/(\d{4})年(\d{1,2})月(\d{1,2})日/); return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : nowJst.slice(0, 10); })();
const allDay = lastmodOf([...upcoming, ...regular]);
const sm = [
  ['/quiz.html', QUIZ_CHECKED],
  ['/experiences.html', PLANNING_CHECKED],
  ["/", allDay], ["/map.html", allDay], ["/calendar.html", allDay], ["/kagura/", allDay],
  // 日付で変わるページ: 「その週末・その月になった日」と、載せている情報の確認日の、新しいほう
  ["/weekend.html", maxDay(daysBetween(addDays(today, -6), today).find((d) => weekendRange(d).end === wk.end), [...wkEvents, ...wkRegs.map((x) => x.r), ...wkDaily.map((x) => x.r)].map((x) => x.checked))],
  ["/this-month.html", maxDay(`${mk}-01`, [...tmEvents, ...tmRegs.map((x) => x.r), ...tmDaily.map((x) => x.r)].map((x) => x.checked), events.filter((e) => e.start.slice(0, 7) === mk && !isUpcoming(e)).map((e) => addDays((e.end || e.start).slice(0, 10), 1)).filter((d) => d <= today))],
  ...(nyEvents.length ? [["/shogatsu.html", lastmodOf(nyEvents)]] : []),
  ["/guide.html", GUIDE_CHECKED], ["/history/", HISTORY_CHECKED], ...HISTORY_ERAS.map((e) => [`/history/${e.slug}.html`, HISTORY_CHECKED]), ["/organizers.html", staticDay], ["/sponsor.html", staticDay],
  ["/about.html", staticDay], ["/contact.html", staticDay], ["/editorial-policy.html", maxDay(staticDay, corrections.map((c) => c.date))], ["/privacy.html", (() => { const m = privacyUpdated(cfg).match(/(\d{4})年(\d{1,2})月(\d{1,2})日/); return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : staticDay; })()], ["/terms.html", staticDay], ["/disclaimer.html", staticDay],
  // 検索に載せないページ(noindex)は、サイトマップにも入れない
  // 開催予定がなくても、これまでの開催と解説で検索に残す種類・県のページ(kaguraIndexed / prefIndexed)も入れる
  ...kaguras.filter(kaguraIndexed).map((k) => [kaguraHref(k), lastmodOf([...upcoming, ...regular].filter((x) => x.kagura === k).concat(upcoming.some((e) => e.kagura === k) || regular.some((r) => r.kagura === k) ? [] : pastRecords(events.filter((e) => e.kagura === k))))]),
  ...[...new Set([...events, ...regular].map((e) => e.prefecture))].sort(byPref).filter(prefIndexed).map((p) => [prefHref(p), lastmodOf([...upcoming, ...regular].filter((x) => x.prefecture === p).concat(prefs.includes(p) ? [] : pastRecords(events.filter((e) => e.prefecture === p))))]),
  ...months.map((k) => [`/month/${k}.html`, lastmodOf(monthMap.get(k))]),
  ...upcoming.map((e) => [`/events/${e.id}.html`, e.checked ?? nowJst.slice(0, 10)]),
  // 終わった開催のうち、検索に残すページ(次の回がなく、説明があり、終わってから400日以内)
  ...events.filter((e) => pastOf.get(e.id)?.indexed).map((e) => [`/events/${e.id}.html`, e.checked ?? nowJst.slice(0, 10)]),
  ...regular.map((r) => [`/regular/${r.id}.html`, r.checked ?? nowJst.slice(0, 10)]),
  // 英語のページ: 中身が変わった日(日程の表があるページは、載せている開催の確認日の新しいほう)
  ...enPages.filter((p) => !p.noindex).map((p) => [p.path, p.key === "calendar" ? maxDay(EN_UPDATED, allDay) : p.key === "regular" ? maxDay(EN_UPDATED, lastmodOf(regular)) : p.modified ?? EN_UPDATED]),
];
const urls = sm.map(([u]) => u);
write("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sm.map(([u, d]) => `<url><loc>${cfg.baseUrl}${u}</loc><lastmod>${d}</lastmod></url>`).join("")}</urlset>`);

// ---------- 新着フィード(Atom)・カレンダー購読(ICS)・共有画像 ----------
const xml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
const feedItems = [...upcoming.map((e) => ({ id: e.id, title: e.name, href: `/events/${e.id}.html`, day: e.checked ?? nowJst.slice(0, 10), summary: `${jpDate(e.start.slice(0, 10))} ${e.prefecture}${e.city ?? ""} ${e.venue ?? ""}。${e.description ?? ""}` })),
  ...regular.map((r) => ({ id: r.id, title: r.name, href: `/regular/${r.id}.html`, day: r.checked ?? nowJst.slice(0, 10), summary: `${r.schedule} ${r.prefecture}${r.city ?? ""} ${r.venue ?? ""}。${r.description ?? ""}` }))]
  .sort((a, b) => b.day.localeCompare(a.day)).slice(0, 30);
write("dist/feed.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="ja"><title>${xml(cfg.siteName)} 新着の開催情報</title><subtitle>${xml(cfg.description)}</subtitle><link href="${cfg.baseUrl}/feed.xml" rel="self"/><link href="${cfg.baseUrl}/"/><id>${cfg.baseUrl}/</id><updated>${allDay}T00:00:00+09:00</updated><author><name>${xml(op.name)}</name></author>${feedItems.map((i) => `<entry><title>${xml(i.title)}</title><link href="${cfg.baseUrl}${i.href}"/><id>${cfg.baseUrl}${i.href}</id><updated>${i.day}T00:00:00+09:00</updated><summary>${xml(i.summary.trim())}</summary></entry>`).join("")}</feed>\n`);
write("dist/events.ics", vcal(upcoming));
mkdirSync(OUT, { recursive: true });
copyFileSync(`assets/vendor/yuji-syuku/${TITLE_FONT}`, `${OUT}/${TITLE_FONT}`);
copyFileSync("assets/vendor/yuji-syuku/OFL.txt", `${OUT}/yuji-syuku-OFL.txt`);
// 運営者のシンボル(ヘッダー・ファビコン・ホーム画面・構造化データのロゴ)。元画像から作ったものを assets/ に置いている
for (const f of ["symbol.png", "symbol-96.png", "favicon-48.png", "apple-touch-icon.png", "hero-pc.webp", "hero-sp.webp", "og.jpg", "og-en.jpg", "washi.svg", "washi-dark.svg", "pr-sponsor.svg", "pr-organizers.svg", "pr-sponsor-wide.svg", "pr-organizers-wide.svg", "shimenawa.svg", "shimenawa-stain.svg", "shimenawa-fuzz.svg", "shimenawa-end.svg", "shimenawa-end-r.svg", "shide.svg"]) copyFileSync(`assets/${f}`, `${OUT}/${f}`);
// 検索エンジンや古いブラウザは、/favicon.ico を直接見に行く。シンボルの画像から作って置く
writeFileSync(`${OUT}/favicon.ico`, pngToIco(readFileSync("assets/favicon-48.png")));

// 404: メールやSNSで URL の直後に「)にまとめています」などが続き、メールの画面がそこまでリンクにしたとき、もとのページへ移す。
// 11/08 の営業メールの「(https://kagurameguri.jp/sponsor.html)にまとめています」で起きた。「.html」や「/」の直後が閉じかっこ・句読点のときだけ。
// 移す先は、このサイトのパスだけ(「//」で始まる別のサイトへは移さない)。移した先が無ければ、ふつうの 404 のまま
const fixTrailingJunk = `(function(){try{var p=decodeURIComponent(location.pathname),c=")）]」』、。,";var i=p.indexOf(".html"),to="",at=function(k){var ch=p.charAt(k);return ch!==""&&c.indexOf(ch)>=0};if(i>0&&at(i+5))to=p.slice(0,i+5);else if(at(1))to="/";if(!to||to.charAt(1)==="/")return;location.replace(encodeURI(to)+location.search+location.hash)}catch(e){}})();`;
write("dist/404.html", layout({
  title: `ページが見つかりません | ${cfg.siteName}`, desc: "お探しのページは見つかりませんでした", path: "/404.html", noindex: true,
  body: `${hero("ページが見つかりません", "URLが変わったか、掲載がすでに終了している可能性があります。")}
<p><a class="btn" href="/">開催予定を見る</a> <a class="btn ghost" href="/calendar.html">公演検索</a></p>
<script>${fixTrailingJunk}</script>`,
}));

if (cfg.domain) write("dist/CNAME", cfg.domain + "\n");
write("dist/robots.txt", `User-agent: *\nAllow: /\nSitemap: ${cfg.baseUrl}/sitemap.xml\n`);
// IndexNow のキーのファイル(このサイトの持ち主が送ったことを、Bing などが確かめる。公開してよい値)
if (validIndexNowKey(SEO.indexNowKey)) write(`dist/${SEO.indexNowKey}.txt`, SEO.indexNowKey);
if (cfg.adsense.client) write("dist/ads.txt", `google.com, ${cfg.adsense.client.replace("ca-", "")}, DIRECT, f08c47fec0942fa0\n`);
// セキュリティ連絡先(RFC 9116)。メールアドレスは、お問い合わせフォームのURLで代える
const expires = new Date(asMs(nowJst) + 365 * 864e5).toISOString();
const securityTxt = `Contact: ${cfg.baseUrl}/contact.html\nExpires: ${expires}\nPreferred-Languages: ja, en\nCanonical: ${cfg.baseUrl}/.well-known/security.txt\n`;
write("dist/.well-known/security.txt", securityTxt);
write("dist/security.txt", securityTxt);
// GitHub Pages は無視するが、Cloudflare Pages / Netlify へ移したときに、本物のHTTPヘッダになる設定
write("dist/_headers", `/*\n  Strict-Transport-Security: max-age=63072000; includeSubDomains\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()\n  Cross-Origin-Opener-Policy: same-origin\n`);
console.log(`built: ${events.length} events (${upcoming.length} upcoming), ${regular.length} regular, ${urls.length} pages`);
// 協賛枠: 契約の終わりまで載り続けるか(祭りの時期が過ぎて、載る場所がなくなる契約を知らせる。公開は止めない)
for (const c of sponsorCoverage(sponsorsData, { events, regular, today })) {
  if (!c.pages) console.warn(`SPONSOR_NO_PAGE: ${c.id} は、いま載るページがありません(placements を見直してください)`);
  else if (c.short) console.warn(`SPONSOR_ENDS_EARLY: ${c.id} は、契約の終わり(${c.end})より前の ${c.last} の後、載る場所がなくなる見込みです(地域の枠 area にすると続けて載ります)`);
}


// Version-pinned local CMP assets, including its MIT license. No CDN runtime dependency.
mkdirSync(`${OUT}/vendor/cookieconsent-3.2.1`, { recursive: true });
for (const f of ["cookieconsent.umd.js", "cookieconsent.css", "LICENSE"]) copyFileSync(`assets/vendor/cookieconsent-3.2.1/${f}`, `${OUT}/vendor/cookieconsent-3.2.1/${f}`);
copyFileSync("scripts/client/consent-manager.js", `${OUT}/consent-manager.js`);
