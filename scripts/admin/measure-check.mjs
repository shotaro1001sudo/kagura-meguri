// 毎朝の取得(Apps Script の dailyKaguraAnalyticsSync)が、その日に済んだかの点検(MEAS-20261214-1、2026-12-19)。
//   非公開スプレッドシートの「14_計測実行」の、今日の全体の行(ID が日付だけ)が 9:00(日本時間)までに無い・success でないときに知らせる。
//   これまでは3日に1回の分析で初めて分かり、抜けた日の内訳(13_計測内訳)は取り戻せなかった(11/11〜13、11/22、11/30〜12/1、12/9〜12)。
//
// 使い方(毎日 9:10 ごろの予定タスク「kagurameguri-measure-check」が動かす。手でも同じ):
//   1. Google Drive のコネクタ(または Google Sheets のコネクタ)で、統合管理台帳の「14_計測実行」を読み、
//      そのまま(表の行の配列・CSV のどちらでもよい)ファイルに保存する。例: analytics/runs-today.json
//   2. node scripts/admin/measure-check.mjs analytics/runs-today.json
//      → analytics/measure-check.json に結果を書き、1行の文を出す。知らせるべきとき(抜け・失敗)は終了コード 1
//   --now=2026-12-19T09:10:00+09:00 で時刻を差し替えられる(試すとき)
//
// 読むのは ID・status・fetched_at_JST の3列だけ。notes(原因コード)は先頭 80 字だけを文に添える。
// 個人を特定できる情報は扱わない(このシートにはもともと無い)。外へは何も送らない(知らせるのは予定タスクの通知)。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const JST = 9 * 3600e3;
export const DEADLINE_HOUR = 9; // 9:00 の分析の前。取得は 7 時台、取り直しは 8 時台
export const OK_STATUS = "success";

const dayOf = (ms) => new Date(ms + JST).toISOString().slice(0, 10);
const hourOf = (ms) => new Date(ms + JST).getUTCHours();
const addDays = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 86400e3).toISOString().slice(0, 10);

// CSV(Drive のコネクタが返す形)の1行を、引用符つきの値も含めて分ける
function csvRows(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/**
 * 14_計測実行 を [{ id, status, fetchedAt, notes }] にする。受け付ける形:
 *   表の行の配列([["ID","status",...],[...]])・{ values: [[...]] }(Sheets のコネクタ)・行のオブジェクトの配列・CSV の文字列
 * 見出しの行(ID と status がある行)が見つからなければ null
 */
export function parseRuns(input) {
  let rows = input;
  if (typeof rows === "string") {
    const t = rows.replace(/^\uFEFF/, "").trim();
    try { rows = JSON.parse(t); } catch { rows = csvRows(t); }
  }
  if (rows && !Array.isArray(rows) && Array.isArray(rows.values)) rows = rows.values;
  if (!Array.isArray(rows)) return null;
  if (rows.length && rows.every((r) => r && typeof r === "object" && !Array.isArray(r))) {
    return rows.map((r) => ({ id: String(r.ID ?? r.id ?? "").trim(), status: String(r.status ?? "").trim(), fetchedAt: String(r.fetched_at_JST ?? r.fetchedAt ?? "").trim(), notes: String(r.notes ?? "").trim() }));
  }
  const h = rows.findIndex((r) => Array.isArray(r) && r.map((c) => String(c).trim()).includes("ID") && r.map((c) => String(c).trim()).includes("status"));
  if (h < 0) return null;
  const head = rows[h].map((c) => String(c).trim());
  const col = (name) => head.indexOf(name);
  const [ci, cs, cf, cn] = [col("ID"), col("status"), col("fetched_at_JST"), col("notes")];
  return rows.slice(h + 1).filter((r) => Array.isArray(r)).map((r) => ({
    id: String(r[ci] ?? "").trim(), status: String(r[cs] ?? "").trim(), fetchedAt: cf >= 0 ? String(r[cf] ?? "").trim() : "", notes: cn >= 0 ? String(r[cn] ?? "").trim() : "",
  })).filter((r) => r.id);
}

// シートの ID は、日付の書式のままだと「2026/12/19」や「2026-12-19 0:00:00」で返ることがある
const normId = (id) => {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T]0{1,2}:00(?::00)?)?((?:-[A-Z0-9_]+)?)$/.exec(id);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}${m[4]}` : id;
};

/**
 * 今日の全体の行を確かめる。返す state:
 *   ok(success)/ waiting(9:00 前でまだ無い。知らせない)/ missing(9:00 を過ぎても無い)/ failed(success でない)/ unreadable(表が読めない)
 * recentMissing: 直近7日(今日を除く)で、全体の行が無い・success でない日
 */
export function checkRuns(runs, nowMs = Date.now()) {
  const day = dayOf(nowMs), late = hourOf(nowMs) >= DEADLINE_HOUR;
  if (!Array.isArray(runs)) return { state: "unreadable", alert: true, day, message: `14_計測実行 の表を読めませんでした(見出しの ID・status が見つからない)。シートの名前と、コネクタの読み方を確かめてください` };
  const overall = new Map();
  for (const r of runs) { const id = normId(r.id); if (/^\d{4}-\d{2}-\d{2}$/.test(id)) overall.set(id, { ...r, id }); }
  const recentMissing = [];
  for (let i = 7; i >= 1; i--) { const d = addDays(day, -i), r = overall.get(d); if (!r || r.status !== OK_STATUS) recentMissing.push(r ? `${d}(${r.status || "空"})` : d); }
  const row = overall.get(day);
  const note = (r) => (r?.notes ? `。notes: ${r.notes.slice(0, 80)}` : "");
  const base = { day, checkedAt: new Date(nowMs).toISOString(), recentMissing, row: row ? { status: row.status, fetchedAt: row.fetchedAt } : null };
  if (row && row.status === OK_STATUS) return { ...base, state: "ok", alert: false, message: `${day} の毎朝の取得は済んでいます(${row.fetchedAt || "取得の時刻なし"})` };
  if (row) return { ...base, state: "failed", alert: true, message: `${day} の毎朝の取得が「${row.status || "空"}」で終わっています${note(row)}。きょうのうちに Apps Script の「実行数」を見て、dailyKaguraAnalyticsSync を手で1回実行してください(1日2回まで)` };
  if (!late) return { ...base, state: "waiting", alert: false, message: `${day} の取得の記録は、まだありません(9:00 まで待ちます)` };
  return { ...base, state: "missing", alert: true, message: `${day} の毎朝の取得の記録が、9:00 を過ぎても 14_計測実行 にありません。Apps Script の「実行数」に朝の実行が無ければ、承認が切れていないか(エディタで関数を1回実行すると分かる)を確かめ、dailyKaguraAnalyticsSync を手で1回実行してください` };
}

function main(argv) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const file = argv.find((a) => !a.startsWith("--"));
  const nowArg = argv.find((a) => a.startsWith("--now="))?.slice(6);
  const nowMs = nowArg ? Date.parse(nowArg) : Date.now();
  if (!file || !Number.isFinite(nowMs)) { console.error("使い方: node scripts/admin/measure-check.mjs <14_計測実行 を保存したファイル> [--now=2026-12-19T09:10:00+09:00]"); process.exit(2); }
  let text;
  try { text = readFileSync(file, "utf8"); } catch (e) { console.error(`読めません: ${e.message}`); process.exit(2); }
  const r = checkRuns(parseRuns(text), nowMs);
  const out = join(root, "analytics", "measure-check.json");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(r, null, 2) + "\n");
  console.log((r.alert ? "⚠ " : "") + r.message + (r.recentMissing?.length ? ` ・ 直近7日で取得が抜けた日: ${r.recentMissing.join("・")}` : ""));
  process.exit(r.alert ? 1 : 0);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
