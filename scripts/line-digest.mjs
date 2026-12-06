// LINE公式アカウントへ「これから2週間の神楽」を一斉配信する: node scripts/line-digest.mjs
// 友だちの数を見る(このPCの分析用): node scripts/line-digest.mjs stats
//
// 設定:
//   LINE_CHANNEL_ACCESS_TOKEN … LINE Developers の Messaging API のチャネルアクセストークン(長期)。
//     配信は GitHub の Secrets に、友だちの数を見るときはこのPCの admin.local.json の line.token に入れる。リポジトリのファイルには書かない。
// 送るのは、木・金の日本時間 9〜21時で、前の配信から13日たっているときだけ(2週に1回)。開催が0件なら送らない。
// トークンが空、または DRY_RUN=true のときは、文面を表示するだけ(記録もしない)。FORCE=true で、曜日・間隔の判断を飛ばす。
// 配信の記録: data/line-sent.json(日付と件数だけ。リポジトリは公開なので、友だちの数は書かない)
// 友だちの数: analytics/line-stats.json(このPCだけ。公開しない)
// テスト用の切り替え: EVENTS_FILE / LINE_SENT_FILE / LINE_NOW(日本時間 YYYY-MM-DDTHH)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { composeDigest, shouldSend, retryKey } from "./lib/line-digest.mjs";
import { addDays } from "./lib/dates.mjs";

const API = "https://api.line.me/v2/bot";
const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8").replace(/^﻿/, "")) : fallback);

async function line(token, path, init = {}) {
  const res = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init.headers }, signal: AbortSignal.timeout(20000) });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error("LINE がトークンを拒否しました。チャネルアクセストークンを発行し直して、LINE_CHANNEL_ACCESS_TOKEN を更新してください");
  if (res.status === 429) throw new Error("LINE の送信の上限に当たりました(無料の通数を使い切った可能性)。LINE公式アカウントの管理画面で、今月の通数を確かめてください");
  if (res.status === 409) return { duplicate: true }; // 同じ鍵で送り済み(再実行)
  if (!res.ok) throw new Error(`LINE API エラー: HTTP ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  return body;
}

export async function send({ now = process.env.LINE_NOW ?? new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 13), env = process.env } = {}) {
  const cfg = readJson("config.json", {});
  const today = now.slice(0, 10), hour = Number(now.slice(11, 13));
  const sentFile = env.LINE_SENT_FILE ?? "data/line-sent.json";
  const sent = readJson(sentFile, []);
  const token = env.LINE_CHANNEL_ACCESS_TOKEN ?? "", dry = !token || env.DRY_RUN === "true";
  const gate = shouldSend(sent, today, hour);
  if (!gate.ok && env.FORCE !== "true") { console.log(`送りません: ${gate.why}`); return { sent: false }; }
  const events = readJson(env.EVENTS_FILE ?? "data/events.json", []);
  const text = composeDigest(events, today, cfg.baseUrl);
  if (!text) { console.log("これから2週間の開催が0件なので、送りません"); return { sent: false }; }
  console.log(`${dry ? "【試運転・送りません】" : ""}${text}\n(${text.length}字)`);
  if (dry) return { sent: false, text };
  const r = await line(token, "/message/broadcast", { method: "POST", headers: { "X-Line-Retry-Key": retryKey(today) }, body: JSON.stringify({ messages: [{ type: "text", text }] }) });
  if (!sent.some((s) => s.date === today)) writeFileSync(sentFile, JSON.stringify([...sent, { date: today, events: text.split("\n").filter((l) => /^\d+\/\d+\(/.test(l)).length }], null, 2) + "\n");
  console.log(r.duplicate ? "この日の配信は、送り済みでした" : "送りました");
  return { sent: true, text };
}

/** 友だちの数(前日の時点)を、analytics/line-stats.json に足す。このPCの分析タスクが使う */
export async function stats({ today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) } = {}) {
  const local = readJson("admin.local.json", {});
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN || local.line?.token;
  if (!token) { console.log("トークンがありません(admin.local.json の line.token)。LINE公式アカウントの準備ができてから使います"); return null; }
  const day = addDays(today, -1);
  const r = await line(token, `/insight/followers?date=${day.replaceAll("-", "")}`);
  if (r.status !== "ready") { console.log(`${day} の数は、まだ集計中です(${r.status})`); return null; }
  const row = { date: day, followers: r.followers, targetedReaches: r.targetedReaches, blocks: r.blocks };
  const file = "analytics/line-stats.json", rows = readJson(file, []).filter((x) => x.date !== day);
  mkdirSync("analytics", { recursive: true });
  writeFileSync(file, JSON.stringify([...rows, row].sort((a, b) => a.date.localeCompare(b.date)), null, 2) + "\n");
  console.log(`${day}: 友だち追加 ${row.followers}・届く人 ${row.targetedReaches}・ブロック ${row.blocks}`);
  return row;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  (process.argv[2] === "stats" ? stats() : send()).catch((e) => { console.error(e.message); process.exit(1); });
}
