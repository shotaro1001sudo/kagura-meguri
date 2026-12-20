// 管理者用ページの写し: 画面に出ている中身を、毎日ファイルに書き出す(Muse など、PC の外の人が読めるように)
//
// 書き出す先(どれも analytics/ の中。.gitignore 済みなので GitHub には送らない。PC の Google ドライブの同期で、Drive の
// 「パソコン」→ Documents/kagura-meguri/analytics/admin-snapshot/ に届く):
//   analytics/admin-snapshot/latest.md         … 人が読む版(やること・目標と売上・数字・動いているか・開催・受信箱・営業)
//   analytics/admin-snapshot/latest.json       … 画面のデータ(/api/state・/api/overview・予定タスク)そのもの
//   analytics/admin-snapshot/daily/<日付>.md   … 日ごとの控え(KEEP_DAYS 日分。古いものは消す)
//
// 写さないもの:
//   ・パスワード・アプリパスワード・API キー・トークンなどの秘密(キーの名前で見分けて、値ごと外す)
// 振込先の口座(銀行・支店・種別・口座番号・名義)と、問い合わせした人・営業の相手の名前と連絡先は、
// 2026-12-17〜18 のオーナーの決定で、そのまま写す(口座を外すときは admin.local.json に "snapshot": { "includeBank": false })。
//
// 使い方:
//   管理者用ページが動いている間は、定期の更新(3時間おき)のたびに書き出す(server.mjs)
//   npm run admin:snapshot                … いま1回だけ書き出す(管理者用ページが動いていなければ、先に GitHub と Gmail の読み込みも行う)
//   npm run admin:snapshot -- --install   … Windows のタスク スケジューラに「毎朝7時・PC を起動したときに取り戻す」で登録する
//   npm run admin:snapshot -- --uninstall … その登録を消す
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

export const SNAPSHOT_DIR = join("analytics", "admin-snapshot");
export const KEEP_DAYS = 45;
export const TASK_NAME = "神楽めぐり 管理ページの写し";
// キーの名前で、秘密とみなすもの(値ごと外す)
const SECRET_KEY = /pass(word|wd)?$|secret|token|api_?key|client_?key|private_?key|credential|cookie|authorization|phone_?key/i;
// 振込先の口座の項目(analytics/billing.json)
export const BANK_FIELDS = ["bankName", "branchName", "accountType", "accountNumber", "accountHolder"];

/** 秘密のキーを、値ごと外した写しを返す(元のオブジェクトは変えない) */
export function stripSecrets(v) {
  if (Array.isArray(v)) return v.map(stripSecrets);
  if (v && typeof v === "object") {
    const out = {};
    for (const [k, x] of Object.entries(v)) if (!SECRET_KEY.test(k)) out[k] = stripSecrets(x);
    return out;
  }
  return v;
}

/** 写すデータを作る: 秘密を外し、口座は(入れる設定でなければ)「設定済みか」だけにする */
export function snapshotData({ state, overview, tasks, generatedAt, includeBank = true }) {
  const s = stripSecrets(state ?? {});
  if (s.pipeline?.billing && !includeBank) {
    const b = { ...s.pipeline.billing };
    for (const k of BANK_FIELDS) delete b[k];
    b.bankAccount = s.pipeline.billingReady ? "設定済み(口座の中身は写していません)" : "未設定";
    s.pipeline = { ...s.pipeline, billing: b };
  }
  // 画面の動きのためだけの項目は外す
  delete s.codeChanged; delete s.canRestart; delete s.prefectures;
  return { generatedAt, includeBank, note: "神楽めぐり 管理者用ページの写し。パスワード・キーなどの秘密は外してあります。" + (includeBank ? "" : "振込先の口座の中身は写していません。"),
    state: s, overview: stripSecrets(overview ?? null), tasks: stripSecrets(tasks ?? null) };
}

// ---------- 人が読む版(Markdown) ----------
const yen = (v) => (v == null ? "未入力" : `${Math.round(v).toLocaleString("ja-JP")}円`);
const num = (v, unit = "") => (v == null ? "—" : `${typeof v === "number" ? Math.round(v * 100) / 100 : v}${unit}`);
const cell = (v) => String(v ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "／").trim() || "—";
const table = (head, rows) => (rows.length ? [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n") : "(なし)");
const SIG = { ok: "● 正常", warn: "▲ 注意", stop: "■ 停止", unknown: "? 不明" };
const jst = (iso) => (iso ? new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ") : "—");

export function snapshotMarkdown(d) {
  const s = d.state ?? {}, o = d.overview ?? {}, L = [];
  const statusName = s.inboxStatus ?? {};
  L.push(`# 神楽めぐり 管理者用ページの写し`, "");
  L.push(`- 書き出した日時: ${jst(d.generatedAt)}(日本時間)`);
  L.push(`- 元: オーナーの PC の管理者用ページ(npm run admin)。PC が切れている日は更新されません。上の日時が古いときは、その日時の時点の内容です。`);
  L.push(`- 最後に Gmail を読み込んだ日時: ${jst(s.lastFetch)} ・ 最後の定期の更新: ${jst(s.refresh?.last?.at)}`);
  L.push(`- ${d.note}`, "");

  // 1. 動いているか(信号)
  L.push(`## 1. 動いているか`, "");
  const sig = o.ops?.signals ?? [];
  L.push(table(["仕組み", "状態", "説明", "予定"], sig.map((x) => [x.label, SIG[x.state] ?? x.state, x.detail, x.schedule])), "");

  // 2. やること(人の判断・対応が要るもの)
  L.push(`## 2. やること`, "");
  const held = (s.events ?? []).filter((e) => e.status === "pending");
  const openInbox = (s.inbox ?? []).filter((x) => ["new", "doing"].includes(x.status));
  const ps = s.pipeline?.summary ?? {};
  L.push(`- 保留中の開催(掲載か却下を決める): ${held.length} 件`);
  L.push(`- 未対応・対応中の申請・問い合わせ: ${openInbox.length} 件`);
  L.push(`- 振り返りで、自分(【人】)が行うこと: ${s.review?.actions?.length ?? 0} 件 ・ Claude に頼むこと: ${s.review?.claude?.length ?? 0} 件${s.review?.issueUrl ? `(${s.review.issueUrl})` : ""}`);
  for (const a of s.review?.actions ?? []) L.push(`  - 【人】${cell(a.text)}`);
  for (const a of s.review?.claude ?? []) L.push(`  - 【Claude】${cell(a.text)}`);
  const adv = (s.advice ?? []).filter((x) => x.status === "proposed");
  L.push(`- Claude が進められること(分析の助言・未決): ${adv.length} 件`);
  for (const a of adv) L.push(`  - ${a.id} ${cell(a.title)}`);
  const prop = (s.proposals ?? []).filter((x) => x.status === "proposed");
  L.push(`- 検索・計測の改善案(未決): ${prop.length} 件`);
  for (const a of prop) L.push(`  - ${a.id} ${cell(a.target)}: ${cell(a.change)}`);
  L.push("");

  // 3. 目標・収益
  L.push(`## 3. 目標・収益`, "");
  const r = o.revenue;
  if (r) {
    L.push(`- 目標: ${cell(r.goal?.title)}(${r.goal?.targetMonth ?? "—"} まで、残り ${r.goal?.monthsLeft ?? "—"} か月)`);
    L.push(`- 今月(${r.now?.month}): 売上の見込み ${yen(r.now?.value)} ・ 目標 ${yen(r.now?.target)}${r.now?.missing?.length ? ` ・ 未入力: ${r.now.missing.join("、")}` : ""}`);
    L.push(`- 先月(${r.prev?.month}): ${yen(r.prev?.value)}${r.prev?.missing?.length ? ` ・ 未入力: ${r.prev.missing.join("、")}` : ""}`);
    L.push(`- 採用した収益化の案で届く見込み: 月 ${yen(r.adopted?.[0])}〜${yen(r.adopted?.[1])}`, "");
    L.push(`### 月ごとの売上と目標`, "");
    L.push(table(["月", "売上", "内訳", "目標"], (r.months ?? []).map((m) => [m.month, m.future ? "—" : yen(m.value), (m.parts ?? []).map((p) => `${p.label} ${yen(p.value)}`).join("、"), yen(m.target)])), "");
    L.push(`### 売上につながる数字(今月)`, "");
    L.push(table(["数字", "今月", "目標", "先月", "ペース"], (r.leading ?? []).map((k) => [k.name, num(k.value, k.unit ?? ""), num(k.target, k.unit ?? ""), num(k.prev, k.unit ?? ""), k.pace?.state ?? "—"])), "");
  } else L.push("(目標の設定 analytics/plan.json がありません)", "");
  const mon = s.plan?.monetization ?? [];
  if (mon.length) {
    L.push(`### 収益化の案`, "");
    L.push(table(["ID", "案", "状態", "見込み(月)", "決めた日"], mon.map((m) => [m.id, m.title, s.planStatus?.[m.status] ?? m.status, m.expectedYen ? `${yen(m.expectedYen[0])}〜${yen(m.expectedYen[1])}` : "—", m.decidedAt])), "");
  }
  const er = s.earnings;
  if (er) L.push(`### 広告の報酬の自動の読み込み`, "", "```json", JSON.stringify(er, null, 1).slice(0, 3000), "```", "");

  // 4. 数字(集客)
  L.push(`## 4. 数字(集客)`, "");
  const t = o.traffic;
  if (t?.has) {
    L.push(`- 更新: ${t.updated ?? "—"}`);
    const w = (x, k) => (x ? `${num(x.cur?.[k])}(前の7日 ${num(x.prev?.[k])}。${x.cur?.from}〜${x.cur?.to})` : "—");
    L.push(`- 直近7日の訪問(セッション): ${w(t.sessions, "sessions")}`);
    L.push(`- 直近7日の検索のクリック: ${w(t.search, "clicks")} ・ 表示: ${w(t.search, "impr")}`);
    L.push(`- アフィリエイトのクリック(28日): ${num(t.affClicks28 && (typeof t.affClicks28 === "object" ? JSON.stringify(t.affClicks28) : t.affClicks28))}`, "");
    L.push(table(["週", "訪問", "検索クリック", "検索の表示", "平均順位"], (t.weeks ?? []).map((x) => [`${x.from}〜${x.to}`, num(x.sessions), num(x.clicks), num(x.impr), num(x.pos)])), "");
    if (t.queries?.length) L.push(`### 検索された言葉(28日)`, "", table(["言葉", "クリック", "表示", "順位"], t.queries.map((q) => [q.key, q.clicks, q.impr, num(q.pos)])), "");
    if (t.pages?.length) L.push(`### 検索から来たページ(28日)`, "", table(["ページ", "クリック", "表示", "順位"], t.pages.map((q) => [q.key, q.clicks, q.impr, num(q.pos)])), "");
    if (t.sources?.length) L.push(`### どこから来たか(${t.sourcesRange ?? "28日"})`, "", table(["流入元", "訪問"], t.sources.map((q) => [q.key, q.sessions])), "");
  } else L.push("(集客の記録 analytics/series.json がありません)", "");

  // 5. 開催
  L.push(`## 5. 開催`, "");
  const li = o.listing ?? {};
  L.push(`- これからの開催 ${li.upcoming ?? "—"} 件(7日以内 ${li.next7 ?? "—"}・30日以内 ${li.next30 ?? "—"})・定期公演 ${li.regular ?? "—"}・保留 ${li.pending ?? "—"}・確認日が60日を過ぎた ${li.stale ?? "—"}・例年の日程 ${li.annual ?? "—"}・地図の位置なし ${li.noGeo ?? "—"}`);
  if (li.collect) L.push(`- 前回の自動収集(${li.collect.date}): 掲載 ${num(li.collect.published)}・保留 ${num(li.collect.held)}・取り下げ ${num(li.collect.withdrawn)}・取れなかった ${num(li.collect.errors)}`);
  if (li.expiring?.length) L.push(`- 期限が近い広告リンク: ${li.expiring.map((x) => `${x.title}(${x.expiresAt})`).join("、")}`);
  L.push("", `### 保留中の開催`, "", table(["ID", "名称", "都道府県", "開催日", "公式情報"], held.map((e) => [e.id, e.name, e.prefecture, e.start, e.url])), "");

  // 6. 受信箱
  L.push(`## 6. 受信箱(申請・問い合わせ)`, "");
  const inbox = [...(s.inbox ?? [])].sort((a, b) => String(b.received).localeCompare(String(a.received)));
  L.push(table(["受信(日本時間)", "種類", "状態", "名前", "連絡先", "件名・用件", "内容", "メモ"], inbox.map((x) => [
    jst(x.received), x.kind === "submit" ? "掲載の申請" : x.direct ? "問い合わせ(直接のメール)" : "問い合わせ", statusName[x.status] ?? x.status, x.sender, x.email,
    x.kind === "submit" ? x.draft?.name ?? x.subject : x.topic || x.subject, String(x.message ?? x.preview ?? "").slice(0, 300), x.memo])), "");

  // 7. 営業
  L.push(`## 7. 営業(協賛・有料プラン)`, "");
  const pl = s.pipeline ?? {};
  const stageName = Object.fromEntries(Object.entries(pl.stages ?? {}).map(([k, v]) => [k, typeof v === "string" ? v : v?.label ?? k]));
  if (ps.month) L.push(`- 今月(${ps.month.month})の提案 ${ps.month.pitches} 件(目標 ${ps.month.pitchTarget?.value ?? "—"})・契約 ${ps.month.contracts} 件(目標 ${ps.month.contractTarget?.value ?? "—"})`);
  if (ps.week) L.push(`- 今週(${ps.week.from} から)の提案 ${ps.week.count} 件(1週の目安 ${ps.week.guide ?? "—"})`);
  if (ps.count) L.push(`- 段階ごとの件数: ${Object.entries(ps.count).map(([k, v]) => `${stageName[k] ?? k} ${v}`).join("・")}`);
  if (ps.due?.length) L.push(`- いま連絡すること: ${ps.due.map((x) => cell(x.name ?? x.id)).join("、")}`);
  L.push("");
  L.push(table(["名前", "段階", "種類", "提案", "連絡先", "最初に送った日", "返信", "次に連絡する日", "メモ"], (pl.leads ?? []).map((x) => [
    x.name, stageName[x.stage] ?? x.stage, x.kind, x.offer, [x.contact, x.email, x.phone, x.formUrl || x.url].filter(Boolean).join(" ／ "), x.sentAt, (x.replies ?? []).length, x.nextAt ?? x.followAt, String(x.memo ?? "").slice(0, 200)])), "");
  const bs = pl.billingSummary;
  if (bs) {
    L.push(`### 請求と入金`, "");
    L.push(`- 入金待ち ${bs.unpaid?.length ?? 0} 件(期限切れ ${bs.overdue ?? 0} 件)・請求書がまだの契約 ${bs.noInvoice?.length ?? 0} 件・更新の時期 ${bs.renew?.length ?? 0} 件・今月掲載中 ${bs.running?.length ?? 0} 件`);
    for (const i of bs.unpaid ?? []) L.push(`  - ${i.no} ${yen(i.amount)} 期限 ${i.dueAt}${i.overdue ? "(期限切れ)" : ""}`);
    const paid = Object.entries(bs.paidByMonth ?? {});
    if (paid.length) L.push(`- 入金(月ごと): ${paid.map(([m, v]) => `${m} ${yen(v)}`).join("・")}`);
  }
  if (pl.billing) {
    const b = pl.billing;
    const bank = b.bankAccount ?? (pl.billingReady ? BANK_FIELDS.map((k) => b[k]).join(" ") : "未設定");
    L.push(`- 請求の設定: 差出人 ${cell(b.issuerName)} ・ 振込先 ${cell(bank)}`, "");
  }

  // 8. 予定タスク
  L.push(`## 8. PC の予定タスク`, "");
  const tl = d.tasks?.tasks ?? s.tasks?.tasks ?? [];
  L.push(table(["タスク", "予定", "前回", "次回", "気をつけること"], tl.filter((x) => !x.finished).map((x) => [x.title ?? x.id, x.enabled === false ? `${x.schedule ?? ""}(止めている)` : x.schedule, jst(x.lastRun), jst(x.nextRun), (x.issues ?? []).join(" ／ ") || x.error || ""])), "");
  L.push(`---`, `細かいデータは同じフォルダの latest.json にあります(画面のデータそのもの)。`);
  return L.join("\n") + "\n";
}

const atomic = (p, text) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p + ".tmp", text); renameSync(p + ".tmp", p); };

/** 設定(admin.local.json など)の中の、秘密のキーの値を集める(書き出す文字の中に紛れていないかを、最後に確かめるため) */
export function secretValues(obj, out = []) {
  if (Array.isArray(obj)) obj.forEach((x) => secretValues(x, out));
  else if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) {
    if (SECRET_KEY.test(k) && typeof v === "string" && v.length >= 6) out.push(v); else secretValues(v, out);
  }
  return out;
}
const mask = (text, secrets) => secrets.reduce((t, v) => t.split(v).join("(秘密のため外しました)"), text);

/** 書き出す。古い日ごとの控えは消す。書いたファイルの一覧を返す。secrets: 念のため、本文から消す値(admin.local.json の秘密) */
export function writeSnapshot(root, input, { keepDays = KEEP_DAYS, secrets = [] } = {}) {
  const d = snapshotData(input);
  const dir = join(root, SNAPSHOT_DIR);
  const md = mask(snapshotMarkdown(d), secrets);
  const day = new Date(Date.parse(d.generatedAt) + 9 * 3600e3).toISOString().slice(0, 10);
  atomic(join(dir, "latest.json"), mask(JSON.stringify(d, null, 1), secrets.map((v) => JSON.stringify(v).slice(1, -1))));
  atomic(join(dir, "latest.md"), md);
  atomic(join(dir, "daily", `${day}.md`), md);
  const cut = new Date(Date.parse(day) - keepDays * 864e5).toISOString().slice(0, 10);
  for (const f of readdirSync(join(dir, "daily"))) if (/^\d{4}-\d{2}-\d{2}\.md$/.test(f) && f.slice(0, 10) < cut) rmSync(join(dir, "daily", f));
  return { dir, files: ["latest.json", "latest.md", `daily/${day}.md`], day };
}

// ---------- Windows のタスク スケジューラ ----------
/** 毎朝7時に動かし、その時刻に PC が切れていたら、次に起動したときに取り戻す(StartWhenAvailable)。ログオン中だけ動く(パスワードを保存しない) */
export function installScript(root, { node = process.execPath, at = "07:00" } = {}) {
  const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
  return [
    `$a = New-ScheduledTaskAction -Execute ${q(node)} -Argument ${q(`"${join(root, "scripts", "admin", "snapshot.mjs")}"`)} -WorkingDirectory ${q(root)}`,
    `$t = New-ScheduledTaskTrigger -Daily -At ${q(at)}`,
    `$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 15)`,
    `Register-ScheduledTask -TaskName ${q(TASK_NAME)} -Action $a -Trigger $t -Settings $s -Description ${q("管理者用ページの中身を analytics/admin-snapshot/ に書き出す(Google ドライブの同期で Muse が読む)")} -Force | Out-Null`,
    `Write-Output 'OK'`,
  ].join("; ");
}

// 実行の部分は、トップレベルの await を使わず、関数の中で動かす。
// server.mjs がこのファイルを読み込むため、ここでトップレベルの await のまま server.mjs を読むと、互いに待ち合って止まる(2026-12-18 に PC で起きた。exit 13)
async function main() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const ps = (cmd) => spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", cmd], { encoding: "utf8" });
  if (process.argv.includes("--install") || process.argv.includes("--uninstall")) {
    if (process.platform !== "win32") { console.error("タスク スケジューラへの登録は、Windows の PC で行います。"); process.exit(1); }
    const r = process.argv.includes("--install") ? ps(installScript(root)) : ps(`Unregister-ScheduledTask -TaskName '${TASK_NAME}' -Confirm:$false; Write-Output 'OK'`);
    console.log(r.status === 0 && /OK/.test(r.stdout) ? (process.argv.includes("--install") ? `登録しました: 「${TASK_NAME}」毎朝7時(PC が切れていたら、次に起動したとき)` : "登録を消しました") : `うまくいきませんでした:\n${r.stdout}\n${r.stderr}`);
    process.exit(r.status === 0 ? 0 : 1);
  }
  const { startAdmin } = await import("./server.mjs");
  // --check: 読み込めるかだけを確かめて終わる(テスト用。互いに待ち合って止まらないか)
  if (process.argv.includes("--check")) { console.log(typeof startAdmin === "function" ? "OK" : "NG"); process.exit(0); }
  // 管理者用ページが動いていれば、GitHub と Gmail の読み込みはそちらに任せる(同時に git を触らないように)。動いていなければ、ここで1回読み込む
  const running = await fetch("http://127.0.0.1:4300/", { signal: AbortSignal.timeout(1500) }).then((r) => r.text()).then((t) => t.includes("管理者用ページ")).catch(() => false);
  const { server, refresh, snapshot } = await startAdmin({ root, port: 0, refreshHours: 0, writeSnapshots: false });
  try {
    if (!running && !process.argv.includes("--no-refresh")) { const r = await refresh("毎日の書き出し"); console.log(`読み込み: git ${r.git?.ok === false ? "失敗" : "済み"}・メール ${r.mail ? (r.mail.ok ? "済み" : "失敗") : "設定なし"}`); }
    const w = await snapshot();
    console.log(`書き出しました: ${w.dir}\n  ${w.files.join("\n  ")}`);
  } finally { server.close(); }
  process.exit(0);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((err) => { console.error(`写しを書き出せませんでした: ${err.stack || err.message}`); process.exit(1); });
