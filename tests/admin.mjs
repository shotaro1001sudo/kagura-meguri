// 管理者用ページのテスト: メールの読み取り、開催データの保存、サーバーの安全対策
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { simpleParser } from "mailparser";
import { classify, readFields, readJsonBlock, toItem, toDirectItem, DIRECT_TOPICS, SERVICE_DOMAINS, ignoredSender, ignoreKey, leadDomain, isAutoReply, fromLead, siteDomain } from "../scripts/admin/mail.mjs";
import { validateEvent, upsertEvent, pruneInbox, suggestId, setInboxStatus, addMonetizationProposals, loadProposals, reviewChecks, reviewIssueDate } from "../scripts/admin/store.mjs";
import { startAdmin, codeStamp } from "../scripts/admin/server.mjs";
import { loadTasks, cronStep, describeCron, missedSlots, parseStartupState, claudeStartup } from "../scripts/admin/tasks.mjs";
import { pipelineSummary, addSuggestedLeads, leadSummary } from "../scripts/admin/pipeline.mjs";
import { weekBuckets, recentWindows, pace, revenueOf, deriveActuals, workflowSignal, parseNoteLog, listingSection, opsSection, revenueSection, isEnded } from "../scripts/admin/overview.mjs";
import { publish, pendingChanges, findGit, DATA_TESTS } from "../scripts/admin/publish.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { stripSecrets, secretValues, snapshotData, snapshotMarkdown, writeSnapshot, installScript, SNAPSHOT_DIR } from "../scripts/admin/snapshot.mjs";
import { request as httpRequest } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
// 速いテスト(npm run test:quick)では、時間のかかる統合テストを飛ばす。npm test・GitHub の自動チェックでは、全部を動かす
const QUICK = process.env.TEST_QUICK === "1";

const SITE = "神楽めぐり";
const read = (p) => readFileSync(p, "utf8");
// 画面のプログラム(scripts/admin/ の .js。画面ごとのファイルに分けてある)を、まとめて読む
const ADMIN_JS = readdirSync("scripts/admin").filter((f) => /^[a-z]+\.js$/.test(f));
const adminJs = () => ADMIN_JS.map((f) => read(`scripts/admin/${f}`)).join("\n");

// Web3Forms の通知メールに近い形(HTML だけの本文、返信先は投稿者)
const submitBody = [
  "■神楽・イベントの名称: 第1回 テスト神楽まつり", "■神楽の種類: 石見神楽", "■都道府県: 島根県", "■市区町村: 浜田市", "■会場名: テスト神社",
  "■開催日: 2026-11-03", "■開始時刻: 18:00", "■公式情報のURL: https://example.jp/kagura", "■ひとこと説明: 夜神楽です。", "■ご関係: 主催者・出演者",
  "■お名前または団体名: テスト保存会", "■ご連絡先のメールアドレス: sender@example.net", "", "【events.json 用】",
  JSON.stringify({ id: "", name: "第1回 テスト神楽まつり", kagura: "石見神楽", prefecture: "島根県", city: "浜田市", venue: "テスト神社", address: "", start: "2026-11-03T18:00", fee: "", url: "https://example.jp/kagura", description: "夜神楽です。", status: "pending" }, null, 1),
].join("\n");
const raw = (subject, body, from = "Web3Forms <notify@web3forms.com>") => [
  `From: ${from}`, "To: owner@example.org", "Reply-To: Test Sender <sender@example.net>", `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`,
  "Message-ID: <" + Buffer.from(subject).toString("hex").slice(0, 20) + "@web3forms.com>", "Date: Fri, 09 Oct 2026 10:00:00 +0900", "MIME-Version: 1.0",
  "Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: base64", "",
  Buffer.from(`<html><body><table><tr><td>Message</td><td>${body.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</td></tr></table></body></html>`).toString("base64"), "",
].join("\r\n");

export async function adminTests({ ok, section }) {
  section("管理者用ページ: メールの読み取り");
  ok(classify(`【${SITE}】開催情報の掲載依頼: A`, SITE) === "submit" && classify(`【${SITE}】お問い合わせ: その他`, SITE) === "contact", "件名から、申請と問い合わせを見分ける");
  ok(classify(`Re: 【${SITE}】お問い合わせ: その他`, SITE) === null && classify(`【${SITE}】週次の自動更新 10/12: ✅`, SITE) === null, "自分の返信や、週次の通知は、取り込まない");

  const sub = toItem(await simpleParser(raw(`【${SITE}】開催情報の掲載依頼: 第1回 テスト神楽まつり`, submitBody)), SITE);
  ok(sub?.kind === "submit" && sub.email === "sender@example.net" && sub.sender === "テスト保存会" && sub.viaForm === true, "HTML だけのメールから、種類・投稿者・返信先を読む", JSON.stringify(sub && { k: sub.kind, e: sub.email, s: sub.sender }));
  const d = sub?.draft ?? {};
  ok(d.name === "第1回 テスト神楽まつり" && d.prefecture === "島根県" && d.start === "2026-11-03T18:00" && d.url === "https://example.jp/kagura" && d.timeUnknown === false, "申請の内容から、開催データの下書きを作る", JSON.stringify(d));
  ok(!("status" in d) && !("id" in d), "下書きには、投稿者が書いた status や id を持ち込まない");
  const spoof = toItem(await simpleParser(raw(`【${SITE}】開催情報の掲載依頼: X`, submitBody, "someone <a@example.com>")), SITE);
  ok(spoof?.viaForm === false, "フォームのサービス以外から届いたものは、なりすましの注意を出す印が付く");
  ok(readJsonBlock('【events.json 用】\n{"name":"長い\n説明","start":"2026-11-03T18:00"}')?.name === "長い 説明", "メールの折り返しで、文字列の途中に入った改行を、戻して読める");
  ok(readJsonBlock("【events.json 用】\n{壊れた") === null, "壊れた JSON は、項目の行から読む(エラーにしない)");
  const f = readFields("■ご用件: 掲載内容の訂正\n■内容: 1行目\n2行目\n■対象のページのURL: https://kagurameguri.jp/events/a.html");
  ok(f["内容"] === "1行目\n2行目" && f["対象のページのURL"] === "https://kagurameguri.jp/events/a.html", "複数行の内容や、URL(コロンを含む)を、正しく読む");
  const con = toItem({ subject: `【${SITE}】お問い合わせ: 掲載内容の訂正`, text: "■ご用件: 掲載内容の訂正\n■お名前: 山田\n■メールアドレス: y@example.net\n■内容: 日付が違います", date: new Date("2026-10-09T01:00:00Z"), messageId: "<c1@x>", from: { value: [{ address: "notify@web3forms.com" }] } }, SITE);
  ok(con.kind === "contact" && con.topic === "掲載内容の訂正" && con.message === "日付が違います" && con.email === "y@example.net", "問い合わせの用件・内容・返信先を読む(返信先の見出しがなくても、本文から)");

  section("管理者用ページ: 編集部のアドレスに直接届いたメール");
  {
    const mailOf = (o = {}) => ({ subject: "協賛の見積もりのお願い", text: "はじめまして。◯◯温泉旅館です。\n協賛枠の見積もりをお願いできますか。", date: new Date("2026-11-14T01:00:00Z"), messageId: "<d1@inn.example.jp>",
      from: { value: [{ address: "Okami@inn.example.jp", name: "◯◯温泉旅館 女将" }] }, headers: new Map(), ...o });
    const opt = { site: SITE, self: ["me@gmail.example", "henshubu@kagurameguri.jp"], leads: [{ id: "L-1", email: "info@kanko.example.jp", sentAt: "2026-11-01" }] };
    const dm = toDirectItem(mailOf(), opt);
    ok(dm && dm.kind === "contact" && dm.direct === true && dm.status === "new" && dm.email === "okami@inn.example.jp" && dm.sender === "◯◯温泉旅館 女将" && dm.topic === DIRECT_TOPICS.mail && dm.message.includes("見積もりをお願い") && dm.viaForm === false && Object.keys(dm.fields).length === 0,
      "フォームを通さず届いたメールを、問い合わせ(直接のメール)として取り出す", JSON.stringify(dm));
    ok(toDirectItem(mailOf({ replyTo: { value: [{ address: "Front@inn.example.jp" }] } }), opt).email === "front@inn.example.jp", "返信先(Reply-To)があれば、それを返信の宛先にする");
    ok(toDirectItem(mailOf({ subject: `【${SITE}】お問い合わせ: その他` }), opt) === null && toDirectItem(mailOf({ from: { value: [{ address: "notify@web3forms.com" }] } }), opt) === null, "フォームの通知は、直接のメールとしては取り込まない(別に読み込む)");
    ok(toDirectItem(mailOf({ from: { value: [{ address: "ME@gmail.example" }] } }), opt) === null && toDirectItem(mailOf({ from: { value: [{ address: "henshubu@kagurameguri.jp" }] } }), opt) === null, "自分が送ったメール(週次の通知など)は取り込まない");
    ok(toDirectItem(mailOf({ from: { value: [{ address: "staff@kanko.example.jp" }] } }), opt) === null, "営業の台帳の相手からのメールは取り込まない(「営業」に返信として出る)");
    ok(toDirectItem(mailOf({ from: { value: [{ address: "no-reply@service.example.com" }] } }), opt) === null && toDirectItem(mailOf({ from: { value: [{ address: "newsletter@shop.example.com" }] } }), opt) === null
      && toDirectItem(mailOf({ headers: new Map([["list-unsubscribe", "<https://x.example/u>"]]) }), opt) === null && toDirectItem(mailOf({ headers: new Map([["precedence", "bulk"]]) }), opt) === null
      && toDirectItem(mailOf({ headers: new Map([["auto-submitted", "auto-generated"]]) }), opt) === null, "送信専用のアドレス・一斉配信・サービスの自動のお知らせは取り込まない");
    ok(toDirectItem(mailOf({ from: { value: [{ address: "info@inn.example.jp" }] } }), opt)?.status === "new", "info@ のような普通の窓口のアドレスは取り込む");
    // 本物の受信箱で混ざったもの(2026-11-14): アフィリエイト・解析・SNS などのサービスの会社からの、認証コード・登録の確認・お知らせ
    ok(["account@valuecommerce.ne.jp", "support@goatcounter.com", "gmail-noreply@google.com", "member@value-point.jp", "info@x.com", "x@mail.github.com"].every((a) => toDirectItem(mailOf({ from: { value: [{ address: a }] } }), opt) === null)
      && SERVICE_DOMAINS.includes("valuecommerce.ne.jp") && !SERVICE_DOMAINS.some((d) => /example|city|kanko/.test(d)), "運営で使っているサービスの会社からのメール(途中に noreply があるアドレスも)は取り込まない");
    ok(toDirectItem(mailOf(), { ...opt, ignore: ["inn.example.jp"] }) === null && toDirectItem(mailOf(), { ...opt, ignore: ["other@inn.example.jp"] })?.from === "okami@inn.example.jp" && toDirectItem(mailOf(), { ...opt, ignore: ["okami@inn.example.jp"] }) === null,
      "運営者が「出さない」にした差出人(ドメインか、アドレス)は取り込まない。記録には差出人のアドレス(from)を残す");
    ok(ignoredSender("a@sub.shop.example.com", ["shop.example.com"]) && !ignoredSender("a@myshop.example.com", ["shop.example.com"]) && !ignoredSender("b@gmail.com", ["a@gmail.com"]) && ignoreKey("Okami@Inn.Example.jp") === "inn.example.jp" && ignoreKey("someone@gmail.com") === "someone@gmail.com",
      "出さない単位: 独自ドメインはドメインごと(下のドメインも)、無料のメールはそのアドレスだけ");
    const au = toDirectItem(mailOf({ subject: "【自動返信】お問い合わせを受け付けました", messageId: "<d2@x>" }), opt);
    ok(au?.status === "done" && au.closedAt === "2026-11-14" && au.topic === DIRECT_TOPICS.auto, "自動返信は「完了」で入れる(未対応の数に入れない)", JSON.stringify(au && { s: au.status, c: au.closedAt, t: au.topic }));
    const bo = toDirectItem(mailOf({ subject: "Delivery Status Notification (Failure)", from: { value: [{ address: "mailer-daemon@googlemail.com", name: "Mail Delivery Subsystem" }] }, headers: new Map([["auto-submitted", "auto-replied"]]), messageId: "<d3@x>" }), opt);
    ok(bo?.status === "new" && bo.topic === DIRECT_TOPICS.bounce && bo.email === "", "届かなかった通知(mailer-daemon)は、未対応で出す(返信の宛先は付けない)", JSON.stringify(bo && { s: bo.status, t: bo.topic, e: bo.email }));
    ok(dm.id !== au.id && /^[0-9a-f]{16}$/.test(dm.id), "記録の ID は、Message-ID から作る");
    const ui = read("scripts/admin/inbox.js");
    ok(ui.includes("x.direct ? note(\"info\", \"編集部のアドレスに、フォームを通さずに直接届いたメールです。\"") && ui.includes("x.direct ? x.subject ||") && ui.includes("Gmail で開く"), "画面: 直接のメールは、件名を見出しに出し、なりすましの注意ではなく「直接届いた」と書き、Gmail で開ける");
  }

  section("管理者用ページ: 予定タスク(読むだけ)");
  const TD = mkdtempSync(join(tmpdir(), "adm-tasks-"));
  const J = (s) => Date.parse(s + "+09:00"); // 日本時間で書く
  mkdirSync(join(TD, "note"));
  writeFileSync(join(TD, "note/SKILL.md"), "---\nname: note\ndescription: 記事を公開する\n---\n秘密の指示文 SECRET-PROMPT\n");
  const TF = join(TD, "scheduled-tasks.json");
  writeFileSync(TF, JSON.stringify({ scheduledTasks: [
    { id: "note", displayName: "Note投稿", cronExpression: "0 18 */2 * *", enabled: true, filePath: join(TD, "note/SKILL.md"), createdAt: J("2026-10-01T00:00"), lastRunAt: "2026-10-21T11:59:00Z", lastScheduledFor: "2026-10-21T09:00:00Z", cwd: "C:\\secret", approvedPermissions: [{ toolName: "Bash", ruleContent: "SECRET-RULE" }] },
    { id: "weekly", displayName: "週次", cronExpression: "0 9 * * 1", enabled: true, createdAt: J("2026-11-07T20:00"), lastRunAt: "2026-11-07T13:43:00Z" },
    { id: "once", displayName: "1回", fireAt: J("2026-10-17T09:00"), enabled: false, lastRunAt: "2026-10-17T03:35:00Z" },
    { id: "bad", displayName: "壊れた予定", cronExpression: "x y", enabled: true },
  ] }));
  writeFileSync(join(TD, "local_a.json"), JSON.stringify({ scheduledTaskId: "note", createdAt: J("2026-10-21T20:59"), postTurnSummary: { status_category: "blocked", status_detail: "ログインしていない", needs_action: "Note にログインする" }, transcript: "SECRET-LOG" }));
  writeFileSync(join(TD, "local_b.json"), JSON.stringify({ title: "ふつうの会話" }));
  const NOW = J("2026-11-08T10:00");
  ok(new Date(cronStep("0 18 */2 * *", NOW)).getTime() === J("2026-11-09T18:00") && cronStep("0 18 */2 * *", NOW - 7200e3, -1) === J("2026-11-07T18:00"), "予定: 「2日に1回 18時」の次回と前回を、日本時間で求める");
  ok(cronStep("0 9 * * 1", NOW) === J("2026-11-09T09:00") && cronStep("0 9 1 * *", NOW) === J("2026-12-01T09:00") && cronStep("30 23 31 12 *", J("2026-12-31T23:30")) === J("2027-12-31T23:30"), "予定: 毎週・毎月・年をまたぐ次回");
  ok(describeCron("0 18 */2 * *") === "2日に1回 18:00" && describeCron("0 9 * * 1") === "毎週月曜 9:00" && describeCron("0 9 1 * *") === "毎月1日 9:00" && describeCron("5 4 1-3 * *") === "毎月1〜3日 4:05" && describeCron("0 9 * * *") === "毎日 9:00" && describeCron("0 9 1-10 * 1") === "cron: 0 9 1-10 * 1", "予定を、ふつうの日本語で書く");
  const TT = loadTasks({ file: TF, now: NOW, runs: true });
  const tk = Object.fromEntries(TT.tasks.map((t) => [t.id, t]));
  ok(tk.note.missed && tk.note.missedAt === new Date(J("2026-11-07T18:00")).toISOString() && TT.missed === 1, "前回の予定の時刻に動いた記録がなければ「動いていない」とする", JSON.stringify(tk.note));
  ok(!tk.weekly.missed && tk.weekly.nextRun === new Date(J("2026-11-09T09:00")).toISOString(), "作る前の予定は「動いていない」に数えない");
  ok(!tk.once.missed && tk.once.nextRun === null && /^1回だけ 2026\/10\/17/.test(tk.once.schedule) && TT.tasks.at(-1).enabled === false, "1回だけのタスクと、停止中のタスク(下にまとめる)");
  ok(tk.bad.error && !tk.bad.missed, "読めない予定は、エラーとして出し、ほかのタスクは読める");
  ok(tk.note.description === "記事を公開する" && tk.note.runs.length === 1 && tk.note.runs[0].status === "blocked" && tk.note.runs[0].needsAction === "Note にログインする", "説明と、最近の実行の結果・人がやることを読む");
  ok(!/SECRET|secret/.test(JSON.stringify(TT)), "指示文・許可した操作・作業フォルダ・会話の中身は、画面に出さない");
  ok(loadTasks({ file: null }).found === false && loadTasks({ file: join(TD, "nothing.json") }).error, "記録が無い・読めないときも、止まらない");
  // 週次の分析: スプレッドシートを、ブラウザを使わずに読む(Drive のコネクタの .xlsx → JSON)
  {
    const { readXlsx, toRecords, loadInput } = await import("../scripts/xlsx-to-json.mjs");
    const { deflateRawSync } = await import("node:zlib");
    const entries = {
      "xl/workbook.xml": '<workbook><sheets><sheet name="12_計測日次" sheetId="1" r:id="rId1"/></sheets></workbook>',
      "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      "xl/sharedStrings.xml": "<sst><si><t>date</t></si><si><t>sessions</t></si><si><t>quality</t></si><si><r><t>not_</t></r><r><t>returned &amp; ok</t></r></si></sst>",
      "xl/styles.xml": '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>',
      "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>'
        + '<row r="2"><c r="A2" s="1"><v>46333</v></c><c r="B2"><v>34</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>2026-11-06</t></is></c><c r="C3" t="s"><v>3</v></c></row><row r="4"></row></sheetData></worksheet>',
    };
    // 最小の zip(deflate)を組み立てる
    const parts = [], central = []; let off = 0;
    for (const [name, text] of Object.entries(entries)) {
      const nm = Buffer.from(name), raw = Buffer.from(text), data = deflateRawSync(raw);
      const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
      const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
      parts.push(lh, nm, data); central.push(ch, nm); off += 30 + nm.length + data.length;
    }
    const cd = Buffer.concat(central), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(entries).length, 8); end.writeUInt16LE(Object.keys(entries).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
    const xlsx = Buffer.concat([...parts, cd, end]);
    const recs = toRecords(readXlsx(xlsx)["12_計測日次"]);
    ok(recs.length === 2 && recs[0].date === "2026-11-07" && recs[0].sessions === 34 && recs[0].quality === null && recs[1].sessions === null && recs[1].quality === "not_returned & ok",
      "週次の分析: スプレッドシートの .xlsx を、見出しつきの行にする(日付の書式は日付に、空のセルは null で 0 にしない、空の行は除く)", JSON.stringify(recs));
    const saved = join(TD, "tool-result.txt");
    writeFileSync(saved, JSON.stringify({ content: xlsx.toString("base64"), mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    ok(loadInput(saved).equals(xlsx), "週次の分析: Drive のコネクタの結果を保存したファイル(base64 の JSON)からも読める");
    // 2026-11-27 から、予定タスクの SKILL.md は「今回やるか」の確認だけで、手順の本体は analytics/task-prompts/weekly-analytics.md にある。両方を合わせて確かめる
    const readOr = (f) => { try { return readFileSync(f, "utf8"); } catch { return null; } };
    const gate = readOr(join(process.env.USERPROFILE || "", ".claude/scheduled-tasks/kagurameguri-weekly-analytics/SKILL.md"));
    const body = gate && /analytics[\\/]task-prompts[\\/]weekly-analytics\.md/.test(gate) ? readOr(new URL("../analytics/task-prompts/weekly-analytics.md", import.meta.url)) : null;
    const sk = gate == null ? null : gate + "\n" + (body ?? "");
    if (sk) ok(sk.includes("xlsx-to-json.mjs") && !/anthropic-skills:chrome-browser|gviz\/tq/.test(sk), "週次の分析の予定タスクは、ブラウザを使わずに読む(人がいない時刻でも、承認待ちで止まらない)");
  }
  // 前回の予定は動いていても、その前に動かなかった回があれば、数えて知らせる(止めていた期間は数えない)
  const slotsMissed = missedSlots("0 18 */2 * *", { now: J("2026-11-08T10:00"), floor: J("2026-10-30T00:00"), runStarts: [J("2026-11-07T18:05"), J("2026-11-03T18:30")] });
  ok(slotsMissed.map((x) => new Date(x + 9 * 3600e3).toISOString().slice(0, 10)).join() === "2026-10-31,2026-11-01,2026-11-05", "直近の予定のうち、動いた記録がない回だけを数える(数え始めより前は数えない)", JSON.stringify(slotsMissed));
  // PC が寝ていて、アプリが開いたときに遅れて動いた回は「動いた」(2026-11-22 運営者の判断)。次の予定より後に始まった実行は、前の回の分にはしない
  const lateRun = missedSlots("0 18 */2 * *", { now: J("2026-11-08T10:00"), floor: J("2026-11-04T00:00"), runStarts: [J("2026-11-05T21:15"), J("2026-11-07T18:05")] });
  const lateDays = (xs) => xs.map((x) => new Date(x + 9 * 3600e3).toISOString().slice(0, 10)).join();
  ok(lateDays(lateRun) === "" && lateDays(missedSlots("0 18 */2 * *", { now: J("2026-11-08T10:00"), floor: J("2026-11-04T00:00"), runStarts: [J("2026-11-07T18:05")] })) === "2026-11-05", "遅れても次の予定までに動いた回は数えず、次の予定の実行を前の回の分にはしない", JSON.stringify(lateRun));
  ok(tk.once.finished && !tk.note.finished && tk.note.issues.some((x) => /途中で止まりました.*Note にログインする/.test(x)) && TT.attention >= 1, "1回だけのタスクで動き終えたものは「完了」。前回の実行が途中で止まったものは、人がやることを添えて知らせる", JSON.stringify(tk.note.issues));
  // 止まった実行のセッションをアーカイブしたら(=別のところで対応が済んだ)、知らせない(2026-11 の調査: 17件は別のセッションで掲載済みなのに、注意が残っていた)
  writeFileSync(join(TD, "local_a.json"), JSON.stringify({ scheduledTaskId: "note", createdAt: J("2026-10-21T20:59"), isArchived: true, postTurnSummary: { status_category: "blocked", status_detail: "ログインしていない", needs_action: "Note にログインする" } }));
  { const done = loadTasks({ file: TF, now: NOW, runs: true }).tasks.find((t) => t.id === "note");
    ok(done.runs[0].status === "blocked" && done.runs[0].archived === true && !done.issues.some((x) => /途中で止まりました/.test(x)), "止まった実行も、そのセッションをアーカイブしたら知らせない(実行の記録には残す)", JSON.stringify(done.issues)); }
  writeFileSync(join(TD, "local_a.json"), JSON.stringify({ scheduledTaskId: "note", createdAt: J("2026-10-21T20:59"), postTurnSummary: { status_category: "blocked", status_detail: "ログインしていない", needs_action: "Note にログインする" }, transcript: "SECRET-LOG" }));
  writeFileSync(join(TD, "note/SKILL.md"), "---\nname: note\ndescription: 記事を公開する\n---\nスキル anthropic-skills:chrome-browser を読む\n");
  ok(loadTasks({ file: TF, now: NOW }).tasks.find((t) => t.id === "note").browser === true && loadTasks({ file: TF, now: NOW }).tasks.find((t) => t.id === "weekly").browser === false, "ブラウザを使うタスクを見分ける(予定の時刻に、その場での承認が要る)");
  // PC の起動時に Claude アプリが開くか(開かないと、止まっていた回を取り戻せない)
  {
    const reg = (v) => `\r\nHKEY_CURRENT_USER\\...\\ClaudeStartup\r\n    State    REG_DWORD    0x${v}\r\n`;
    ok(parseStartupState(reg(2)) === true && parseStartupState(reg(4)) === true && parseStartupState(reg(0)) === false && parseStartupState(reg(1)) === false && parseStartupState("") === null,
      "起動時に開く設定: 2・4 は入っている、0・1 は切れている、読めなければ不明");
    ok(claudeStartup({ platform: "win32", run: () => reg(2) }) === true && claudeStartup({ platform: "win32", run: () => { throw new Error("none"); } }) === false && claudeStartup({ platform: "linux" }) === null,
      "起動時に開く設定: 記録が無ければ切れている(最初は切れている)。Windows 以外は不明");
    ok(loadTasks({ file: TF, now: NOW, startup: () => false }).startup === false && loadTasks({ file: TF, now: NOW, startup: () => { throw new Error("x"); } }).startup === null, "予定タスクの一覧に、起動時に開く設定を添える(読めなくても止まらない)");
    const { opsSection, STARTUP_OFF } = await import("../scripts/admin/overview.mjs");
    const sigOf = (t) => opsSection({ tasks: t, today: "2026-11-08", nowMs: NOW }).signals.find((s) => s.id === "tasks");
    const okTasks = { found: true, tasks: [{ id: "a", title: "A", enabled: true, issues: [] }] };
    ok(sigOf({ ...okTasks, startup: false }).state === "warn" && sigOf({ ...okTasks, startup: false }).detail.includes(STARTUP_OFF) && sigOf({ ...okTasks, startup: true }).state === "ok" && sigOf({ ...okTasks, startup: null }).state === "ok",
      "起動時に開く設定が切れていれば、予定タスクの信号を「注意」にする(不明のときは注意にしない)");
  }
  // 取り戻し: 毎日動く予定タスクが、最初に「今回やるか」を決める
  {
    const { dueCheck, lastReport } = await import("../scripts/admin/due.mjs");
    const DR = join(TD, "due-root"); mkdirSync(join(DR, "analytics"), { recursive: true });
    const at = (d) => J(d + "T09:05");
    ok(dueCheck(DR, "analytics", { now: at("2026-11-14") }).due === true && lastReport(join(DR, "analytics")) === null, "分析: レポートが1つも無ければ、やる");
    writeFileSync(join(DR, "analytics/weekly-2026-11-10.md"), "x"); writeFileSync(join(DR, "analytics/weekly-2026-11-07.md"), "x"); writeFileSync(join(DR, "analytics/weekly-notes.md"), "x");
    const d12 = dueCheck(DR, "analytics", { now: at("2026-11-12") }), d13 = dueCheck(DR, "analytics", { now: at("2026-11-13") }), d17 = dueCheck(DR, "analytics", { now: at("2026-11-17") });
    ok(lastReport(join(DR, "analytics")) === "2026-11-10" && !d12.due && /2026-11-13 以降/.test(d12.reason) && d13.due && d17.due && /7日前/.test(d17.reason), "分析: 前回のレポートから3日たった回だけやる(抜けた日のあとは、次に動いた日に取り戻す)", JSON.stringify([d12, d13, d17]));
    ok(dueCheck(DR, "analytics", { now: J("2026-11-12T23:30") }).due === false && dueCheck(DR, "analytics", { now: J("2026-11-13T00:30") }).due === true, "分析: 日付は日本時間で数える");
    ok(dueCheck(DR, "research", { now: at("2026-12-01") }).due === true, "調査: 今月の調査の記録が無ければ、やる");
    writeFileSync(join(DR, "analytics/research-2026-12.md"), "x");
    ok(dueCheck(DR, "research", { now: at("2026-12-05") }).due === false && dueCheck(DR, "research", { now: at("2027-01-01") }).due === true, "調査: 月に1回だけ(翌月は、またやる)");
    let threw = false; try { dueCheck(DR, "note"); } catch { threw = true; }
    ok(threw, "知らないタスクは、エラーにする");
    for (const [id, word] of [["kagurameguri-weekly-analytics", "due.mjs analytics"], ["kagurameguri-monthly-research-2", "due.mjs research"]]) {
      const text = (() => { try { return readFileSync(join(process.env.USERPROFILE || "", `.claude/scheduled-tasks/${id}/SKILL.md`), "utf8"); } catch { return null; } })();
      if (text) ok(text.includes(word), `予定タスク ${id} は、最初に「今回やるか」を確かめる(毎日動いても、やるのは決めた回だけ)`);
    }
  }

  section("管理者用ページ: 開催データの保存");
  const base = [{ id: "a-1", name: "A", kagura: "石見神楽", prefecture: "島根県", city: "浜田市", venue: "会館", start: "2026-11-01T18:00", source: "x", checked: "2026-10-01", status: "published", lat: 34.9, lng: 132.1 }];
  const good = { id: "b-1", name: "B", kagura: "石見神楽", prefecture: "島根県", city: "益田市", venue: "神社", start: "2026-11-03T18:00", url: "https://example.jp/", source: "観光協会", checked: "2026-10-10" };
  ok(Object.keys(validateEvent(good, base)).length === 0, "正しい内容は、そのまま通る");
  const bad = validateEvent({ ...good, id: "A 1", prefecture: "東京", url: "http://x", end: "2026-11-02T10:00", checked: "" }, base);
  ok(["id", "prefecture", "url", "end", "checked"].every((k) => bad[k]), "ID の形・都道府県・https・終了の前後・確認日を確かめる", JSON.stringify(bad));
  ok(validateEvent({ ...good, id: "a-1" }, base).id && !validateEvent({ ...base[0] }, base, "a-1").id, "ID の重複は防ぐ(自分自身の編集は除く)");
  const evs = structuredClone(base);
  ok(upsertEvent(evs, { ...good, status: "withdrawn", lat: 1, injected: "x" }, null, "published").event?.status === "published" && evs.length === 2 && !("injected" in evs[1]) && !("lat" in evs[1]), "追加: 画面にない項目(状態・緯度経度など)は、持ち込ませない");
  upsertEvent(evs, { ...base[0], name: "A2" }, "a-1");
  ok(evs[0].name === "A2" && evs[0].lat === 34.9 && evs[0].status === "published", "編集: 場所が同じなら、緯度経度と状態は残る");
  upsertEvent(evs, { ...evs[0], venue: "別の会場" }, "a-1");
  ok(!("lat" in evs[0]) && !("lng" in evs[0]), "編集: 場所を変えたら、緯度経度を消す(保存後に付け直す)");
  upsertEvent(evs, { ...good, timeUnknown: true, start: "2026-11-03T18:00" }, "b-1");
  ok(evs[1].start === "2026-11-03T00:00" && evs[1].timeUnknown === true, "時刻未定は、00:00 として保存する(サイトの表示と同じ)");
  // サイトに増えた項目(例年の日程・1日に複数回の回・予約の要否)を、画面から直せる。送られなければ元のまま
  {
    const x = structuredClone([{ ...base[0], dateBasis: "annual", timeUnknown: true, start: "2027-01-02T00:00", sessions: undefined, reservation: "不要", reservationSameDay: true }]);
    upsertEvent(x, { ...base[0], start: "2027-01-02T00:00", timeUnknown: true, name: "A3" }, "a-1");
    ok(x[0].dateBasis === "annual" && x[0].reservation === "不要" && x[0].reservationSameDay === true, "例年の日程・予約の項目は、画面から送られなければ消さない(申請からの掲載など)");
    const r1 = upsertEvent(x, { ...base[0], start: "2027-01-02T19:00", dateBasis: "annual" }, "a-1");
    ok(!r1.errs && x[0].timeUnknown === true && x[0].start === "2027-01-02T00:00", "例年の日程は、時刻を入れても時刻未定で保存する(サイトの検査と同じ)");
    ok(upsertEvent(structuredClone(x), { ...base[0], start: "2027-01-02T00:00", end: "2027-01-02T21:00", dateBasis: "annual" }, "a-1").errs?.end, "例年の日程は、終了の時刻を入れられない");
    upsertEvent(x, { ...base[0], start: "2027-01-02T18:00", dateBasis: "", reservationStatus: "required", reservationSameDay: false }, "a-1");
    ok(!("dateBasis" in x[0]) && x[0].start === "2027-01-02T18:00" && x[0].reservationStatus === "required" && !("reservation" in x[0]) && !("reservationSameDay" in x[0]),
      "公式の発表が出たら、例年の日程の印を外して時刻を入れられる。予約の要否を選ぶと、前の書き方(reservation)は外す");
    ok(upsertEvent(structuredClone(x), { ...base[0], reservationStatus: "maybe" }, "a-1").errs?.reservationStatus, "予約の要否は、決まった値だけ");
    upsertEvent(x, { ...base[0], start: "2027-01-02T11:00", sessions: "13:00〜14:00、11:00~12:00" }, "a-1");
    ok(JSON.stringify(x[0].sessions) === JSON.stringify(["11:00〜12:00", "13:00〜14:00"]), "1日に複数回の回は、読点で区切って入れ、時刻の順に並べる", JSON.stringify(x[0].sessions));
    const bad1 = upsertEvent(structuredClone(x), { ...base[0], start: "2027-01-02T10:00", sessions: "11:00、13:00" }, "a-1").errs;
    const bad2 = upsertEvent(structuredClone(x), { ...base[0], start: "2027-01-02T11:00", sessions: "11時、13:00" }, "a-1").errs;
    const bad3 = upsertEvent(structuredClone(x), { ...base[0], start: "2027-01-02T00:00", timeUnknown: true, sessions: "11:00、13:00" }, "a-1").errs;
    ok(bad1?.sessions && bad2?.sessions && bad3?.sessions, "回: 開始時刻と最初の回のずれ・書き方の誤り・時刻未定との食い違いを防ぐ");
    upsertEvent(x, { ...base[0], start: "2027-01-02T11:00", sessions: "" }, "a-1");
    ok(!("sessions" in x[0]), "回を空にすると、回の項目を外す");
  }
  ok(suggestId({ start: "2026-11-03T18:00" }, [{ id: "ev-20261103" }]) === "ev-20261103-2", "ID の候補は、日付から作り、重ならないようにする");
  const box = { items: [{ id: "1", closedAt: "2025-10-09" }, { id: "2", closedAt: "2025-10-11" }, { id: "3" }] };
  ok(pruneInbox(box, "2026-10-10") === 1 && box.items.map((x) => x.id).join() === "2,3", "対応完了から12か月を過ぎた記録は、消す(プライバシーポリシーの保存期間)");
  const it = { status: "new" }; setInboxStatus(it, "done", "2026-10-10"); const closed = it.closedAt; setInboxStatus(it, "doing", "2026-10-11");
  ok(closed === "2026-10-10" && !("closedAt" in it), "完了にすると完了日が付き、戻すと消える");

  section("管理者用ページ: サーバーの安全対策と操作");
  const ROOT = "tests/.tmp-admin";
  rmSync(ROOT, { recursive: true, force: true });
  mkdirSync(join(ROOT, "data"), { recursive: true });
  copyFileSync("config.json", join(ROOT, "config.json"));
  writeFileSync(join(ROOT, "data/events.json"), JSON.stringify(base, null, 2));
  const fakeMail = { calls: 0 };
  const ovCalls = { runs: 0, site: 0 };
  // コミットと push は、本物のリポジトリに触れないよう、記録するだけの偽物にする
  const published = [], publishOpts = [], pubNext = { v: null };
  const autoFlag = { v: false };
  const fakeReplies = { calls: [], next: [] };
  const fakeIssues = { v: [], calls: 0 };
  // 管理者用ページのプログラムの置き場所の代わり(起動のあとに変わったら、画面で知らせる)
  const CODE = join(ROOT, "fake-admin-code");
  mkdirSync(CODE, { recursive: true }); writeFileSync(join(CODE, "a.mjs"), "export const v = 1;\n"); writeFileSync(join(CODE, "note.txt"), "x");
  const restarts = { n: 0 };
  // ここでは、保存のたびに送る(publishDelayMs: 0)ときを確かめる。まとめて送るときは、下の「まとめて送る」で
  const { server, token, url } = await startAdmin({ publishDelayMs: 0, codeDirs: [CODE], canRestart: true, restarter: () => { restarts.n++; }, reviewIssues: async () => { fakeIssues.calls++; return fakeIssues.v; }, root: ROOT, port: 0, today: () => "2026-10-10", geocode: async () => "OK  stub",
    publisher: async (root, msg, opts) => { published.push(msg); publishOpts.push(opts ?? null); return pubNext.v ?? { ok: true, commit: "abc1234" }; }, autoChanged: async () => autoFlag.v, pending: async () => ({ uncommitted: false, unpushed: 0 }),
    commitIds: async () => ["SEO-20261001-1"], repoUrl: async () => "https://github.com/o/r", phoneHost: async () => "pc.tail-test.ts.net", tasks: (o) => loadTasks({ file: TF, now: NOW, startup: () => null, ...o }),
    refreshHours: 0, sync: async () => ({ ok: true, text: "最新です" }),
    runs: async () => { ovCalls.runs++; return [{ workflowName: "build-and-deploy", status: "completed", conclusion: "success", createdAt: "2026-10-10T01:00:00Z", url: "https://github.com/o/r/actions/runs/1" }]; },
    siteCheck: async () => { ovCalls.site++; return { ok: true, status: 200, ms: 120, at: "2026-10-10T01:00:00Z" }; },
    fetchReplies: async ({ leads }) => { fakeReplies.calls.push(leads.map((x) => x.id)); return fakeReplies.next.splice(0); },
    fetchMails: async ({ knownIds, address, leads, ignore }) => { fakeMail.calls++; fakeMail.address = address; fakeMail.leads = leads; fakeMail.ignore = ignore; return [sub, con, ...(fakeMail.direct ?? [])].filter((x) => !knownIds.has(x.messageId)).map((x) => structuredClone(x)); } });
  const port = new URL(url).port;
  const req = async (path, { body, headers = {}, method } = {}) => {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: method ?? (body ? "POST" : "GET"), headers: { "x-admin-token": token, ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, headers: r.headers, json: await r.json().catch(() => null) };
  };
  try {
    const page = await fetch(url);
    const html = await page.text();
    ok(page.status === 200 && /script-src 'self'/.test(page.headers.get("content-security-policy")) && page.headers.get("cache-control") === "no-store" && html.includes(`content="${token}"`) && !/<script>/.test(html), "画面: CSP(外部・埋め込みのスクリプトを禁止)・保存しない設定で配信", page.headers.get("content-security-policy"));
    ok(server.address().address === "127.0.0.1", "このPCの中(127.0.0.1)だけで待ち受ける");
    const asset = async (p) => { const r = await fetch(`http://127.0.0.1:${new URL(url).port}${p}`); return [r.status, r.headers.get("content-type") ?? ""]; };
    const served = await Promise.all(ADMIN_JS.map((f) => asset("/" + f)));
    ok(html.includes('<script type="module" src="/app.js">') && served.every(([s, t]) => s === 200 && t.startsWith("text/javascript")) && (await asset("/server.mjs"))[0] === 404 && (await asset("/store.mjs"))[0] === 404 && (await asset("/admin.local.json"))[0] === 404,
      "画面: 画面ごとに分けたプログラム(.js)を配信し、サーバー側のプログラム(.mjs)や設定は出さない", served.map((x) => x[0]).join());
    const nod = (path, headers) => new Promise((res) => import("node:http").then(({ request }) => { const r = request({ host: "127.0.0.1", port, path, headers }, (x) => res(x.statusCode)); r.end(); }));
    ok((await nod("/", { host: "evil.example:" + port })) === 421, "別の名前(Host)で来た接続は断る(DNS リバインディング対策)");
    ok((await req("/api/state", { headers: { "x-admin-token": "x" } })).status === 403, "合言葉(トークン)が違う操作は断る");
    ok((await req("/api/inbox/update", { body: { id: "1" }, headers: { origin: "https://evil.example" } })).status === 403, "ほかのサイトから送られた操作は断る");
    ok((await req("/api/events/status", { method: "POST", headers: { "content-type": "text/plain" } })).status === 415, "JSON 以外の送信は断る(フォームからの不正な送信を防ぐ)");

    // プログラムの更新: 起動のあとに変わったら知らせ、ショートカットから起動したときは画面から開き直せる
    let cst = (await req("/api/state")).json;
    ok(cst.codeChanged === false && cst.canRestart === true, "起動したばかりなら、プログラムは変わっていない");
    writeFileSync(join(CODE, "note.txt"), "changed but not code");
    ok((await req("/api/state")).json.codeChanged === false, "プログラムでないファイル(.txt など)が変わっても、知らせない");
    writeFileSync(join(CODE, "a.mjs"), "export const v = 22;\n");
    cst = (await req("/api/state")).json;
    ok(cst.codeChanged === true, "起動のあとにプログラム(.mjs/.js/.html/.css)が変わったら、画面で知らせる(古いプログラムのまま動いているため)");
    ok((await req("/api/restart", { body: {}, headers: { "x-admin-token": "x" } })).status === 403 && restarts.n === 0, "開き直すのも、合言葉(トークン)がなければ断る");
    const rs = await req("/api/restart", { body: {} });
    await new Promise((res) => setTimeout(res, 400));
    ok(rs.status === 200 && restarts.n === 1, "「開き直す」で、サーバーを起動し直す(ショートカットの start.cmd を、少し待ってから開く)");
    ok(codeStamp([CODE]) !== codeStamp([join(ROOT, "no-such-dir")]) && codeStamp([join(ROOT, "no-such-dir")]) === "", "プログラムの一覧: 無いフォルダは空として扱う(止まらない)");
    const startCmd = readFileSync(join("scripts", "admin", "start.cmd"), "utf8");
    ok(/set KAGURA_ADMIN_START=1/.test(startCmd) && /server\.mjs %\*/.test(startCmd), "ショートカット(start.cmd)は、起動したしるしを付け、引数(--no-open)をそのまま渡す");

    // 概要(運営の状況)
    let r = await req("/api/overview");
    ok(r.status === 200 && r.json.ops?.signals?.find((x) => x.id === "site")?.state === "ok" && r.json.ops.signals.find((x) => x.id === "deploy")?.url === "https://github.com/o/r/actions/runs/1" && r.json.listing && r.json.traffic && "revenue" in r.json, "概要: 売上・集客・運営の信号・掲載を、1回で返す", JSON.stringify(r.json?.ops?.counts));
    await req("/api/overview");
    ok(ovCalls.runs === 1 && ovCalls.site === 1, "概要: GitHub とサイトの確認は、10分は使い回す(開くたびに待たせない)", JSON.stringify(ovCalls));
    await req("/api/overview?fresh=1");
    ok(ovCalls.runs === 2 && ovCalls.site === 2, "概要: 「いますぐ確かめる」では、確かめ直す");
    ok((await req("/api/overview", { headers: { "x-admin-token": "x" } })).status === 403, "概要: 合言葉がなければ出さない(売上・アクセスの数字を守る)");
    r = await req("/api/tasks");
    ok(r.status === 200 && r.json.missed === 1 && r.json.tasks.find((t) => t.id === "note")?.runs?.length === 1, "予定タスク: 一覧と最近の実行を返す");
    ok((await req("/api/tasks", { headers: { "x-admin-token": "x" } })).status === 403, "予定タスク: 合言葉がなければ出さない");
    r = await req("/api/state");
    ok(r.json.tasks?.missed === 1 && !r.json.tasks.tasks.some((t) => t.runs), "予定タスク: 毎回の状態には、件数と一覧だけ(実行の記録は、タブを開いたときだけ読む)");
    r = await req("/api/fetch-mail", { body: {} });
    ok(r.status === 400 && /admin\.local\.json/.test(r.json.error) && fakeMail.calls === 0, "Gmail の設定がなければ、設定方法を案内する");
    writeFileSync(join(ROOT, "admin.local.json"), JSON.stringify({ gmail: { user: "u@example.com", appPassword: "x" } }));
    r = await req("/api/fetch-mail", { body: {} });
    ok(r.status === 200 && r.json.added === 2 && r.json.state.inbox.length === 2 && r.json.state.mailReady, "Gmail から、申請と問い合わせを読み込む");
    const subItem = r.json.state.inbox.find((x) => x.kind === "submit");
    ok(subItem?.draft?.id === "ev-20261103", "申請には、ID の候補が付く");
    r = await req("/api/fetch-mail", { body: {} });
    ok(r.json.added === 0 && r.json.state.inbox.length === 2, "同じメールは、二度読み込まない");
    ok(fakeMail.address === "henshubu@kagurameguri.jp" && Array.isArray(fakeMail.leads) && r.json.direct === 0 && r.json.directError === null, "メールの読み込みに、編集部のアドレスと、営業の台帳の相手(除くため)を渡す", String(fakeMail.address));
    fakeMail.direct = [toDirectItem({ subject: "協賛について", text: "ご相談です。", date: new Date("2026-10-09T03:00:00Z"), messageId: "<dz@inn.example.jp>", from: { value: [{ address: "okami@inn.example.jp", name: "女将" }] }, headers: new Map() }, { site: SITE })];
    r = await req("/api/fetch-mail", { body: {} });
    const dItem = r.json.state.inbox.find((x) => x.direct);
    ok(r.json.added === 1 && r.json.direct === 1 && dItem?.kind === "contact" && dItem.status === "new" && r.json.state.inbox.length === 3, "編集部あての直接のメールが、受信箱の問い合わせに入る");
    r = await req("/api/inbox/update", { body: { id: dItem.id, status: "done" } });
    ok(r.status === 200 && r.json.state.inbox.find((x) => x.id === dItem.id).status === "done", "直接のメールも、対応の状況を変えられる");
    r = await req("/api/inbox/ignore", { body: { id: subItem.id } });
    ok(r.status === 400, "フォームからの申請・問い合わせの差出人は、「出さない」にできない");
    r = await req("/api/inbox/ignore", { body: { id: dItem.id } });
    ok(r.status === 200 && r.json.key === "inn.example.jp" && r.json.removed === 1 && r.json.state.inbox.length === 2 && r.json.state.mailIgnore.join() === "inn.example.jp" && JSON.parse(read(join(ROOT, ".admin/mail-ignore.json"))).join() === "inn.example.jp",
      "「この差出人は出さない」: ドメインを .admin/mail-ignore.json に残し、受信箱にあるその差出人の直接のメールを消す", JSON.stringify(r.json.state?.mailIgnore));
    r = await req("/api/fetch-mail", { body: {} });
    ok(fakeMail.calls > 0 && r.status === 200, "次の読み込みでも動く");
    r = await req("/api/inbox/unignore", { body: { key: "inn.example.jp" } });
    ok(r.status === 200 && r.json.state.mailIgnore.length === 0, "「出さない差出人」は、戻せる");
    fakeMail.direct = [];
    ok(existsSync(join(ROOT, ".admin/inbox.json")) && !read(join(ROOT, "data/events.json")).includes("sender@example.net"), "投稿者の連絡先は .admin/ だけに保存し、開催データには入れない");

    r = await req("/api/events/save", { body: { event: { ...subItem.draft, source: "", checked: "2026-10-10" }, inboxId: subItem.id } });
    ok(r.status === 400 && r.json.fields.source, "出典がないと、掲載できない");
    r = await req("/api/events/save", { body: { event: { ...subItem.draft, source: "テスト保存会の公式サイト", checked: "2026-10-10" }, inboxId: subItem.id } });
    const saved = JSON.parse(read(join(ROOT, "data/events.json"))).find((e) => e.id === "ev-20261103");
    ok(r.status === 200 && saved?.status === "published" && saved.source === "テスト保存会の公式サイト" && r.json.geocode === "OK  stub", "申請を許可すると、開催データに「掲載」で加わり、位置の取得が走る");
    const done = r.json.state.inbox.find((x) => x.id === subItem.id);
    ok(done.status === "published" && done.eventId === "ev-20261103" && done.closedAt === "2026-10-10", "許可した申請は「掲載済み」になり、開催と結び付く");
    {
      // 掲載のお知らせを送るまでは、未対応に残す
      const uiSrc = read("scripts/admin/ui.js");
      ok(!done.notifiedAt && /needsNotice = \(x\) => x\.kind === "submit" && x\.status === "published" && !!x\.email && !x\.notifiedAt/.test(uiSrc) && /isOpen = \(x\) => [^\n]*needsNotice\(x\)/.test(uiSrc), "掲載しても、掲載のお知らせを送ったと記録するまでは、未対応に数える");
      let n = await req("/api/inbox/update", { body: { id: subItem.id, notified: true } });
      ok(n.status === 200 && n.json.state.inbox.find((x) => x.id === subItem.id).notifiedAt === "2026-10-10" && n.json.state.inbox.find((x) => x.id === subItem.id).status === "published", "「お知らせを送った」で、送った日を記録する(掲載済みのまま)");
      n = await req("/api/inbox/update", { body: { id: subItem.id, notified: false } });
      ok(n.status === 200 && !n.json.state.inbox.find((x) => x.id === subItem.id).notifiedAt, "「未送信に戻す」で、記録を消す");
      n = await req("/api/inbox/update", { body: { id: r.json.state.inbox.find((x) => x.kind === "contact").id, notified: true } });
      ok(n.status === 400, "掲載のお知らせを記録できるのは、掲載済みの申請だけ");
      const inboxJs = read("scripts/admin/inbox.js");
      ok(inboxJs.includes('upd({ notified: true }') && inboxJs.includes('"お知らせを送った"') && inboxJs.includes('badge("warn", "お知らせ未送信")'), "画面: お知らせ未送信の印と、「お知らせを送った」のボタン");
    }
    ok(published.length === 1 && published[0] === "data(admin): 掲載(申請): 第1回 テスト神楽まつり" && r.json.publish?.ok, "許可すると、そのままコミットと push をする(入力の誤りで止まった保存では、しない)", published.join(" / "));
    r = await req("/api/events/status", { body: { id: "ev-20261103", status: "withdrawn" } });
    ok(r.status === 200 && JSON.parse(read(join(ROOT, "data/events.json"))).find((e) => e.id === "ev-20261103").status === "withdrawn", "掲載の取り下げ");
    ok(published[1] === "data(admin): 取り下げ: 第1回 テスト神楽まつり", "取り下げも、そのままコミットと push をする");
    r = await req("/api/events/save", { body: { event: { ...base[0], name: "A 改" }, originalId: "a-1" } });
    ok(r.status === 200 && published[2] === "data(admin): 編集: A 改", "編集も、そのままコミットと push をする");
    ok((await req("/api/events/status", { body: { id: "ev-20261103", status: "pending" } })).status === 400, "取り下げ・再掲載以外の状態には、変えられない");
    const conItem = r.json.state.inbox.find((x) => x.kind === "contact");
    r = await req("/api/inbox/update", { body: { id: conItem.id, status: "doing", memo: "電話で確認中" } });
    ok(r.json.state.inbox.find((x) => x.id === conItem.id).memo === "電話で確認中" && r.json.state.inbox.find((x) => x.id === conItem.id).status === "doing", "問い合わせの対応状況とメモを保存する");
    ok(published.length === 3, "問い合わせのメモ・状態や、Gmail の読み込みでは、push しない(開催データが変わらない)");

    // ---------- やること: 保留の掲載・却下、振り返りの【人】の項目、検索の改善案 ----------
    const evPath = join(ROOT, "data/events.json");
    const held = (id, extra = {}) => ({ id, name: "保留 " + id, kagura: "石見神楽", prefecture: "島根県", city: "浜田市", venue: "会館", start: "2026-11-20T18:00", url: "https://example.jp/h", source: "収集元", checked: "2026-10-05", status: "pending", holdReasons: ["一度の新規が多すぎる"], auto: true, sourceId: "s1", ...extra });
    writeFileSync(evPath, JSON.stringify([...JSON.parse(read(evPath)), held("h-1"), held("h-2")], null, 2));
    writeFileSync(join(ROOT, "data/weekly-review.json"), JSON.stringify({ updated: "2026-10-12", actions: [{ key: "held", owner: "人", text: "保留が 25 件" }, { key: "collect-errors", owner: "人", text: "収集元で 1 件のエラー" }, { key: "time-unknown", owner: "Claude", text: "時刻未定" }] }));
    mkdirSync(join(ROOT, "analytics"), { recursive: true });
    const prop = (id, status) => ({ id, date: "2026-10-01", target: "検索語", change: "タイトル", baseline: { q: [1, 2] }, status, implementedAt: null, result: null });
    writeFileSync(join(ROOT, "analytics/state.json"), JSON.stringify({ updated: "2026-10-12", snapshot: { keep: true }, proposals: [prop("SEO-20261001-1", "proposed"), prop("SEO-20261001-2", "proposed"), prop("SEO-20261001-3", "implemented")] }));
    let st = (await req("/api/state")).json;
    ok(st.review?.actions.map((a) => a.key).join() === "collect-errors", "振り返りからは、人が行う項目だけを出す(保留の判断は、開催の欄で別に出す。Claude の項目は出さない)", JSON.stringify(st.review));
    ok(st.review?.claude.map((a) => `${a.key}:${a.weeks}`).join() === "time-unknown:1", "振り返りの Claude の項目は、「Claude に頼めること」に出すため、別に渡す(何週つづいているかつき)", JSON.stringify(st.review));
    // 振り返りの Issue でチェックを付けた項目は、済みとして外す(同じ日付の Issue だけ。「最新にする」で読み直す)
    ok(reviewChecks(["- [x] 【Claude】時刻 <!-- time-unknown -->", "- [ ] 【人】確認 <!-- collect-errors -->", "* [X] 手書き", "- [X] 収集元 <!-- source-reviews -->"].join("\r\n")).join() === "time-unknown,source-reviews"
      && reviewIssueDate("本文\n<!-- weekly-review 2026-10-12 -->") === "2026-10-12" && reviewIssueDate("なし") === null, "振り返りの Issue: チェックを付けた項目の key と、振り返りの日付を読む");
    fakeIssues.v = [{ date: "2026-10-05", url: "https://github.com/o/r/issues/1", checked: ["time-unknown", "collect-errors"] }];
    st = (await req("/api/refresh", { body: {} })).json.state;
    ok(st.review.claude.length === 1 && st.review.actions.length === 1 && st.review.issueUrl === null, "振り返りの Issue: 日付の違う Issue のチェックは使わない", JSON.stringify(st.review));
    fakeIssues.v = [{ date: "2026-10-12", url: "https://github.com/o/r/issues/2", checked: ["time-unknown", "collect-errors"] }];
    const callsBefore = fakeIssues.calls;
    st = (await req("/api/state")).json;
    ok(fakeIssues.calls === callsBefore && st.review.claude.length === 1, "振り返りの Issue は、5分は読み直さない(画面を開くたびに GitHub を読まない)");
    st = (await req("/api/refresh", { body: {} })).json.state;
    ok(st.review.claude.length === 0 && st.review.actions.length === 0 && st.review.done.claude.map((a) => a.key).join() === "time-unknown" && st.review.done.actions.map((a) => a.key).join() === "collect-errors" && st.review.issueUrl === "https://github.com/o/r/issues/2",
      "振り返りの Issue でチェックを付けた【Claude】【人】の項目は、やることから外し、済みとして渡す(「最新にする」で読み直す)", JSON.stringify(st.review));
    fakeIssues.v = [];
    st = (await req("/api/refresh", { body: {} })).json.state;
    ok(st.proposals.length === 3 && !("baseline" in st.proposals[0]) && st.committedIds.join() === "SEO-20261001-1" && st.repo === "https://github.com/o/r", "改善案・コミットに書かれた ID・リポジトリの場所を、画面に渡す(基準の数字は渡さない)");

    r = await req("/api/events/save", { body: { event: { ...held("h-1"), source: "" }, originalId: "h-1", approve: true } });
    ok(r.status === 400 && r.json.fields.source && JSON.parse(read(evPath)).find((e) => e.id === "h-1").status === "pending", "保留の掲載: 出典がないと、掲載しない(保留のまま)");
    r = await req("/api/events/save", { body: { event: { ...held("h-1"), source: "浜田市観光協会", checked: "2026-10-10" }, originalId: "h-1", approve: true } });
    const ap = JSON.parse(read(evPath)).find((e) => e.id === "h-1");
    ok(r.status === 200 && ap.status === "published" && !("holdReasons" in ap) && ap.auto === true && ap.sourceId === "s1" && ap.checked === "2026-10-10", "保留の掲載: 掲載にし、保留の理由を消す(自動収集の記録は残す)", JSON.stringify(ap));
    ok(published.at(-1) === "data(admin): 掲載(保留): 保留 h-1", "保留の掲載も、そのままコミットと push をする");
    ok((await req("/api/events/save", { body: { event: { ...base[0] }, originalId: "a-1", approve: true } })).status === 400, "掲載中の開催を「保留の掲載」として保存することはできない");

    ok((await req("/api/events/reject", { body: { id: "a-1" } })).status === 400 && JSON.parse(read(evPath)).some((e) => e.id === "a-1"), "掲載中の開催は却下できない(取り下げを使う)");
    ok((await req("/api/events/reject", { body: { id: "nope" } })).status === 404, "ない開催は却下できない");
    r = await req("/api/events/reject", { body: { id: "h-2" } });
    const rej = JSON.parse(read(join(ROOT, "data/rejected.json")));
    ok(r.status === 200 && !JSON.parse(read(evPath)).some((e) => e.id === "h-2") && rej.length === 1 && rej[0].id === "h-2" && rej[0].start === "2026-11-20T18:00", "保留の却下: 開催データから外し、rejected.json に記録する(週次の自動収集が取り直さない)");
    ok(published.at(-1) === "data(admin): 却下(保留): 保留 h-2", "却下も、そのままコミットと push をする");

    const n = published.length;
    r = await req("/api/proposals/update", { body: { id: "SEO-20261001-2", status: "declined", note: "季節が過ぎた" } });
    let an = JSON.parse(read(join(ROOT, "analytics/state.json")));
    const dp = an.proposals.find((p) => p.id === "SEO-20261001-2");
    ok(r.status === 200 && dp.status === "declined" && dp.declinedAt === "2026-10-10" && dp.declineNote === "季節が過ぎた" && an.snapshot.keep === true && dp.baseline.q.length === 2, "改善案を見送ると、analytics/state.json に見送りと理由を記録する(ほかの記録は変えない)");
    r = await req("/api/proposals/update", { body: { id: "SEO-20261001-2", status: "proposed" } });
    an = JSON.parse(read(join(ROOT, "analytics/state.json")));
    ok(an.proposals.find((p) => p.id === "SEO-20261001-2").status === "proposed" && !("declinedAt" in an.proposals.find((p) => p.id === "SEO-20261001-2")), "見送りは、戻せる");
    ok((await req("/api/proposals/update", { body: { id: "SEO-20261001-3", status: "declined" } })).status === 400 && (await req("/api/proposals/update", { body: { id: "SEO-20261001-1", status: "implemented" } })).status === 400, "実施済みの案は見送りにできず、実施・評価の状態は画面から変えられない(週次の分析が決める)");
    ok(published.length === n, "改善案の見送りは、このPCだけの記録なので、push しない");

    // ---------- 目標・収益: KPI と収益化の案の採用・見送り、目標の数、手入力の実績(analytics/plan.json) ----------
    const planPath = join(ROOT, "analytics/plan.json");
    ok((await req("/api/state")).json.plan === null, "目標の計画がないときは、plan を null で渡す(画面は案内を出す)");
    writeFileSync(planPath, JSON.stringify({ goal: { title: "テストの目標", monthlyRevenueYen: 1000, targetMonth: "2027-03" },
      kpis: [{ id: "revenue", kind: "KGI", name: "月の売上", unit: "円", targets: { "2026-12": 150 }, status: "proposed" }],
      monetization: [{ id: "MON-1", title: "有料プラン", expectedYen: [1, 2], status: "proposed" }], manual: {} }));
    an = JSON.parse(read(join(ROOT, "analytics/state.json"))); an.kpi = { months: { "2026-10": { revenueVc: 120 } } }; writeFileSync(join(ROOT, "analytics/state.json"), JSON.stringify(an));
    st = (await req("/api/state")).json;
    ok(st.plan.kpis.length === 1 && st.plan.monetization.length === 1 && st.plan.actuals.months["2026-10"].revenueVc === 120 && st.planStatus.adopted === "採用" && "rakuten" in st.manualFields, "目標・KPI・収益化の案と、週次の分析が出した実績を、画面に渡す");
    r = await req("/api/plan/item", { body: { kind: "kpi", id: "revenue", status: "adopted" } });
    let pl = JSON.parse(read(planPath));
    ok(r.status === 200 && pl.kpis[0].status === "adopted" && pl.kpis[0].decidedAt === "2026-10-10", "KPI を採用すると、plan.json に採用と日付を記録する");
    r = await req("/api/plan/item", { body: { kind: "kpi", id: "revenue", targets: { "2026-12": 200, "2027-01": 400 } } });
    pl = JSON.parse(read(planPath));
    ok(r.status === 200 && pl.kpis[0].targets["2027-01"] === 400 && pl.kpis[0].status === "adopted", "KPI の目標の数を変えられる(採用のまま)");
    ok((await req("/api/plan/item", { body: { kind: "kpi", id: "revenue", targets: { "2026-12": -1 } } })).status === 400
      && (await req("/api/plan/item", { body: { kind: "kpi", id: "revenue", targets: { "12月": 1 } } })).status === 400
      && (await req("/api/plan/item", { body: { kind: "kpi", id: "revenue", targets: { "2026-12": "1" } } })).status === 400, "目標の数は、月(YYYY-MM)ごとの 0 以上の数だけ受け付ける");
    ok((await req("/api/plan/item", { body: { kind: "mon", id: "MON-1", status: "done" } })).status === 400, "採用していない収益化の案は、実施済みにできない");
    ok((await req("/api/plan/item", { body: { kind: "kpi", id: "revenue", status: "done" } })).status === 400 && (await req("/api/plan/item", { body: { kind: "x", id: "revenue", status: "adopted" } })).status === 400
      && (await req("/api/plan/item", { body: { kind: "mon", id: "MON-9", status: "adopted" } })).status === 404, "KPI に「実施済み」はなく、種類・ID が正しくない操作は受け付けない");
    r = await req("/api/plan/item", { body: { kind: "mon", id: "MON-1", status: "declined", note: "人手が足りない" } });
    pl = JSON.parse(read(planPath));
    ok(r.status === 200 && pl.monetization[0].status === "declined" && pl.monetization[0].note === "人手が足りない", "収益化の案を見送ると、理由を記録する");
    await req("/api/plan/item", { body: { kind: "mon", id: "MON-1", status: "proposed" } });
    await req("/api/plan/item", { body: { kind: "mon", id: "MON-1", status: "adopted" } });
    r = await req("/api/plan/item", { body: { kind: "mon", id: "MON-1", status: "done" } });
    pl = JSON.parse(read(planPath));
    ok(r.status === 200 && pl.monetization[0].status === "done" && !("note" in pl.monetization[0]), "見送りは戻せ、採用した案は実施済みにできる");
    {
      const base = { summary: "概要", why: "理由", firstStep: "最初の一歩", expectedYen: [1000, 3000] };
      const a = addMonetizationProposals(ROOT, [{ ...base, title: "新しい案" }, { ...base, title: pl.monetization[0].title }], "2026-10-11");
      const p2 = JSON.parse(read(planPath));
      const nx = p2.monetization.at(-1);
      ok(a.added.length === 1 && a.skipped.length === 1 && nx.id === "MON-2" && nx.status === "proposed" && nx.proposedAt === "2026-10-11" && nx.ask === "MON-2 を進めて"
        && p2.monetization[0].status === "done", "週次の分析の新しい収益化の案は、検討中で足す(同じ題名は足さず、既存の案は変えない)");
      ok(addMonetizationProposals(ROOT, [{ ...base, title: "x", expectedYen: [5, 1] }]).code === 400 && addMonetizationProposals(ROOT, [{ title: "y" }]).code === 400
        && addMonetizationProposals(ROOT, [1, 2, 3].map((i) => ({ ...base, title: `z${i}` }))).code === 400, "収益化の案は、必要な項目・見込み額の形・1回2件までを確かめる");
      writeFileSync(planPath, JSON.stringify(pl));
    }
    {
      // 目標の数の見直しの案: 2通りから1つを選ぶと、目標の数字(KPI)をまとめて差し替え、戻すと元に戻る
      const tplan = { ...pl, kpis: [...pl.kpis, { id: "contracts", name: "契約数", unit: "件", why: "1件 月1万円", targets: { "2026-12": 1 }, status: "adopted" }, { id: "pitches", name: "提案数", unit: "件", targets: { "2026-12": 15 }, status: "adopted" }],
        targetPlans: [{ id: "ADV-20261110-3", title: "契約数を料金に合わせる", status: "proposed", recommended: "B", options: [
          { key: "A", title: "協賛枠だけ", targets: { contracts: { "2026-12": 3 }, pitches: { "2026-12": 29 } } },
          { key: "B", title: "協賛枠と記事広告", targets: { contracts: { "2026-12": 3 }, pitches: { "2026-12": 20 } }, why: { contracts: "協賛枠 月5,000円・記事広告 1本2万円から逆算" } },
          { key: "C", title: "形が誤り", targets: { contracts: { "12月": 3 } } }] }] };
      writeFileSync(planPath, JSON.stringify(tplan));
      st = (await req("/api/state")).json;
      ok(st.plan.targetPlans.length === 1 && st.plan.targetPlans[0].options.length === 3, "目標の見直しの案を、画面に渡す");
      ok((await req("/api/plan/target-plan", { body: { id: "ADV-20261110-3", status: "adopted", option: "Z" } })).status === 400
        && (await req("/api/plan/target-plan", { body: { id: "ADV-20261110-3", status: "adopted", option: "C" } })).status === 400
        && (await req("/api/plan/target-plan", { body: { id: "ADV-X", status: "adopted", option: "A" } })).status === 404
        && JSON.parse(read(planPath)).kpis[1].targets["2026-12"] === 1, "知らない案・形の誤った案は選べず、目標も変えない");
      r = await req("/api/plan/target-plan", { body: { id: "ADV-20261110-3", status: "adopted", option: "B" } });
      let tp = JSON.parse(read(planPath));
      ok(r.status === 200 && tp.kpis[1].targets["2026-12"] === 3 && tp.kpis[2].targets["2026-12"] === 20 && tp.kpis[1].why.startsWith("協賛枠") && tp.kpis[2].status === "adopted"
        && tp.targetPlans[0].status === "adopted" && tp.targetPlans[0].chosen === "B" && tp.targetPlans[0].decidedAt === "2026-10-10" && !("before" in r.json.state.plan.targetPlans[0]), "案を選ぶと、契約数・提案数の目標と理由をまとめて差し替える(元の目標の控えは画面に渡さない)");
      ok((await req("/api/plan/target-plan", { body: { id: "ADV-20261110-3", status: "adopted", option: "A" } })).status === 400, "選んだあとに別の案を選ぶには、先に「検討中」に戻す");
      await req("/api/plan/target-plan", { body: { id: "ADV-20261110-3", status: "proposed" } });
      tp = JSON.parse(read(planPath));
      ok(tp.kpis[1].targets["2026-12"] === 1 && tp.kpis[1].why === "1件 月1万円" && tp.kpis[2].targets["2026-12"] === 15 && tp.targetPlans[0].status === "proposed" && !tp.targetPlans[0].before && !tp.targetPlans[0].chosen, "「検討中」に戻すと、元の目標と理由に戻る");
      r = await req("/api/plan/target-plan", { body: { id: "ADV-20261110-3", status: "declined", note: "まだ様子を見る" } });
      tp = JSON.parse(read(planPath));
      ok(r.status === 200 && tp.targetPlans[0].status === "declined" && tp.targetPlans[0].note === "まだ様子を見る" && tp.kpis[1].targets["2026-12"] === 1, "見送ると、理由を残し、目標は変えない");
      writeFileSync(planPath, JSON.stringify(pl));
    }
    {
      const R = mkdtempSync(join(tmpdir(), "adm-meas-"));
      mkdirSync(join(R, "analytics"));
      writeFileSync(join(R, "analytics/state.json"), JSON.stringify({ proposals: [
        { id: "MEAS-20261109-1", target: "広告のクリックの開催", change: "affiliate_click に event_id", why: "どの開催で宿が売れるか分かる", owner: "Claude", status: "proposed" },
        { id: "SEO-20261109-1", target: "検索語", change: "タイトル", baseline: { ctr: 1 }, status: "proposed" }] }));
      const lp = loadProposals(R);
      ok(lp[0].kind === "measure" && lp[0].why && lp[0].owner === "Claude" && lp[1].kind === "search" && !("baseline" in lp[1]), "計測の改善案(MEAS-)は、種類・分かるようになること・作業する人を付けて画面に渡す");
      rmSync(R, { recursive: true, force: true });
    }
    {
      // Claude に頼めること(助言)と、分析が足す営業の候補
      const an0 = JSON.parse(read(join(ROOT, "analytics/state.json")));
      writeFileSync(join(ROOT, "analytics/state.json"), JSON.stringify({ ...an0, advice: [{ id: "ADV-20261109-1", date: "2026-11-09", kind: "sales", title: "候補を探す", detail: "宿に協賛の案内", ask: "宿の候補を3件探して", status: "proposed" }, { id: "ADV-20261109-2", kind: "weird", title: "x" }] }));
      let s2 = (await req("/api/state")).json;
      ok(s2.advice.length === 2 && s2.advice[1].kind === "other" && s2.advice[1].status === "proposed" && s2.adviceKinds.sales === "営業", "Claude に頼めること(助言)を画面に渡す(知らない種類は「その他」)");
      r = await req("/api/advice/update", { body: { id: "ADV-20261109-1", status: "declined", note: "時期が早い" } });
      let a1 = JSON.parse(read(join(ROOT, "analytics/state.json"))).advice[0];
      ok(r.status === 200 && a1.status === "declined" && a1.declineNote === "時期が早い" && a1.declinedAt, "助言を見送ると、日付と理由を残す");
      await req("/api/advice/update", { body: { id: "ADV-20261109-1", status: "done" } });
      a1 = JSON.parse(read(join(ROOT, "analytics/state.json"))).advice[0];
      ok(a1.status === "done" && a1.doneAt && !("declineNote" in a1), "助言を済みにできる(見送りの記録は消える)");
      ok((await req("/api/advice/update", { body: { id: "ADV-X", status: "done" } })).status === 404 && (await req("/api/advice/update", { body: { id: "ADV-20261109-1", status: "deleted" } })).status === 400, "知らない助言・状態は受け付けない");
      writeFileSync(join(ROOT, "analytics/state.json"), JSON.stringify(an0));
      const R2 = mkdtempSync(join(tmpdir(), "adm-lead-"));
      const sl = addSuggestedLeads(R2, [{ name: "テスト神楽団", kind: "神楽団", offer: "MON-2", url: "https://example.jp/" }, { name: "テスト 神楽団", kind: "神楽団", offer: "MON-1" }, { name: "宿", kind: "宿泊", offer: "MON-2" }], "2026-11-09");
      const pl2 = JSON.parse(read(join(R2, "analytics/pipeline.json")));
      ok(sl.added.length === 1 && sl.skipped.length === 1 && sl.errors.length === 1 && pl2.leads[0].stage === "candidate" && pl2.leads[0].source === "weekly-analytics" && pl2.leads[0].log[0].note.includes("週次の分析"),
        "分析が足す営業の候補は「候補」で入り、同じ名前は足さず、形の正しくないものは足さない");
      ok(addSuggestedLeads(R2, [1, 2, 3, 4].map((i) => ({ name: `n${i}`, kind: "宿", offer: "MON-2" })), "2026-11-09").code === 400, "営業の候補は1回3件まで");
      rmSync(R2, { recursive: true, force: true });
    }
    r = await req("/api/plan/manual", { body: { month: "2026-10", values: { rakuten: 300, adsense: null, contracts: 1 } } });
    pl = JSON.parse(read(planPath));
    ok(r.status === 200 && pl.manual["2026-10"].rakuten === 300 && pl.manual["2026-10"].adsense === null && pl.manual["2026-10"].contracts === 1 && pl.manual["2026-10"].updatedAt === "2026-10-10", "手入力の実績を、月ごとに保存する(空欄は null=未入力。0 にしない)");
    ok((await req("/api/plan/manual", { body: { month: "2026-13", values: {} } })).status === 400 && (await req("/api/plan/manual", { body: { month: "2026-10", values: { rakuten: -5 } } })).status === 400
      && (await req("/api/plan/manual", { body: { month: "2026-10", values: { password: 1 } } })).status === 400, "手入力は、正しい月・決まった項目・0 以上の数だけ受け付ける");
    ok(JSON.parse(read(join(ROOT, "analytics/state.json"))).kpi.months["2026-10"].revenueVc === 120, "画面の操作は、週次の分析が書く実績(state.json の kpi)を変えない");
    ok(published.length === n, "目標・KPI・収益化の操作は、このPCだけの記録なので、push しない");

    // ---------- 営業の台帳(analytics/pipeline.json) ----------
    const plPath = join(ROOT, "analytics/pipeline.json");
    st = (await req("/api/state")).json;
    ok(st.pipeline.leads.length === 0 && st.pipeline.summary.week.count === 0 && st.pipeline.stages.won === "契約", "台帳がないときは、空の台帳として画面に渡す");
    r = await req("/api/pipeline/save", { body: { lead: { name: "テスト神楽団", kind: "神楽団", offer: "MON-1", contact: "団の窓口", url: "https://example.jp/dan" } } });
    let led = JSON.parse(read(plPath)).leads;
    ok(r.status === 200 && led[0].id === "L-001" && led[0].stage === "candidate" && led[0].createdAt === "2026-10-10", "相手を、候補として台帳に追加する(ID は L-001 から)");
    ok((await req("/api/pipeline/save", { body: { lead: { name: "テスト神楽団", kind: "神楽団", offer: "MON-1" } } })).status === 400
      && (await req("/api/pipeline/save", { body: { lead: { name: "X", kind: "宇宙人", offer: "MON-1" } } })).status === 400
      && (await req("/api/pipeline/save", { body: { lead: { name: "X", kind: "宿", offer: "MON-1", monthlyYen: -1 } } })).status === 400, "同じ相手・同じ提案の重複、決まっていない種類、負の金額は受け付けない");
    r = await req("/api/pipeline/save", { body: { lead: { id: "L-001", name: "テスト神楽団", kind: "神楽団", offer: "MON-1", email: "dan@example.jp", formUrl: "https://example.jp/form", phone: "0123-45-6789", subject: "ご相談", body: "1行目\r\n2行目" } } });
    led = JSON.parse(read(plPath)).leads;
    ok(r.status === 200 && led[0].email === "dan@example.jp" && led[0].formUrl === "https://example.jp/form" && led[0].body === "1行目\n2行目" && led[0].stage === "candidate", "連絡先(メール・フォーム・電話)と文案(件名・本文)を保存する(段階は変えない)");
    ok((await req("/api/pipeline/save", { body: { lead: { id: "L-001", name: "テスト神楽団", kind: "神楽団", offer: "MON-1", email: "a@b.jp, c@d.jp" } } })).status === 400
      && (await req("/api/pipeline/save", { body: { lead: { id: "L-001", name: "テスト神楽団", kind: "神楽団", offer: "MON-1", formUrl: "javascript:alert(1)" } } })).status === 400, "メールアドレスは1件だけ、フォームは http(s) の URL だけ受け付ける");
    ok(adminJs().includes("function composeLead(x)") && !/sendMail|smtp/i.test(read("scripts/admin/pipeline.mjs")), "文案は Gmail の作成画面で開くだけで、管理者用ページからは送らない");
    r = await req("/api/pipeline/stage", { body: { id: "L-001", stage: "sent", note: "メールで送付" } });
    led = JSON.parse(read(plPath)).leads;
    ok(r.status === 200 && led[0].sentAt === "2026-10-10" && led[0].nextAt === "2026-10-17" && led[0].log.at(-1).note === "メールで送付", "送ったら、送った日と、7日後の「次に連絡する日」と記録を残す");
    st = r.json.state;
    {
      // 営業の相手からの返信: Gmail の読み込みで見つけ、送信済みなら「返信あり」に進める。自動返信は進めない
      fakeReplies.next.push({ leadId: "L-001", messageId: "<auto@x>", date: "2026-10-10T01:00:00.000Z", from: "dan@example.jp", subject: "自動返信: 受け付けました", snippet: "", auto: true });
      let m = await req("/api/fetch-mail", { body: {} });
      led = JSON.parse(read(plPath)).leads;
      ok(m.status === 200 && m.json.replies === 1 && led[0].stage === "sent" && fakeReplies.calls.at(-1).join() === "L-001", "Gmail の読み込みで、送った相手からのメールを探す(自動返信は記録するが、段階は進めない)");
      fakeReplies.next.push({ leadId: "L-001", messageId: "<r1@x>", date: "2026-10-10T02:00:00.000Z", from: "dan@example.jp", subject: "Re: ご相談", snippet: "前向きに検討します" });
      m = await req("/api/fetch-mail", { body: {} });
      led = JSON.parse(read(plPath)).leads;
      const ps = m.json.state.pipeline.summary;
      ok(led[0].stage === "replied" && led[0].replies.length === 2 && led[0].log.at(-1).note.includes("Gmail") && ps.unseen === 1 && ps.rows[0].status.includes("返信 1件") && ps.rows[0].result === "未定" && ps.rows[0].attention,
        "返信が届いたら「返信あり」に進め、宛先ごとのまとめに返信の件数・未確認・結果(未定)を出す");
      fakeReplies.next.push({ leadId: "L-001", messageId: "<r1@x>", date: "2026-10-10T02:00:00.000Z", from: "dan@example.jp", subject: "Re: ご相談" });
      await req("/api/fetch-mail", { body: {} });
      ok(JSON.parse(read(plPath)).leads[0].replies.length === 2, "同じメールは二度記録しない");
      m = await req("/api/pipeline/seen", { body: { id: "L-001" } });
      ok(m.status === 200 && m.json.state.pipeline.summary.unseen === 0 && (await req("/api/pipeline/seen", { body: { id: "L-999" } })).status === 404, "「返信を確かめた」で、新しい返信の印が消える");
      await req("/api/pipeline/stage", { body: { id: "L-001", stage: "sent" } });
    }
    ok(st.pipeline.summary.month.pitches === 1 && st.pipeline.summary.week.count === 1 && st.plan.actuals.months["2026-10"].pitches === 1, "送った数は、今週・今月の提案と、KPI の実績(提案した相手の数)に入る");
    r = await req("/api/pipeline/stage", { body: { id: "L-001", stage: "won", note: "月3000円" } });
    led = JSON.parse(read(plPath)).leads;
    ok(r.status === 200 && led[0].wonAt === "2026-10-10" && !led[0].nextAt && r.json.state.plan.actuals.months["2026-10"].contracts === 1, "契約したら、契約日を残して連絡する日を消し、契約数の実績に入る");
    ok((await req("/api/pipeline/stage", { body: { id: "L-001", stage: "paid" } })).status === 400 && (await req("/api/pipeline/stage", { body: { id: "L-999", stage: "sent" } })).status === 404, "不明な段階・相手は受け付けない");
    {
      await req("/api/pipeline/save", { body: { lead: { name: "まとめ見送りの宿", kind: "宿", offer: "MON-2" } } });
      const id2 = JSON.parse(read(plPath)).leads.at(-1).id;
      await req("/api/pipeline/stage", { body: { id: id2, stage: "sent" } });
      const m = await req("/api/pipeline/stage-many", { body: { ids: [id2, "L-999"], stage: "lost", note: "返信なし" } });
      const l2 = JSON.parse(read(plPath)).leads.find((x) => x.id === id2);
      ok(m.status === 200 && m.json.changed.join() === id2 && m.json.errors[0].id === "L-999" && l2.stage === "lost" && !l2.nextAt && l2.log.at(-1).note === "返信なし",
        "まとめて見送り: 見つかった相手は1件ずつと同じ扱いで見送りにし、見つからない相手は errors で返す");
      ok((await req("/api/pipeline/stage-many", { body: { ids: [], stage: "lost" } })).status === 400 && (await req("/api/pipeline/stage-many", { body: { ids: [id2], stage: "paid" } })).status === 400, "まとめての変更も、空・不明な段階は受け付けない");
      ok(adminJs().includes("function dropDue(ids)"), "連絡する日が来た相手が2件以上なら、まとめて見送りのボタンを出す");
    }
    ok(published.length === n && /^analytics\/$/m.test(read(".gitignore")), "営業の台帳は、このPCだけの記録なので、push しない(analytics/ は Git に入らない)");
    {
      const s2 = pipelineSummary({ leads: [{ id: "L-1", name: "A", stage: "sent", sentAt: "2026-11-02", nextAt: "2026-11-09" }, { id: "L-2", name: "B", stage: "replied", sentAt: "2026-10-20", nextAt: "2026-11-20" }, { id: "L-3", name: "C", stage: "candidate", createdAt: "2026-10-01" }] },
        [{ id: "pitches", status: "adopted", targets: { "2026-12": 15 } }], "2026-11-12");
      ok(s2.due.length === 1 && s2.due[0].id === "L-1" && s2.due[0].late === 3 && s2.candidates === 1, "連絡する日が来た(過ぎた)やりとり中の相手だけを、遅れた日数つきで出す");
      ok(s2.month.pitchTarget.month === "2026-12" && s2.week.guide === 4 && s2.week.count === 0 && s2.week.short === true, "今月の目標がなければ次の目標の月を使い、1週の目安(15件÷31日×7 → 4件)に足りないかを出す");
      ok(s2.months["2026-10"].pitches === 1 && s2.months["2026-11"].pitches === 1, "提案した数は、最初に送った日の月で数える");
      const sum = (x) => leadSummary(x, "2026-11-12");
      ok(sum({ stage: "sent", sentAt: "2026-11-02", nextAt: "2026-11-09", log: [{ stage: "sent" }] }).status === "11/2 に送信・返信なし(10日)・連絡する日を3日過ぎています"
        && sum({ stage: "candidate" }).status === "まだ送っていない・連絡先が未確認"
        && sum({ stage: "won", sentAt: "2026-10-01", wonAt: "2026-10-20", monthlyYen: 5000 }).result === "契約 月5,000円(10/20)"
        && sum({ stage: "lost", log: [{ stage: "candidate", note: "台帳に追加" }, { stage: "lost", note: "予算がない" }] }).result === "見送り: 予算がない"
        && sum({ stage: "sent", sentAt: "2026-11-10", nextAt: "2026-11-17", replies: [{ date: "2026-11-11T00:00:00Z", auto: true }] }).status.includes("自動返信のみ"),
        "宛先ごとの状況(送った日・返信・連絡する日)と結果(契約の月額・見送りの理由・未定)を、短い文にする");
      ok(leadDomain("info@kagura.example.jp") === "kagura.example.jp" && leadDomain("someone@gmail.com") === "" && isAutoReply({ "auto-submitted": "auto-replied" }, "") && isAutoReply({}, "【自動返信】お問い合わせを受け付けました") && !isAutoReply({ "auto-submitted": "no" }, "Re: ご案内")
        && isAutoReply({}, "お問い合わせありがとうございます。", "この度は、お問い合わせ頂き、誠にありがとうございました。 下記送信内容にて受付いたしました。") && !isAutoReply({}, "Re: 協賛枠のご案内", "ご連絡ありがとうございます。協賛について詳しく伺えますか。" + "x".repeat(400) + "> 下記送信内容にて受付いたしました"),
        "返信は、独自ドメインなら同じドメインからも拾い(無料メールは本人のアドレスだけ)、自動返信を見分ける");
      ok(fromLead("info@city.x.lg.jp", { url: "https://kanko.city.x.lg.jp/a" }) && !fromLead("a@lg.jp", { url: "https://kanko.city.x.lg.jp/a" }) && fromLead("staff@kagura.jp", { formUrl: "https://www.kagura.jp/form" })
        && !fromLead("me@gmail.com", { url: "https://foo.jimdofree.com/" }) && siteDomain("https://ameblo.jp/x") === "" && !fromLead("other@kagura.jp", { email: "dan@gmail.com" }),
        "フォームで送った相手は、公式サイトのドメイン(とその親)からのメールを返信とみなす(ブログ・SNS・無料メールのドメインは使わない)");
    }

    // ---------- スマホから(Tailscale Serve 経由。Host が ts.net の名前になる) ----------
    // fetch は Host を変えられないので、http.request で送る
    const phone = (path, { headers = {}, body, method } = {}) => new Promise((resolve, reject) => {
      const r = httpRequest({ host: "127.0.0.1", port, path, method: method ?? (body ? "POST" : "GET"), headers: { host: "pc.tail-test.ts.net", ...(body ? { "content-type": "application/json" } : {}), ...headers } }, (res) => {
        let t = ""; res.on("data", (c) => (t += c)); res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, text: t }));
      });
      r.on("error", reject); if (body) r.write(JSON.stringify(body)); r.end();
    });
    let ph = await phone("/");
    ok(ph.status === 401 && !ph.text.includes(token) && ph.text.includes("QR"), "スマホ: 鍵がないと、画面を出さない(トークンも渡さない)");
    ok((await phone("/api/state", { headers: { "x-admin-token": token } })).status === 401, "スマホ: 鍵がないと、トークンがあってもデータを渡さない");
    ok((await phone("/app.css")).status === 200, "スマホ: 案内ページの見た目(app.css)だけは、鍵なしで出す");
    const qr = await req("/api/phone");
    const key = JSON.parse(read(join(ROOT, ".admin/phone.json"))).key;
    ok(qr.status === 200 && qr.json.ready === true && qr.json.host === "pc.tail-test.ts.net" && qr.json.qr.startsWith("<svg") && !("key" in qr.json), "PC: スマホ用の QR コード(SVG)を出す(鍵そのものは、データとして返さない)");
    ok((await phone("/phone?key=wrong")).status === 403, "スマホ: 違う鍵の QR コードでは、開けない");
    ph = await phone("/phone?key=" + encodeURIComponent(key));
    const ck = String(ph.headers["set-cookie"] || "");
    ok(ph.status === 303 && ph.headers.location === "/" && /adm_phone=/.test(ck) && /HttpOnly/.test(ck) && /Secure/.test(ck) && /SameSite=Lax/.test(ck), "スマホ: 正しい QR コードを開くと、鍵を Cookie(HttpOnly・Secure・SameSite=Lax。カメラの QR から開いても送られる)で入れる", ck);
    const cookie = { cookie: "adm_phone=" + key };
    ph = await phone("/", { headers: cookie });
    ok(ph.status === 200 && ph.text.includes(`content="${token}"`), "スマホ: 鍵があれば、PC と同じ画面を開ける");
    ph = await phone("/api/plan/manual", { headers: { ...cookie, "x-admin-token": token, origin: "https://pc.tail-test.ts.net" }, body: { month: "2026-10", values: { pitches: 3 } } });
    ok(ph.status === 200 && JSON.parse(read(planPath)).manual["2026-10"].pitches === 3, "スマホ: 鍵とトークンがあれば、操作もできる(https の ts.net からの送信を受け付ける)");
    ok((await phone("/api/state", { headers: { ...cookie, "x-admin-token": token, origin: "https://evil.example" } })).status === 403, "スマホ: ほかのサイトからの送信は受け付けない");
    ok((await phone("/api/phone", { headers: { ...cookie, "x-admin-token": token } })).status === 403 && (await phone("/api/phone/reset", { headers: { ...cookie, "x-admin-token": token }, body: {} })).status === 403, "スマホ: QR コードの表示と鍵の作り直しは、PC からだけ");
    ph = await phone("/api/tasks", { headers: { ...cookie, "x-admin-token": token } });
    ok(ph.status === 200 && (await phone("/api/tasks", { headers: { "x-admin-token": token } })).status === 401, "スマホ: 鍵があれば予定タスクを見られる(鍵がなければ出さない)", ph.status);
    ok((await phone("/", { headers: { host: "pc.other.ts.net" } })).status === 421, "スマホ: 自分の Tailscale の名前以外のアドレスは、受け付けない");
    ok((await req("/api/phone/reset", { body: {} })).status === 200 && (await phone("/", { headers: cookie })).status === 401, "PC で鍵を作り直すと、それまでのスマホは開けなくなる");
    ok(/^\.admin\/$/m.test(read(".gitignore")), "スマホの鍵(.admin/phone.json)は、Git に入らない");
    const js = adminJs();
    ok(read("scripts/admin/app.html").includes('data-tab="goal"') && js.includes('goal: ["目標・収益", goalView]') && /planOpen\(\)\.length/.test(js), "管理者用ページに「目標・収益」のメニューがあり、決めていない件数を出す");
    ok(js.includes("export const todoCount = () => todoGroups().reduce((a, g) => a + g.n, 0);") && js.includes('setCount("todo", todoCount())') && js.includes('label: "決めていない収益化の案"') && js.includes('label: "決めていない目標の数字"'),
      "「やること」の件数は、全部のメニューの「人が決めること・対応すること」の合計(決めていない目標の数字・収益化の案も、ここに1回だけ数える)");
    ok(js.includes('["stale", "要確認(確認日から60日超え)"]') && js.includes('go: ["events", { evFilter: "stale" }]'), "確認日から60日を過ぎた開催は、「やること」から開催の一覧の「要確認」に移れる");
    // 定期の更新と、提案のプロンプト案(Claude に頼む機能は、画面に置かない)
    const rf0 = await req("/api/refresh", { body: {} });
    ok(!rf0.json.refresh.hooks, "X投稿の書き出しに変更がなければ、公開しない");
    autoFlag.v = true;
    const rfh = await req("/api/refresh", { body: {} });
    autoFlag.v = false;
    ok(rfh.json.refresh.hooks?.ok && /書き出し/.test(published.at(-1)) && publishOpts.at(-1)?.only?.join() === "data/social-hooks.json" && publishOpts.at(-1)?.check === false, "定期の更新: 週次の分析が書いた X の書き出しだけを、運営者の操作なしで公開する(ほかのデータは巻き込まない)", JSON.stringify(rfh.json?.refresh?.hooks));
    const rf = await req("/api/refresh", { body: {} });
    ok(rf.status === 200 && rf.json.refresh.git.text === "最新です" && rf.json.state.refresh.last.why === "手動" && rf.json.state.refresh.hours === 0, "いますぐ更新: GitHub の最新の取り込みの結果を、画面の状態に出す", JSON.stringify(rf.json?.refresh));
    ok(!/\/api\/(jobs|claude)/.test(js) && !read("scripts/admin/app.html").includes('data-tab="claude"') && !existsSync("scripts/admin/claude.mjs"), "管理者用ページには、Claude に作業を頼む機能(タブ・チャット・実行)を置かない");
    ok(js.includes("function promptFor(") && js.includes('"頼む文をコピー"') && js.includes('promptBox(promptFor("proposal", p))') && js.includes('promptBox(promptFor("mon", m))'), "検索の改善案と収益化の案は、提案と頼む文(コピーのボタンつき)を出すだけ");
    ok((await req("/api/jobs/start", { body: { kind: "proposal", id: "x" } })).status === 404, "Claude に頼む API はない");
    ok(/setInterval\(reload, hours \* 3600e3/.test(js) && /typing\(\)/.test(js), "画面は数時間おきに状況を読み直す(入力の途中は、描き直さない)");

    // ---------- 神楽の種類の解説の下書き(予定タスクが書き、運営者が確かめて公開する) ----------
    {
      const K = await import("../scripts/admin/kagura-draft.mjs");
      const { nearKinds } = await import("../scripts/admin/kinds.js");
      const goodInfo = { tagline: "長崎県平戸市 ・ テスト用のひとこと", naming: "「テスト神楽」は、長崎県平戸市に伝わる神楽の呼び名です。", intro: "長崎県平戸市に伝わる神楽です。テストのための紹介文で、六十字を超えるように、少し長めに書いています。種類のページの冒頭に出ます。", source: "テスト市「テスト神楽」",
        history: ["起源には諸説あります。"], features: ["特徴の文です。"], programs: [{ name: "演目", text: "説明です。" }], viewing: ["観賞のコツです。"], refs: [{ name: "テスト市", url: "https://example.jp/kagura" }] };
      writeFileSync(join(ROOT, "data/kagura-info.json"), JSON.stringify({ 石見神楽: { ...goodInfo, tagline: "島根県西部 ・ x" } }, null, 2) + "\n");
      const evs = JSON.parse(read(join(ROOT, "data/events.json")));
      evs.push({ id: "ev-hirado", name: "飯盛くんち(テスト)", kagura: "平戸神楽", prefecture: "長崎県", city: "佐世保市", start: "2026-10-18T18:00", url: "https://iimori.example.jp", status: "published" },
        { id: "ev-held", name: "保留の開催", kagura: "保留だけの神楽", prefecture: "長崎県", start: "2026-12-01T18:00", status: "pending" });
      writeFileSync(join(ROOT, "data/events.json"), JSON.stringify(evs, null, 2));
      const v = (x) => K.validateKaguraInfo(x);
      ok(v(goodInfo).errors.length === 0 && v(goodInfo).warnings.length === 0, "解説の形: 種類のページと同じ項目がそろっていれば通る");
      ok(v({ ...goodInfo, intro: "短い紹介文です。" }).errors.some((e) => e.includes("60字以上")) && v({ ...goodInfo, tagline: "長崎県" }).errors.some((e) => e.includes("地域 ・ ひとこと")) && v({ ...goodInfo, source: "" }).errors.some((e) => e.includes("出典"))
        && v({ ...goodInfo, refs: [{ name: "x", url: "http://example.jp" }] }).errors.some((e) => e.includes("https")) && v({ ...goodInfo, extra: 1 }).errors.some((e) => e.includes("extra")) && v({ ...goodInfo, history: [] }).errors.some((e) => e.includes("歴史")),
      "解説の形: 紹介文60字以上・「地域 ・ ひとこと」・出典・参考のページ(https)・歴史がないもの、知らない項目は通さない(npm test と種類のページの決まり)");
      ok(v({ ...goodInfo, naming: "" }).errors.some((e) => e.includes("呼び名の説明")) && v({ ...goodInfo, refs: [{ name: "x", url: "https://ja.wikipedia.org/wiki/x" }] }).errors.some((e) => e.includes("Wikipedia")) && v({ ...goodInfo, refs: [{ name: "x", url: "https://example.jp/" }] }).errors.some((e) => e.includes("トップページ")) && v({ ...goodInfo, checked: "2026-11-26" }).errors.length === 0,
        "解説の形: 呼び名の説明(naming)がないもの、参考が Wikipedia・トップページだけのものは通さない(2026-11-26 の決まり)");
      ok(v({ ...goodInfo, programs: [], viewing: [] }).errors.length === 0 && v({ ...goodInfo, programs: [], viewing: [] }).warnings.length === 2, "確かめられない演目・観賞のコツは空でもよい(「情報がありません。」と出ることを知らせる)");
      const st0 = (await req("/api/state")).json;
      ok(st0.kaguraKinds.includes("平戸神楽") && st0.kaguraKinds.includes("石見神楽") && !st0.kaguraKinds.includes("保留だけの神楽") && st0.kaguraGaps.map((g) => g.kind).join() === "平戸神楽" && st0.kaguraGaps[0].draft === null && st0.kaguraGaps[0].items[0].url === "https://iimori.example.jp",
        "解説のない種類(掲載中の開催・定期公演にあるもの。保留は除く)と、入力の候補(サイトにある種類)を画面に渡す", JSON.stringify(st0.kaguraGaps?.map((g) => g.kind)));
      const cli = (...a) => execFileSync(process.execPath, [join(process.cwd(), "scripts/admin/kagura-draft.mjs"), ...a], { cwd: ROOT, encoding: "utf8" });
      ok(cli("due").startsWith("due: 平戸神楽") && JSON.parse(cli("show"))[0].items[0].name === "飯盛くんち(テスト)", "予定タスク: 下書きの要る種類と、その開催(公式の URL つき)を読める");
      writeFileSync(join(ROOT, "draft-in.json"), JSON.stringify({ 平戸神楽: { ...goodInfo, note: "演目の名前は保存会の案内で確かめた" }, 石見神楽: goodInfo, 形の悪い神楽: { ...goodInfo, intro: "短い。" } }));
      let out = ""; try { cli("put", "draft-in.json"); } catch (err) { out = err.stdout; }
      const drafts = JSON.parse(read(join(ROOT, ".admin/kagura-drafts.json")));
      ok(/下書きに入れました: 平戸神楽/.test(out) && /入れませんでした: 石見神楽/.test(out) && /入れませんでした: 形の悪い神楽[\s\S]*60字以上/.test(out) && drafts.平戸神楽.status === "draft" && drafts.平戸神楽.note.includes("保存会") && !("note" in drafts.平戸神楽.info) && !drafts.石見神楽 && !read(join(ROOT, "data/kagura-info.json")).includes("平戸神楽"),
        "予定タスクの下書きは .admin/ にだけ入る(解説のある種類・形の悪いものは入れず、理由を出す。kagura-info.json は変えない)", out);
      ok(cli("due").startsWith("skip:"), "確かめ待ちの下書きがあれば、予定タスクは作り直さない");
      ok((await req("/api/kagura/redo", { body: { kind: "平戸神楽", note: "歴史の出典を公的なページに" } })).json.state.kaguraGaps[0].draft.status === "redo" && cli("due").includes("平戸神楽(作り直し)") && JSON.parse(cli("show"))[0].redoNote === "歴史の出典を公的なページに",
        "「作り直しを頼む」: 直してほしい点が、次の予定タスクに渡る");
      writeFileSync(join(ROOT, "draft-in.json"), JSON.stringify({ 平戸神楽: goodInfo }));
      cli("put", "draft-in.json");
      ok(JSON.parse(read(join(ROOT, ".admin/kagura-drafts.json"))).平戸神楽.prevRedoNote === "歴史の出典を公的なページに", "作り直した下書きには、頼んだ点を残す(確かめるときに見比べる)");
      // 公開: 全部のテストに通らなければ、元に戻して下書きに残す
      const before = read(join(ROOT, "data/kagura-info.json"));
      pubNext.v = { ok: false, step: "test", log: "npm test\n✗ 説明文の長さ" };
      let r = await req("/api/kagura/publish", { body: { kind: "平戸神楽" } });
      ok(r.status === 200 && publishOpts.at(-1)?.check === "full" && published.at(-1) === "data(admin): 神楽の解説: 平戸神楽" && read(join(ROOT, "data/kagura-info.json")) === before && r.json.state.kaguraGaps[0].draft.status === "draft" && r.json.state.kaguraGaps[0].draft.lastError.includes("説明文の長さ"),
        "公開は、全部のテスト(check: full)を通す。通らなければ kagura-info.json を元に戻し、理由をつけて下書きに残す", JSON.stringify(publishOpts.at(-1)));
      pubNext.v = null;
      r = await req("/api/kagura/publish", { body: { kind: "平戸神楽" } });
      const info = JSON.parse(read(join(ROOT, "data/kagura-info.json")));
      ok(r.status === 200 && r.json.publish.ok && info.平戸神楽?.intro === goodInfo.intro && !("note" in info.平戸神楽) && Object.keys(info).join() === "石見神楽,平戸神楽" && read(join(ROOT, "data/kagura-info.json")).endsWith("}\n") && !JSON.parse(read(join(ROOT, ".admin/kagura-drafts.json"))).平戸神楽 && r.json.state.kaguraGaps.length === 0,
        "テストに通れば、kagura-info.json(2字下げ・最後に改行)に入れてサイトに送り、下書きから消す");
      ok((await req("/api/kagura/publish", { body: { kind: "平戸神楽" } })).status === 400 && (await req("/api/kagura/redo", { body: { kind: "ない神楽" } })).status === 404, "確かめ待ちの下書きがない種類は、公開も作り直しもできない");
      ok(nearKinds("石見の神楽", ["石見神楽", "高千穂神楽"]).join() === "石見神楽" && nearKinds("高千穂の夜神楽", ["石見神楽", "高千穂神楽"]).join() === "高千穂神楽" && nearKinds("ＩＷＡＭＩ神楽", ["iwami神楽"]).length === 1 && nearKinds("平戸神楽", ["石見神楽", "高千穂神楽"]).length === 0,
        "似た名前の種類を見つける(「の」の有無・地名を含む別の書き方・全角半角)");
      const evJs = read("scripts/admin/events.js");
      ok(/list: "kagura-kinds"/.test(evJs) && /h\("datalist", \{ id: "kagura-kinds" \}/.test(evJs) && /!\(S\.kaguraKinds \|\| \[\]\)\.includes\(ev2\.kagura\) && !\(await confirmNewKind\(ev2\.kagura\)\)/.test(evJs) && evJs.indexOf("confirmNewKind(ev2.kagura)") < evJs.indexOf('call("/api/events/save"'),
        "掲載の画面: 神楽の種類はサイトにある種類から選べ、ない名前のときは、保存の前に新しい種類として載せるかを確かめる");
      const todoJs = read("scripts/admin/todo.js"), kJs = read("scripts/admin/kagura.js");
      ok(/id: "kagura", title: "神楽の解説の下書きを確かめる", n: kaguraDrafts\(\)\.length/.test(todoJs) && kJs.includes('"/api/kagura/publish"') && kJs.includes('"/api/kagura/redo"') && kJs.includes("ext(r.url, r.name)") && ["とは`", '"歴史"', '"特徴"', '"主な演目"', '"観賞のコツ"'].every((s) => kJs.includes(s)),
        "やること: 下書きを種類のページと同じ並びで読み、参考のページを開いて確かめ、「公開する」か「作り直しを頼む」を選ぶ");
    }

    // ---------- 開催の説明の下書き(申請から掲載した開催など。予定タスクが書き、運営者が確かめて公開する。2026-11-18 運営者の依頼) ----------
    {
      const E = await import("../scripts/admin/event-draft.mjs");
      const desc = "飯盛神社の秋の例大祭で、平戸神楽が奉納されます。テストのための説明で、四十字を超えるように書いています。出かける前に飯盛神社の案内をご確認ください。";
      const good = { description: desc, fee: "無料", end: "2026-10-18T21:00", reservationStatus: "not_required", refs: [{ name: "飯盛神社", url: "https://iimori.example.jp" }] };
      const v = (x) => E.validateEventDraft(x, { start: "2026-10-18T18:00" }).errors;
      ok(v(good).length === 0 && v({ description: desc, refs: good.refs }).length === 0, "説明の下書きの形: 説明と参考のページがあれば通る(料金・終了・予約の要否は、分かるときだけ)");
      ok(v({ ...good, description: "短い説明です。" }).some((e) => e.includes("40字以上")) && v({ ...good, description: desc.replace(/。$/, "") }).some((e) => e.includes("「。」")) && v({ ...good, description: desc + "詳しくは https://example.jp を見てください。" }).some((e) => e.includes("URL"))
        && v({ ...good, end: "2026-10-18T17:00" }).some((e) => e.includes("開始より後")) && v({ ...good, reservationStatus: "maybe" }).some((e) => e.includes("reservationStatus")) && v({ ...good, refs: [] }).some((e) => e.includes("refs")) && v({ ...good, venue: "別の会場" }).some((e) => e.includes("venue")),
      "説明の下書きの形: 40字以上・「。」で終える・URL を書かない・終了は開始より後・予約の要否は決まった値・参考のページ(https)。会場など、ほかの項目は下書きで変えない");
      { const evs1 = JSON.parse(read(join(ROOT, "data/events.json"))); evs1.push({ id: "auto-nodesc", name: "自動収集の開催", kagura: "平戸神楽", prefecture: "長崎県", city: "平戸市", start: "2026-12-06T10:00", description: "", auto: true, status: "published" }); writeFileSync(join(ROOT, "data/events.json"), JSON.stringify(evs1, null, 2)); }
      const st = (await req("/api/state")).json, g = st.eventGaps?.find((x) => x.id === "ev-hirado");
      ok(!!g && g.draft === null && g.url === "https://iimori.example.jp" && g.unknown.fee && g.unknown.end && g.unknown.reservationStatus && !st.eventGaps.some((x) => x.id === "ev-held") && st.eventGaps.some((x) => x.id === "auto-nodesc"),
        "説明のない掲載中の開催(申請・手で載せたもの、週次の自動収集のもの)と、「未確認」の項目(料金・終了・予約要否)を画面に渡す(保留は除く)", JSON.stringify(g));
      // 1回の予定タスクで書く分: 作り直し → これからの開催(近い順) → 終わった開催(新しい順)。5件まで
      const gp = (id, start, status) => ({ id, start, end: "", draft: status ? { status } : null });
      const batch = E.nextBatch([gp("past-old", "2026-09-01T10:00"), gp("up-late", "2026-12-20T10:00"), gp("past-new", "2026-11-01T10:00"), gp("drafted", "2026-11-30T10:00", "draft"), gp("up-soon", "2026-11-20T10:00"), gp("redo", "2026-08-01T10:00", "redo"), gp("up-mid", "2026-12-01T10:00")], "2026-11-18");
      ok(batch.map((x) => x.id).join() === "redo,up-soon,up-mid,up-late,past-new" && E.PER_RUN === 5, "予定タスクは1回に5件まで: 作り直し → これからの開催の近い順 → 終わった開催の新しい順(確かめ待ちは書き直さない)", batch.map((x) => x.id).join());
      const ecli = (...a) => execFileSync(process.execPath, [join(process.cwd(), "scripts/admin/event-draft.mjs"), ...a], { cwd: ROOT, encoding: "utf8" });
      ok(/^due: .*ev-hirado 飯盛くんち\(テスト\)/.test(ecli("due")) && JSON.parse(ecli("show")).some((x) => x.id === "ev-hirado" && x.unknown.fee && x.redoNote === null) && Array.isArray(JSON.parse(ecli("examples"))["ev-hirado"]),
        "予定タスク: 説明の下書きが要る開催・未確認の項目・書き方の手本(ほかの開催の説明)を読める");
      writeFileSync(join(ROOT, "evdraft-in.json"), JSON.stringify({ "ev-hirado": { ...good, note: "終了時刻は神社の案内で確かめた" }, "ev-held": good, "no-such": good, "auto-nodesc": { ...good, end: "2026-12-06T12:00" } }));
      let out = ""; try { ecli("put", "evdraft-in.json"); } catch (err) { out = err.stdout; }
      const ed = JSON.parse(read(join(ROOT, ".admin/event-drafts.json")));
      ok(/下書きに入れました: ev-hirado/.test(out) && /下書きに入れました: auto-nodesc/.test(out) && /入れませんでした: ev-held/.test(out) && /入れませんでした: no-such/.test(out) && ed["ev-hirado"].status === "draft" && ed["auto-nodesc"].status === "draft" && ed["ev-hirado"].note.includes("神社") && !("note" in ed["ev-hirado"].draft)
        && !JSON.parse(read(join(ROOT, "data/events.json"))).find((x) => x.id === "ev-hirado").description,
        "予定タスクの下書きは .admin/ にだけ入る(保留・ない開催は入れず、理由を出す。events.json は変えない)", out);
      ok(!ecli("due").includes("ev-hirado"), "確かめ待ちの下書きがあれば、予定タスクは作り直さない");
      ok((await req("/api/event-draft/redo", { body: { id: "ev-hirado", note: "開演時刻も入れてほしい" } })).json.state.eventGaps.find((x) => x.id === "ev-hirado").draft.status === "redo" && ecli("due").includes("ev-hirado 飯盛くんち(テスト)(作り直し)") && JSON.parse(ecli("show")).find((x) => x.id === "ev-hirado").redoNote === "開演時刻も入れてほしい",
        "「作り直しを頼む」: 直してほしい点が、次の予定タスクに渡る");
      writeFileSync(join(ROOT, "evdraft-in.json"), JSON.stringify({ "ev-hirado": good }));
      ecli("put", "evdraft-in.json");
      ok(JSON.parse(read(join(ROOT, ".admin/event-drafts.json")))["ev-hirado"].prevRedoNote === "開演時刻も入れてほしい", "作り直した下書きには、頼んだ点を残す");
      // すでに入っている項目は、下書きで変えない
      const evs2 = JSON.parse(read(join(ROOT, "data/events.json")));
      evs2.push({ id: "ev-feeset", name: "料金のある開催", kagura: "平戸神楽", prefecture: "長崎県", city: "平戸市", start: "2026-12-05T10:00", fee: "500円", url: "https://x.example.jp", status: "published" });
      writeFileSync(join(ROOT, "data/events.json"), JSON.stringify(evs2, null, 2));
      writeFileSync(join(ROOT, "evdraft-in.json"), JSON.stringify({ "ev-feeset": { ...good, end: "2026-12-05T12:00" } }));
      out = ""; try { ecli("put", "evdraft-in.json"); } catch (err) { out = err.stdout; }
      ok(/入れませんでした: ev-feeset[\s\S]*「fee」は、もう入っている/.test(out), "すでに入っている項目(料金など)は、下書きで変えない", out);
      // 公開: ほかの開催の保存と同じ確認に通らなければ、元に戻して下書きに残す
      const evBefore = read(join(ROOT, "data/events.json"));
      pubNext.v = { ok: false, step: "build", log: "build\n✗ 開催の説明" };
      let r = await req("/api/event-draft/publish", { body: { id: "ev-hirado" } });
      ok(r.status === 200 && published.at(-1) === "data(admin): 開催の説明: 飯盛くんち(テスト)" && publishOpts.at(-1)?.check !== "full" && read(join(ROOT, "data/events.json")) === evBefore && r.json.state.eventGaps.find((x) => x.id === "ev-hirado").draft.lastError.includes("✗ 開催の説明"),
        "公開は、ほかの開催の保存と同じ確認を通す。通らなければ events.json を元に戻し、理由をつけて下書きに残す", JSON.stringify(publishOpts.at(-1)));
      pubNext.v = null;
      r = await req("/api/event-draft/publish", { body: { id: "ev-hirado" } });
      const after = JSON.parse(read(join(ROOT, "data/events.json"))).find((x) => x.id === "ev-hirado"), keys = Object.keys(after);
      ok(r.status === 200 && r.json.publish.ok && after.description === desc && after.fee === "無料" && after.end === "2026-10-18T21:00" && after.reservationStatus === "not_required"
        && keys.indexOf("end") < keys.indexOf("fee") && keys.indexOf("fee") < keys.indexOf("description") && keys.indexOf("description") < keys.indexOf("status")
        && !r.json.state.eventGaps.some((x) => x.id === "ev-hirado") && !JSON.parse(read(join(ROOT, ".admin/event-drafts.json")))["ev-hirado"],
        "通れば、説明と未確認だった項目を開催に入れ(項目の並びは保存と同じ)、サイトに送り、下書きから消す", JSON.stringify(after));
      ok((await req("/api/event-draft/publish", { body: { id: "ev-hirado" } })).status === 400 && (await req("/api/event-draft/redo", { body: { id: "no-such" } })).status === 404, "確かめ待ちの下書きがない開催は、公開も作り直しもできない");
      const todoJs = read("scripts/admin/todo.js"), eJs = read("scripts/admin/evdraft.js"), evJs = read("scripts/admin/events.js");
      ok(/id: "evdraft", title: "開催の説明の下書きを確かめる", n: eventDrafts\(\)\.length/.test(todoJs) && eJs.includes('"/api/event-draft/publish"') && eJs.includes('"/api/event-draft/redo"') && eJs.includes("ext(r.url, r.name)") && eJs.includes("未確認だった項目に入れるもの")
        && /空のまま掲載すると、毎朝の予定タスクが/.test(evJs),
        "やること: 説明の下書きと、未確認の項目に入れるものを読み、参考のページを開いて確かめ、「公開する」か「作り直しを頼む」を選ぶ(掲載の画面の説明の欄にも、空なら下書きが届くと書く)");
    }
    // まとめて送る(2026-12-21 運営者の決定): 保存はすぐ返し、最後の操作から少したったら、たまった分を1回で送る
    {
      const sent = [], geo = { n: 0 };
      const B = await startAdmin({ root: ROOT, port: 0, publishDelayMs: 400, refreshHours: 0, writeSnapshots: false, codeDirs: [CODE], today: () => "2026-10-10",
        geocode: async () => { geo.n++; return "OK  stub"; }, publisher: async (root, msg) => { sent.push(msg); await new Promise((r) => setTimeout(r, 50)); return { ok: true, commit: "def5678" }; },
        pending: async () => ({ uncommitted: false, unpushed: 0 }), commitIds: async () => [], repoUrl: async () => "", reviewIssues: async () => [], tasks: () => ({ found: false, tasks: [] }),
        autoChanged: async () => false, sync: async () => ({ ok: true, text: "最新です" }), runs: async () => [], siteCheck: async () => null });
      const bport = new URL(B.url).port;
      const breq = async (path, body) => { const r = await fetch(`http://127.0.0.1:${bport}${path}`, { method: body ? "POST" : "GET", headers: { "x-admin-token": B.token, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
      try {
        const evs = JSON.parse(read(join(ROOT, "data/events.json"))), pubd = evs.filter((e) => e.status === "published").slice(0, 2);
        const t0 = Date.now();
        const r1 = await breq("/api/events/status", { id: pubd[0].id, status: "withdrawn" });
        const r2 = await breq("/api/events/status", { id: pubd[1].id, status: "withdrawn" });
        ok(r1.status === 200 && r1.json.publish?.queued && r2.json.publish?.count === 2 && sent.length === 0 && Date.now() - t0 < 2000 && JSON.parse(read(join(ROOT, "data/events.json"))).find((e) => e.id === pubd[0].id).status === "withdrawn",
          "まとめて送る: 保存はすぐ返り(公開を待たない)、送るのは後で", JSON.stringify(r2.json?.publish));
        ok(r2.json.state.publishQueue.count === 2 && r2.json.state.publishQueue.dueAt && !r2.json.state.publishQueue.running, "まとめて送る: 送る予定の件数と時刻を、画面に渡す");
        await new Promise((r) => setTimeout(r, 900));
        const st = (await breq("/api/state")).json.publishQueue;
        ok(sent.length === 1 && /^data\(admin\): 2件の変更\n\n- 取り下げ: /.test(sent[0]) && st.count === 0 && st.last?.ok && st.last.count === 2,
          "まとめて送る: 最後の操作から決めた時間がたったら、たまった分を1回のコミットで送る", JSON.stringify({ sent, st }));
        await breq("/api/events/status", { id: pubd[0].id, status: "published" });
        const now1 = await breq("/api/publish", {});
        ok(sent.length === 2 && sent[1] === `data(admin): 再掲載: ${pubd[0].name}` && now1.json.publish?.ok && now1.json.state.publishQueue.count === 0, "まとめて送る: 「いますぐ送る」で、待たずに送る", sent.join(" / "));
        await new Promise((r) => setTimeout(r, 600));
        ok(sent.length === 2, "まとめて送る: いますぐ送ったものは、時間がたっても、もう一度は送らない");
      } finally { B.server.close(); }
      const appJs = read("scripts/admin/app.js");
      ok(appJs.includes('"いますぐ送る"') && appJs.includes("function pollPublish(Q)") && read("scripts/admin/events.js").includes("if (p?.queued) return toast("), "画面: まとめて送る予定の件数・時刻と「いますぐ送る」を上に出し、送り終えたら知らせる");
    }
  } finally {
    server.close();
    rmSync(ROOT, { recursive: true, force: true });
  }

  if (QUICK) section("(速いテストでは省略。npm test で確かめる) 管理者用ページ: 保存と同時の公開(コミットと push)");
  else {
  section("管理者用ページ: 保存と同時の公開(コミットと push)");
  // 本物の GitHub の代わりに、PC の中に、送り先のリポジトリを作って確かめる
  const T = mkdtempSync(join(tmpdir(), "kagura-pub-"));
  const git = findGit();
  const g = (cwd, ...a) => execFileSync(git, a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
  const clone = (name) => { g(T, "clone", "-q", "-c", "core.autocrlf=false", "remote.git", name); const d = join(T, name); g(d, "config", "user.email", "t@example.invalid"); g(d, "config", "user.name", "t"); return d; };
  try {
    g(T, "-c", "init.defaultBranch=main", "init", "-q", "--bare", "remote.git");
    const A = clone("a");
    mkdirSync(join(A, "data")); writeFileSync(join(A, "data/events.json"), '[\n  {"id":"x","status":"published"}\n]');
    g(A, "add", "."); g(A, "commit", "-q", "-m", "init"); g(A, "push", "-q", "-u", "origin", "HEAD:main");
    const B = clone("b");
    writeFileSync(join(B, "README.md"), "週次の自動収集の代わり"); g(B, "add", "README.md"); g(B, "commit", "-q", "-m", "auto"); g(B, "push", "-q");
    writeFileSync(join(A, "data/events.json"), '[\n  {"id":"x","status":"withdrawn"}\n]');
    writeFileSync(join(A, "notes.txt"), "作業中");
    ok((await pendingChanges(A, git)).uncommitted === true, "保存したが、まだ送っていない変更を見つける");
    let p = await publish(A, "data(admin): 取り下げ: X", { git, check: false });
    const remoteLog = g(T, "--git-dir=remote.git", "log", "--format=%s", "main");
    ok(p.ok && remoteLog.split("\n")[0] === "data(admin): 取り下げ: X" && remoteLog.includes("auto"), "GitHub 側が先に進んでいても、取り込んでから送る", JSON.stringify(p));
    ok(g(A, "status", "--porcelain").includes("notes.txt") && !g(T, "--git-dir=remote.git", "show", "--stat", "--format=", "main").includes("notes.txt"), "開催データ以外の、作業中のファイルは、送らない");
    const pc = await pendingChanges(A, git);
    ok(!pc.uncommitted && pc.unpushed === 0, "送ったあとは、反映していない変更が残らない", JSON.stringify(pc));
    // 同じ行を、GitHub 側と、この PC で別々に変えた場合
    g(B, "pull", "-q"); writeFileSync(join(B, "data/events.json"), '[\n  {"id":"x","status":"pending"}\n]'); g(B, "commit", "-q", "-am", "other"); g(B, "push", "-q");
    writeFileSync(join(A, "data/events.json"), '[\n  {"id":"x","status":"published"}\n]');
    p = await publish(A, "data(admin): 再掲載: X", { git, check: false });
    ok(!p.ok && p.step === "push" && /重なりました/.test(p.log) && !existsSync(join(A, ".git/rebase-merge")) && !existsSync(join(A, ".git/rebase-apply")), "内容が重なったときは、送らずに知らせ、取り込みの途中の状態を残さない", p.log?.slice(0, 120));
    ok((await pendingChanges(A, git)).unpushed === 1, "送れなかったコミットは、PC に残り、「もう一度公開する」の対象になる");
    writeFileSync(join(A, "code.mjs"), "// 作業"); g(A, "add", "code.mjs"); g(A, "commit", "-q", "-m", "code");
    ok((await pendingChanges(A, git)).unpushed === 1, "開催データを変えていないコミット(コードの変更)は、反映していない変更に数えない");
    p = await publish(A, "x", { git, check: true });
    ok(!p.ok && p.step === "build", "サイトを作れないときは、送らない");
    // サイトは作れても、開催データのテスト(GitHub の公開処理で走る npm test の一部)が落ちるなら、送らない
    mkdirSync(join(A, "scripts")); writeFileSync(join(A, "scripts/build.mjs"), "");
    mkdirSync(join(A, "tests")); writeFileSync(join(A, "tests/social-evidence.mjs"), "console.error('保留の判断と合わない'); process.exit(1);");
    const before = g(A, "rev-parse", "HEAD");
    p = await publish(A, "x", { git, check: true });
    ok(!p.ok && p.step === "test" && p.log.includes("tests/social-evidence.mjs") && p.log.includes("保留の判断と合わない") && g(A, "rev-parse", "HEAD") === before, "開催データのテストが落ちるときは、コミットも送信もせず、どのテストかを知らせる", JSON.stringify(p));
    // 掲載中の開催に地図の位置がないと、GitHub の公開処理(tests/extra.mjs)で落ちて、サイト全体の公開が止まる。送る前に止める
    writeFileSync(join(A, "tests/social-evidence.mjs"), "");
    writeFileSync(join(A, "data/events.json"), '[\n  {"id":"ev-20261018","name":"飯盛くんち","status":"published","prefecture":"長崎県","city":"佐世保市相浦町2343"},\n  {"id":"y","status":"withdrawn"}\n]');
    p = await publish(A, "x", { git, check: true });
    ok(!p.ok && p.step === "geo" && p.log.includes("ev-20261018") && !p.log.includes("y ") && g(A, "rev-parse", "HEAD") === before, "地図の位置がない掲載中の開催があるときは、コミットも送信もせず、どの開催かを知らせる", JSON.stringify(p));
    ok(read("scripts/admin/events.js").includes('geo: "地図の位置が見つからない開催があります'), "画面では、位置がないときの直し方(番地は住所の欄へ)を知らせる");
    // 神楽の解説の公開(check: "full"): 全部のテスト(npm test と同じ)に通らなければ送らない
    writeFileSync(join(A, "tests/full.mjs"), "console.log('■ SEO'); console.log('  ✗ /kagura/x.html: 説明文の長さ'); process.exit(1);");
    p = await publish(A, "x", { git, check: "full", fullTests: ["tests/full.mjs"] });
    ok(!p.ok && p.step === "test" && p.log.includes("説明文の長さ") && g(A, "rev-parse", "HEAD") === before, "神楽の解説の公開は、全部のテストを通し、落ちたらコミットも送信もせず、落ちた項目を知らせる", JSON.stringify(p));
    ok((await import("../scripts/admin/publish.mjs")).FULL_TESTS.join() === "tests/all.mjs" && read("scripts/admin/publish.mjs").includes('"data/kagura-info.json"'), "全部のテストは npm test と同じ。神楽の解説(kagura-info.json)も、管理者用ページから送るデータに入る");
    ok(JSON.parse(read("package.json")).scripts["test:data"] === DATA_TESTS.map((t) => `node ${t}`).join(" && ") && JSON.parse(read("package.json")).scripts.test === "node tests/all.mjs" && read("tests/all.mjs").includes("DATA_TESTS"), "管理者用ページの確認と、npm test の開催データのテスト(test:data)は、同じもの");
  } finally { rmSync(T, { recursive: true, force: true }); }

  section("位置の取得: 市区町村に番地まで入った申請でも、全角・半角の違いで外さない");
  {
    // 国土地理院の結果は数字が全角。記録(geocache)に入れておき、通信せずに確かめる
    const G = mkdtempSync(join(tmpdir(), "kagura-geo-"));
    try {
      mkdirSync(join(G, "data"));
      writeFileSync(join(G, "data/events.json"), JSON.stringify([{ id: "ev-20261018", status: "published", prefecture: "長崎県", city: "佐世保市相浦町2343", venue: "飯盛神社拝殿" }]));
      writeFileSync(join(G, "data/geocache.json"), JSON.stringify({ "長崎県佐世保市相浦町2343飯盛神社拝殿": { lng: 129.665894, lat: 33.196747, title: "長崎県佐世保市相浦町２３４３番地" } }));
      const out = execFileSync(process.execPath, [join(process.cwd(), "scripts/geocode.mjs")], { cwd: G, encoding: "utf8", env: { ...process.env, GEOCODE_FILES: "data/events.json" } });
      const e = JSON.parse(readFileSync(join(G, "data/events.json"), "utf8"))[0];
      ok(e.lat === 33.19675 && e.lng === 129.66589 && !e.geoPrecision, "結果の住所の全角の番地と、申請の半角の番地を同じものとして、番地の精度で位置を付ける", out);
    } finally { rmSync(G, { recursive: true, force: true }); }
  }

  section("管理者用ページ: 定期の更新(GitHub の最新の取り込み)");
  {
    const { syncMain } = await import("../scripts/admin/publish.mjs");
    const W = mkdtempSync(join(tmpdir(), "kagura-sync-"));
    const git = findGit();
    const g = (cwd, ...a) => execFileSync(git, a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } }).trim();
    try {
      g(W, "-c", "init.defaultBranch=main", "init", "-q", "--bare", "remote.git");
      g(W, "clone", "-q", "remote.git", "home");
      const H = join(W, "home");
      g(H, "config", "user.email", "t@example.invalid"); g(H, "config", "user.name", "t");
      writeFileSync(join(H, "README.md"), "a\n"); writeFileSync(join(H, ".gitignore"), ".admin/\nnode_modules/\n");
      g(H, "add", "."); g(H, "commit", "-q", "-m", "init"); g(H, "push", "-q", "-u", "origin", "HEAD:main");
      writeFileSync(join(H, "作業中.txt"), "いつものフォルダの作業中のファイル");
      // 定期の更新: GitHub の最新を、いつものフォルダに取り込む
      g(W, "clone", "-q", "remote.git", "other"); const O = join(W, "other");
      g(O, "config", "user.email", "t@example.invalid"); g(O, "config", "user.name", "t");
      writeFileSync(join(O, "週次.txt"), "x"); g(O, "add", "."); g(O, "commit", "-q", "-m", "auto"); g(O, "push", "-q");
      const s = await syncMain(H, git);
      ok(s.ok && s.pulled === 1 && existsSync(join(H, "週次.txt")) && existsSync(join(H, "作業中.txt")), "定期の更新で、GitHub 側の新しいコミットを取り込む(作業中のファイルはそのまま)", JSON.stringify(s));
      ok((await syncMain(H, git)).text === "最新です", "新しいものがなければ「最新です」");
    } finally {
      rmSync(W, { recursive: true, force: true });
    }
  }

  } // 速いテストでは省略、ここまで

  section("管理者用ページ: 概要(運営の状況)の集計");
  {
    const days = { "2026-10-26": { sessions: 10, gscClicks: 5, gscImpr: 100, gscPos: 4 }, "2026-10-27": { sessions: 20, gscClicks: 5, gscImpr: 300, gscPos: 8 }, "2026-11-02": { sessions: 7 } };
    const w = weekBuckets(days, "2026-11-04", 6);
    ok(w.length === 2 && w[0].from === "2026-10-26" && w[0].sessions === 30 && w[0].gaDays === 2 && w[0].clicks === 10 && w[0].pos === 7 && w[1].to === "2026-11-04" && w[1].gscDays === 0 && w[1].clicks === null,
      "週ごと: 月曜はじまり。計測前の空の週は出さない。値のない日は数えず(0 にしない)、掲載順位は表示回数で重み付け", JSON.stringify(w));
    const rw = recentWindows(days, "gsc");
    ok(rw.cur.to === "2026-10-27" && rw.cur.gscDays === 2 && recentWindows(days, "sessions").cur.to === "2026-11-02" && recentWindows({}, "gsc") === null, "直近7日: 指標ごとに、値のある最後の日で区切る(検索は数日遅れて確定するため)");
    const p = (v) => pace(v, 31000, "2026-12", "2026-12-10")?.state;
    ok(p(12000) === "ahead" && p(10000) === "on" && p(5000) === "behind" && pace(null, 100, "2026-12", "2026-12-10") === null && pace(5, null, "2026-12", "2026-12-10") === null && pace(50, 100, "2026-11", "2026-12-10").frac === 1,
      "月の途中のペース: 目標を経過日数で按分して比べる。実績・目標がなければ判定しない。過ぎた月は月全体で");
    const rv = revenueOf({ months: { "2026-11": { revenueVc: 300 } } }, { "2026-11": { rakuten: 0, adsense: null } }, "2026-11");
    ok(rv.value === 300 && rv.missing.join() === "AdSense,協賛・有料プラン" && revenueOf(null, {}, "2026-12").value === null, "売上: 入力済みの分だけ足し、未入力を名前で返す(何もなければ「—」。0 にしない)");
    const da = deriveActuals({ kpi: { updated: "2026-11-09", months: { "2026-11": { sessions: 999 } } } }, { days, vcMonths: { "2026-10": { orders: 2, pendingYen: 100, approvedYen: 50, billedYen: 0, rejectedYen: 900 } } });
    ok(da.months["2026-11"].sessions === 999 && da.months["2026-10"].sessions === 30 && da.months["2026-10"].revenueVc === 150 && da.months["2026-10"].conversionsVc === 2,
      "実績: 週次の分析の値を優先し、日ごとの記録から出せる分(月のセッション・バリューコマースの見込み)を足す。否認の報酬は含めない");
    const plan = { goal: { title: "売上 月10万円", monthlyRevenueYen: 100000, targetMonth: "2027-03", setAt: "2026-11-07" }, kpis: [{ id: "revenue", targets: { "2026-12": 15000, "2027-03": 100000 } }, { id: "pitches", name: "提案", unit: "件", status: "adopted", targets: { "2026-12": 15 } }], monetization: [], manual: { "2026-12": { pitches: 7 } } };
    const R = revenueSection(plan, null, "2026-12-15");
    ok(R.months[0].month === "2026-10" && R.months.at(-1).month === "2027-03" && R.months.find((m) => m.month === "2027-01").future && R.goal.monthsLeft === 3 && R.leading[0].pace.state === "on" && R.now.target === 15000,
      "売上の推移: 目標を決めた前の月から、目標の月まで。先の月は目標だけ。先行指標にもペースを付ける", JSON.stringify(R.leading[0]));
    const NOW = Date.parse("2026-11-08T03:00:00Z");
    const run = (o) => ({ workflowName: "w", status: "completed", conclusion: "success", createdAt: "2026-11-08T00:00:00Z", url: "u", ...o });
    ok(workflowSignal([run()], "w", 30, NOW).state === "ok" && workflowSignal([run({ conclusion: "failure" }), run({ createdAt: "2026-11-07T00:00:00Z" })], "w", 30, NOW).state === "stop"
      && workflowSignal([run({ createdAt: "2026-11-01T00:00:00Z" })], "w", 30, NOW).state === "warn" && workflowSignal({ error: "gh が見つかりません" }, "w", 30, NOW).state === "unknown"
      && workflowSignal([run({ status: "in_progress", conclusion: "" }), run({ createdAt: "2026-11-07T20:00:00Z" })], "w", 30, NOW).state === "ok",
      "GitHub の実行の信号: 成功=正常 / 最新が失敗=停止 / 予定の間隔を過ぎた=注意 / 読めない=不明 / 実行中は前回の成功で判断");
    const nl = parseNoteLog("- 2026-11-06 / テーマ1 / A / https://note.com/x/n/1\n- 2026-11-08 / ログイン切れ / 投稿なし / 入力せず終了\n");
    const nl2 = parseNoteLog("- 2026-11-06 / ログイン切れ / 投稿なし\r\n- 2026-11-07 / テーマ2 / B / https://note.com/x/n/2\r\n");
    ok(nl.lastPost === "2026-11-06" && nl.problem?.date === "2026-11-08" && nl2.lastPost === "2026-11-07" && nl2.lastPostTitle === "B" && nl2.problem === null, "Note: 最後の投稿日と、その後に止まった記録(ログイン切れなど)を読む。投稿できたら、前の止まった記録は消す");
    const ev = (id, start, o = {}) => ({ id, name: id, prefecture: "島根県", start, status: "published", checked: "2026-11-01", lat: 1, lng: 1, ...o });
    const Lg = listingSection({ events: [ev("a", "2026-11-09T18:00"), ev("b", "2026-11-20T18:00", { checked: "2026-08-01", lat: null }), ev("c", "2026-11-01T18:00"), ev("d", "2026-11-10T18:00", { status: "pending" }), ev("e", "2026-11-11T00:00", { timeUnknown: true })],
      regular: [{}, { until: "2026-11-07" }, { until: "2026-11-08" }], today: "2026-11-08", now: "2026-11-08T12:00" });
    ok(Lg.upcoming === 3 && Lg.next7 === 2 && Lg.pending === 1 && Lg.stale === 1 && Lg.noGeo === 1 && Lg.timeUnknown14 === 1 && Lg.regular === 2 && Lg.annual === 0 && Lg.weeks[0].from === "2026-11-02" && Lg.weeks[1].count === 2 && Lg.regions.find((r) => r.name === "中国").count === 3,
      "掲載: 終わった開催と保留は数えず、7日・30日以内、確認日が古い・位置なし・時刻未定、週ごと・地方ごとを数える。定期公演は、期間が終わったものを数えない(サイトと同じ)", JSON.stringify({ ...Lg, weeks: Lg.weeks.map((x) => x.count), regions: undefined }));
    ok(isEnded(ev("x", "2026-11-08T08:00"), "2026-11-08", "2026-11-08T12:00") && !isEnded(ev("y", "2026-11-08T10:00"), "2026-11-08", "2026-11-08T12:00"), "終了の判定は、サイトと同じ(終了時刻がなければ開始から3時間)");
    const O = opsSection({ runs: [run({ workflowName: "build-and-deploy" })], site: { ok: false, status: 503, at: "x" }, state: { updated: "2026-11-07", snapshot: { health: { successDays7: 7 } } }, series: { days: {} }, tasks: { found: true, tasks: [] }, refresh: { hours: 3 }, pending: null, noteLog: parseNoteLog(""), socialPosted: [], collect: null, expiring: [{ days: -1 }], today: "2026-11-08", nowMs: NOW });
    ok(O.worst === "stop" && O.signals.find((x) => x.id === "site").state === "stop" && O.signals.find((x) => x.id === "ads").state === "warn" && O.signals.find((x) => x.id === "collect").state === "unknown" && O.counts.stop === 1,
      "運営の信号: サイトが開けない=停止、期限切れの広告=注意、記録がない=不明。いちばん悪い状態を、概要の上に出す", JSON.stringify(O.counts));
    const js = adminJs();
    ok(js.includes('"/api/overview"') && js.includes("表で見る") && /role: "img", "aria-label"/.test(js) && js.includes("onfocus: (e) => showTip"), "画面: グラフは、表でも見られ、キーボードでも値が出る(色だけに頼らない)");
    ok(js.includes('["proposed", "検討中"') && js.includes('["declined", "見送り(却下)"') && js.includes('"aria-pressed": String(st === cur)') && js.includes('statusGroups("monSt"') && js.includes('statusGroups("kpiSt"'),
      "目標・収益: 収益化の案と KPI は、検討中・採用・実施済み・見送りを件数つきで切り替えて見る(一覧に混ぜない)");
    ok(js.includes('SIG = { stop: ["■", "停止"], warn: ["▲", "注意"], unknown: ["?", "不明"], ok: ["●", "正常"] }'), "画面: 信号は、色に加えて形と文字で示す");
  }

  section("管理者用ページ: デスクトップのショートカット");
  const { pngToIco } = await import("../scripts/admin/shortcut.mjs");
  const png = readFileSync("assets/favicon-48.png"), ico = pngToIco(png);
  ok(ico.readUInt16LE(2) === 1 && ico.readUInt16LE(4) === 1 && ico[6] === 48 && ico.readUInt32LE(14) === png.length && ico.subarray(22).equals(png), "アイコン(ICO)は、サイトのシンボルの画像を、正しい形で包む");
  const cmd = read("scripts/admin/start.cmd");
  ok(/\r\n/.test(cmd) && !/[^\r]\n/.test(cmd) && cmd.includes('cd /d "%~dp0..\\.."') && cmd.includes("node scripts\\admin\\server.mjs"), "起動用のファイルは、Windows の改行で、リポジトリの場所から起動する");
  ok(read("scripts/admin/server.mjs").includes('t.includes("管理者用ページ")') && read("scripts/admin/server.mjs").includes('root: join(HERE, "..", "..")'), "起動済みなら画面だけ開き、どこから起動しても、リポジトリのデータを使う");

  section("管理者用ページ: 公開しないもの");
  const gi = read(".gitignore");
  ok(/^\.admin\/$/m.test(gi) && /^admin\.local\.json$/m.test(gi), "受信した記録(.admin/)と、Gmail の設定(admin.local.json)は、Git に入れない");
  const js = adminJs();
  ok(!/innerHTML|insertAdjacentHTML|outerHTML|document\.write/.test(js), "画面: メールの内容を HTML として扱わない(文字として表示)");
  ok(js.includes("https://mail.google.com/mail/?${q}`, \"_blank\", \"noopener,noreferrer\")"), "返信: Gmail の作成画面を、元の画面と切り離して開く");
  // CSP(style-src 'self')が止めるのは、HTML に書いた style 属性。スクリプトからの1項目ずつの指定(el.style.width = …)は止められない
  ok(!/\bstyle:|setAttribute\(\s*["']style|\.style\s*=|cssText/.test(js) && (js.match(/\.style\.\w+\s*=/g) ?? []).every((x) => /\.style\.(width|left|top)\s*=/.test(x)), "画面: 埋め込みの style 属性を使わない(CSP で止められるため、クラスで指定する。グラフの棒の長さと、説明の位置だけは、スクリプトから1項目ずつ指定する)");
  ok(read("scripts/admin/publish.mjs").includes("\"data/rejected.json\"") && /^analytics\/$/m.test(gi), "送るのは開催データと却下の記録まで。検索・アクセスの分析(analytics/)は Git に入れない");
  ok(read("scripts/admin/app.html").includes('data-tab="todo"') && js.includes('todo: ["やること", todoView]') && js.includes("/api/events/reject") && js.includes("approve: !!opts.approve") && js.includes('"/api/proposals/update"'), "画面: 「やること」から、保留の掲載・却下と、改善案の見送りができる");
  // 画面の作り(メニュー・確認の画面・ファイルの分け方)
  const html = read("scripts/admin/app.html");
  ok(["todo", "events", "inbox", "sales", "goal", "numbers", "status", "settings"].every((t) => html.includes(`href="#/${t}" data-tab="${t}"`) && js.includes(`${t}: ["`)) && html.includes('<script type="module" src="/app.js">'),
    "画面: メニューは8つ(やること・開催・受信箱・営業・目標・収益・数字・動いているか・設定)。最初に開くのは「やること」");
  const imports = [...js.matchAll(/from "\.\/([a-z]+\.js)"/g)].map((m) => m[1]);
  ok(imports.length > 10 && imports.every((f) => ADMIN_JS.includes(f)) && ADMIN_JS.every((f) => f === "app.js" || imports.includes(f)), "画面: 分けたファイルは、どれも読み込まれ、ないファイルを読み込まない", [...new Set(imports)].join());
  ok(!/\b(confirm|prompt|alert)\(/.test(js) && js.includes("export const confirmBox") && js.includes('["noundo", "週次の自動収集でも、取り直さなくなります') && js.includes('["undo", "「開催」の「取り下げ」の一覧から、「再掲載」で戻せます。"]'),
    "画面: 掲載・却下・取り下げなどは、ブラウザ標準の確認ではなく、専用の確認の画面で「サイトに出るか・戻せるか」を示す");
  ok(js.includes("undoToast(") && js.includes('label: "元に戻す"') && js.includes("{ bad: true, keep: true }"), "画面: 見送り・済みには「元に戻す」が付き、公開に失敗した知らせは、閉じるまで消えない");
  ok(js.includes("週次の振り返りの Claude の項目(") && js.includes("body: () => [reviewCard, d.openAdv.map("), "画面: 週次の振り返りの Claude の項目は、「Claude に頼む」のいちばん上に、頼む文つきで出る");
  ok(js.includes("dlg.oncancel = dlg.onclose = () => finish(null)") && js.includes("finish(Object.fromEntries("), "画面: 確認の画面の結果は、押したときにその場で返す(画面が隠れていても、止まらない)");
  const css = read("scripts/admin/app.css");
  ok(css.includes("@media(prefers-color-scheme:dark)") && css.includes(":focus-visible{outline:3px solid var(--ac)") && css.includes(".tabbar{display:grid") && css.includes("prefers-reduced-motion"), "見た目: 明暗の両方・キーボードの枠・スマホの下のメニュー・動きを減らす設定に対応する");
  ok(!existsSync("dist-test/admin") && !read("scripts/build.mjs").includes("scripts/admin"), "管理者用ページは、公開サイトには含めない");

  section("管理者用ページ: 写しの書き出し(Muse が Drive で読む)");
  {
    const st = { gmailUser: "me@example.com", gmail: { user: "me@example.com", appPassword: "APP-PW" }, valuecommerce: { clientKey: "CK" }, apiKey: "K", token: "T",
      inbox: [{ id: "a", kind: "contact", status: "new", received: "2026-12-16T01:00:00Z", sender: "山田花子", email: "hanako@example.net", topic: "協賛", message: "見積もり|を\nください", memo: "" }],
      inboxStatus: { new: "未対応" }, events: [], pipeline: { leads: [{ name: "テスト旅館", stage: "sent", email: "inn@example.jp", phone: "000-0000" }], stages: { sent: "送信済み" }, billingReady: true,
        billing: { issuerName: "編集部", bankName: "テスト銀行", branchName: "本店", accountType: "普通", accountNumber: "1234567", accountHolder: "テスト タロウ" } } };
    const all = JSON.stringify(snapshotData({ state: st, generatedAt: "2026-12-17T22:00:00Z" }));
    ok(!/APP-PW|"CK"|"K"|"T"/.test(all) && all.includes("me@example.com"), "写し: パスワード・キー・トークンは値ごと外す(メールアドレスなどは残す)");
    ok(all.includes("1234567") && all.includes("hanako@example.net") && all.includes("inn@example.jp"), "写し: 口座・問い合わせの人・営業の相手の連絡先は、そのまま写す(2026-12-17 のオーナーの決定)");
    const noBank = snapshotData({ state: st, generatedAt: "2026-12-17T22:00:00Z", includeBank: false });
    ok(!JSON.stringify(noBank).includes("1234567") && noBank.state.pipeline.billing.issuerName === "編集部" && /設定済み/.test(noBank.state.pipeline.billing.bankAccount) && st.pipeline.billing.accountNumber === "1234567",
      "写し: 口座を外す設定では、口座の中身だけ外して「設定済み」と書く(元のデータは変えない)");
    const md = snapshotMarkdown(snapshotData({ state: st, generatedAt: "2026-12-17T22:00:00Z" }));
    ok(md.includes("2026-12-18 07:00") && md.includes("| 2026-12-16 10:00 | 問い合わせ | 未対応 | 山田花子 | hanako@example.net | 協賛 | 見積もり／を ください |") && md.includes("テスト銀行 本店 普通 1234567"),
      "写し: 人が読む版は、日本時間で書き、表を壊す文字(| と改行)を置き換える", md.split("\n").find((l) => l.includes("山田")));
    const root = mkdtempSync(join(tmpdir(), "km-snap-"));
    mkdirSync(join(root, SNAPSHOT_DIR, "daily"), { recursive: true });
    writeFileSync(join(root, SNAPSHOT_DIR, "daily", "2026-10-01.md"), "old");
    writeFileSync(join(root, SNAPSHOT_DIR, "daily", "2026-12-01.md"), "keep");
    const w = writeSnapshot(root, { state: st, generatedAt: "2026-12-17T22:00:00Z" });
    const daily = readdirSync(join(root, SNAPSHOT_DIR, "daily")).sort();
    ok(w.day === "2026-12-18" && existsSync(join(root, SNAPSHOT_DIR, "latest.md")) && existsSync(join(root, SNAPSHOT_DIR, "latest.json")) && daily.join() === "2026-12-01.md,2026-12-18.md",
      "写し: latest.md・latest.json と日ごとの控えを書き、45日より古い控えは消す", daily.join());
    const leak = { ...st, inbox: [{ ...st.inbox[0], memo: "合言葉は LONG-SECRET-1 です" }] };
    writeSnapshot(root, { state: leak, generatedAt: "2026-12-17T22:00:00Z" }, { secrets: secretValues({ gmail: { appPassword: "LONG-SECRET-1" }, refreshHours: 3 }) });
    const out = read(join(root, SNAPSHOT_DIR, "latest.md")) + read(join(root, SNAPSHOT_DIR, "latest.json"));
    ok(!out.includes("LONG-SECRET-1") && out.includes("合言葉は (秘密のため外しました) です"), "写し: 設定の秘密の値が、メモなどの本文に紛れていても消す");
    rmSync(root, { recursive: true, force: true });
    ok(read(".gitignore").split(/\r?\n/).includes("analytics/") && SNAPSHOT_DIR.startsWith("analytics"), "写し: 置き場所は analytics/ の中(GitHub には送らない)");
    const ps = installScript("C:\\km", { node: "C:\\node.exe" });
    const chk = spawnSync(process.execPath, ["scripts/admin/snapshot.mjs", "--check"], { encoding: "utf8", timeout: 20000 });
    ok(chk.status === 0 && chk.stdout.trim() === "OK", "写し: コマンドで動かしたとき、server.mjs と互いに待ち合って止まらない(2026-12-18 の exit 13)", `${chk.status} ${chk.stdout}${chk.stderr}`.slice(0, 300));
    ok(ps.includes("-StartWhenAvailable") && ps.includes("-Daily -At '07:00'") && !/-Password|-User /.test(ps), "写し: 毎朝7時に登録し、PC が切れていたら次の起動で取り戻す(パスワードは保存しない)");
  }
}
