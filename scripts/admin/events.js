// 開催: 一覧(掲載中・保留・終了・取り下げ)、追加・編集、取り下げ・再掲載、保留の掲載・却下。
// 開催データを変える操作は、保存して、少したってからまとめてサイトへ送る(公開)。だから、押す前に確認の画面を出す
import { h, $, S, view, render, call, toast, fail, confirmBox, openForm, field, input, badge, seg, ext, pageUrl, when, jpDate, nowJst, daysSince, note, icon, busy, empty } from "./ui.js";
import { nearKinds } from "./kinds.js";
import { RESERVATION } from "./evdraft.js";

// サイトと同じ考え方: 終了時刻がなければ、開始から3時間(時刻未定は、その日いっぱい)を開催中とみなす
export function ended(e) {
  if (e.end) return e.end < nowJst();
  if (e.timeUnknown) return e.start.slice(0, 10) < S.today;
  const t = new Date(e.start + ":00Z").getTime() + 3 * 3600e3;
  return new Date(t).toISOString().slice(0, 16) < nowJst();
}
export function evState(e) {
  if (e.status === "withdrawn") return ["withdrawn", "取り下げ", "mut"];
  if (e.status !== "published") return ["pending", "保留", "info"];
  return ended(e) ? ["ended", "終了", "mut"] : ["published", "掲載中", "ok"];
}
const isStale = (e) => evState(e)[0] === "published" && e.checked && daysSince(e.checked) > 60;
// 確認日から60日を過ぎた、掲載中の開催(一覧の「要確認」)
export const staleEvents = () => S.events.filter(isStale);
// 例年の日程で載せている(その年の公式の発表がまだの)、これからの開催。発表が出たら、日付を確かめて印を外す
export const isAnnual = (e) => e.dateBasis === "annual";
export const annualEvents = () => S.events.filter((e) => isAnnual(e) && e.status !== "withdrawn" && !ended(e));
// 一覧の時刻の欄: 1日に複数回なら回を並べる(サイトの一覧と同じ)
const timeText = (e) => e.timeUnknown ? (isAnnual(e) ? "例年の日程" : "時刻未定") : e.sessions?.length ? e.sessions.map((x) => x.slice(0, 5)).join("・") : e.start.slice(11, 16) + (e.end ? "〜" + e.end.slice(11, 16) : "");

// 保存のあとの、公開(サイトへ送る)の結果を知らせる。失敗の知らせは、閉じるまで消さない
export function published(r, what) {
  const p = r.publish;
  // まとめて送る(保存はすぐ。最後の操作から少したったら、たまった分を1回で送る)
  if (p?.queued) return toast(`${what}。${p.count > 1 ? `ほかの ${p.count - 1} 件と` : ""}${pubWhen(p.dueAt)}にまとめてサイトに送ります`);
  const geo = r.geocode ? "\n" + r.geocode.split("\n").filter((l) => /^(OK|NG|--)/.test(l)).join("\n") : "";
  if (!p || p.ok) return toast(`${what}。サイトに送りました(数分後に表示が変わります)${geo}`);
  const step = { build: "サイトを作る確認で、問題が見つかりました", test: "開催データの検査で、問題が見つかりました(このまま送ると、サイトの公開が止まります)", geo: "地図の位置が見つからない開催があります(このまま送ると、サイトの公開が止まります)。開催を開いて、市区町村は「〇〇市」までにし、番地は「番地までの住所」の欄に入れて保存し直してください", commit: "変更を記録できませんでした", push: "GitHub に送れませんでした" }[p.step] || "公開できませんでした";
  toast(`${what}が、サイトにはまだ出ていません。${step}。\n保存はできています。画面の上の「もう一度公開する」で、やり直せます。\n${(p.log || "").split("\n").slice(-4).join("\n")}`, { bad: true, keep: true });
}
// まとめて送る時刻(画面の時計で「◯時◯分ごろ」)
export const pubWhen = (iso) => { const d = new Date(iso); return isNaN(d) ? "まもなく" : `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")} ごろ`; };
const sending = () => toast("保存しています…", { busy: true });
export async function republish(ev) {
  try { await busy(ev?.currentTarget, "サイトに送っています…(数十秒)", async () => { const r = await call("/api/publish", {}); published(r, r.publish?.count ? `${r.publish.count} 件の変更をサイトに送りました` : "変更を送りました"); }); render(); }
  catch (err) { fail(err); }
}

export async function rejectEvent(e) {
  if (!(await confirmBox({ title: "この開催を却下しますか?", body: `「${e.name}」(${when(e)})`, danger: true, ok: "却下する",
    points: [["site", "サイトには、もともと載っていません。保留の一覧から外します。"], ["noundo", "週次の自動収集でも、取り直さなくなります。あとで載せたくなったら、「開催を追加する」から入れ直します。"]] }))) return;
  sending();
  try { const r = await call("/api/events/reject", { id: e.id }); published(r, "却下しました"); render(); }
  catch (err) { fail(err); }
}
export async function setEventStatus(e, status) {
  const off = status === "withdrawn";
  if (!(await confirmBox(off
    ? { title: "この開催を取り下げますか?", body: `「${e.name}」(${when(e)})`, danger: true, ok: "取り下げる", points: [["site", "保存して、少したってから(ほかの変更とまとめて)サイトに送ります。数分後に、一覧からもページからも外れます。"], ["undo", "「開催」の「取り下げ」の一覧から、「再掲載」で戻せます。"]] }
    : { title: "この開催を、もう一度掲載しますか?", body: `「${e.name}」(${when(e)})`, ok: "再掲載する", points: [["site", "保存して、少したってから(ほかの変更とまとめて)サイトに送ります。数分後に表示されます。"], ["undo", "「取り下げ」で、また外せます。"]] }))) return;
  sending();
  try { const r = await call("/api/events/status", { id: e.id, status }); published(r, off ? "取り下げました" : "掲載に戻しました"); render(); }
  catch (err) { fail(err); }
}

// ---------- 一覧 ----------
const FILTERS = [["upcoming", "これから"], ["pending", "保留"], ["stale", "要確認(確認日から60日超え)"], ["annual", "例年の日程(公式の発表待ち)"], ["ended", "終了"], ["withdrawn", "取り下げ"], ["all", "すべて"]];
const inFilter = (f, e, st) => f === "all" || (f === "upcoming" ? st[0] === "published" || st[0] === "pending" : f === "stale" ? isStale(e) : f === "annual" ? isAnnual(e) && (st[0] === "published" || st[0] === "pending") : st[0] === f);
function rowsFor() {
  const q = view.evQuery.trim();
  return S.events.map((e) => ({ e, st: evState(e) }))
    .filter(({ e, st }) => inFilter(view.evFilter, e, st))
    .filter(({ e }) => !q || [e.name, e.kagura, e.prefecture, e.city, e.venue, e.id].join(" ").includes(q))
    .sort((a, b) => (view.evFilter === "ended" ? b.e.start.localeCompare(a.e.start) : a.e.start.localeCompare(b.e.start)));
}
const approve = (e) => openEditor({ ...e, checked: S.today }, null, { approve: true });
function eventRow({ e, st }) {
  return h("li", { class: "ev" },
    h("div", { class: "ev-when" }, h("b", null, jpDate(e.start).slice(5)), h("span", null, timeText(e))),
    h("div", { class: "ev-main" },
      h("p", { class: "ev-name" }, st[0] === "published" ? ext(pageUrl(e.id), e.name) : e.name),
      h("p", { class: "mut small" }, [e.kagura, `${e.prefecture}${e.city || ""}`, e.venue].filter(Boolean).join(" ・ ")),
      h("p", { class: "ev-tags" }, badge(st[2], st[1]),
        isAnnual(e) && st[0] !== "ended" ? badge("info", "例年の日程") : "",
        !e.lat && e.status === "published" ? badge("warn", "地図の位置なし") : "",
        isStale(e) ? badge("warn", `要確認(確認日 ${e.checked})`) : e.checked ? h("span", { class: "mut small" }, `確認日 ${e.checked}`) : "")),
    h("div", { class: "ev-act" },
      e.status === "pending" ? [h("button", { class: "btn sm tonal", onclick: () => approve(e) }, "確かめて掲載"), h("button", { class: "btn sm", onclick: () => rejectEvent(e) }, "却下")] : "",
      h("button", { class: "btn sm", onclick: () => openEditor(e), "aria-label": `${e.name} を編集` }, "編集"),
      e.status === "withdrawn" ? h("button", { class: "btn sm", onclick: () => setEventStatus(e, "published"), "aria-label": `${e.name} を再掲載` }, "再掲載")
        : e.status === "published" ? h("button", { class: "btn sm", onclick: () => setEventStatus(e, "withdrawn"), "aria-label": `${e.name} を取り下げ` }, "取り下げ") : ""));
}
function listBox() {
  const rows = rowsFor(), shown = rows.slice(0, view.evLimit);
  return h("div", { id: "ev-list" },
    h("p", { class: "mut small", role: "status" }, `${rows.length} 件${rows.length > shown.length ? `(はじめの ${shown.length} 件を表示)` : ""}`),
    rows.length ? h("ul", { class: "rows" }, shown.map(eventRow))
      : empty("当てはまる開催はありません", view.evQuery ? "絞り込みの言葉を変えるか、上の切り替えで「すべて」を選んでください。" : "上の切り替えで、ほかの一覧を見られます。"),
    rows.length > shown.length ? h("div", { class: "bar center" }, h("button", { class: "btn", onclick: () => { view.evLimit += 40; render(); } }, `さらに ${Math.min(40, rows.length - shown.length)} 件を表示`)) : "");
}
export function eventsView() {
  const cnt = (f) => S.events.filter((e) => inFilter(f, e, evState(e))).length;
  const search = h("input", { type: "search", id: "ev-q", placeholder: "名称・地域・会場", value: view.evQuery,
    oninput: (ev) => { view.evQuery = ev.target.value; view.evLimit = 40; $("#ev-list").replaceWith(listBox()); } }); // 一覧だけを描き直す(入力の途中で、欄が作り直されないように)
  return [
    h("p", { class: "lead" }, "サイトに載せる開催の一覧です。追加・編集・取り下げは、保存して、少したってからまとめてサイトへ送ります。"),
    h("div", { class: "toolbar" },
      h("div", { class: "f inline" }, h("label", { for: "ev-q" }, "絞り込む"), search),
      h("button", { class: "btn primary", onclick: () => openEditor(null) }, icon("plus"), "開催を追加する")),
    seg("表示する開催", FILTERS.map(([k, t]) => [k, t, cnt(k)]), view.evFilter, (k) => { view.evFilter = k; view.evLimit = 40; render(); }),
    listBox(),
  ];
}

async function confirmNewKind(name) {
  const near = nearKinds(name, S.kaguraKinds || []);
  return confirmBox({ title: `「${name}」は、サイトにない神楽の種類です`, ok: "新しい種類として掲載する", cancel: "名前を直す",
    body: near.length ? `似た名前の種類があります: ${near.join("、")}。同じ神楽なら「名前を直す」を押して、そちらを選んでください。` : "サイトにある種類の別の書き方(地名の書き方・「の」の有無・神楽団の名前など)でないかを確かめてください。",
    points: [["site", "新しい種類のページができます(はじめは開催の一覧だけ)。"], ["info", "種類の解説(概要・歴史など)は、毎朝の予定タスクが出典つきで下書きを作り、「やること」に出ます。読んで「公開する」を押すと、種類のページに出ます。"]] });
}

// ---------- 開催の編集(申請の許可・保留の掲載にも使う) ----------
// opts.approve: 保留中の開催を、内容を確かめて掲載する(自動収集の ID は変えない)
export function openEditor(e, item, opts = {}) {
  const d = e || {};
  const start = d.start || "", end = d.end || "", posting = !!(item || opts.approve);
  const chk = (id, label, checked) => h("div", { class: "f chk wide" }, h("input", { type: "checkbox", id: "f-" + id, checked: !!checked }), h("label", { for: "f-" + id }, label));
  const group = (title, ...kids) => h("fieldset", { class: "fs" }, h("legend", null, title), h("div", { class: "grid" }, kids));
  const social = d.socialEvidence || {};
  const annual = isAnnual(d);
  const body = [
    posting ? note("warn", "公式情報のページを開き、日時・会場が合っているかを確かめてから掲載してください。出典には、確かめたページの名前を入れます。", d.url ? [" ", ext(d.url, "公式情報のページを開く")] : "") : "",
    opts.approve && (d.holdReasons || []).length ? note("info", h("b", null, "保留になった理由"), h("ul", { class: "reasons" }, d.holdReasons.map((r) => h("li", null, r)))) : "",
    group("名前と種類",
      field("name", "名称", input("name", d.name, { required: true, maxlength: 80 }), { wide: true }),
      field("kagura", "神楽の種類", input("kagura", d.kagura, { required: true, maxlength: 40, placeholder: "例: 石見神楽", list: "kagura-kinds", autocomplete: "off" }), { help: "サイトにある種類から選べます。ない名前のときは、新しい種類として載せるかを確かめます" }),
      h("datalist", { id: "kagura-kinds" }, (S.kaguraKinds || []).map((k) => h("option", { value: k }))),
      field("fee", "料金", input("fee", d.fee, { maxlength: 80, placeholder: "例: 無料" }), { optional: true }),
      field("reservationStatus", "予約の要否", h("select", { id: "f-reservationStatus", name: "reservationStatus" },
        h("option", { value: "" }, d.reservation && !d.reservationStatus ? `未確認(いまの表示: ${d.reservation})` : "未確認(サイトは「要確認」)"),
        Object.entries(RESERVATION).map(([k, t]) => h("option", { value: k, selected: d.reservationStatus === k || null }, t))), { help: "公式情報で確かめたときだけ選びます" }),
      chk("reservationSameDay", "当日の受付もある(サイトに「当日受付あり・定員に注意」と出ます)", d.reservationSameDay)),
    annual ? note("info", "例年の日程で載せている開催です。その年の日程が公式に出たら、日付と時刻を確かめて直し、「いつ」の「例年の日程」のチェックを外してください。") : "",
    group("いつ",
      field("date", "開催日", input("date", start.slice(0, 10), { type: "date" })),
      field("time", "開始時刻", input("time", d.timeUnknown ? "" : start.slice(11, 16), { type: "time", disabled: annual || null })),
      chk("timeUnknown", "時刻は未定・不明", d.timeUnknown),
      field("enddate", "終了日", input("enddate", end && end.slice(0, 10) !== start.slice(0, 10) ? end.slice(0, 10) : "", { type: "date" }), { optional: true, help: "空なら、開催日と同じ日" }),
      field("endtime", "終了時刻", input("endtime", end.slice(11, 16), { type: "time", disabled: annual || null }), { optional: true }),
      field("sessions", "1日に複数回のときの回", input("sessions", (d.sessions || []).join("、"), { maxlength: 120, placeholder: "例: 11:00〜12:00、13:00〜14:00", disabled: annual || null }), { wide: true, optional: true,
        help: "2回以上のときだけ入れます。サイトの時刻の欄に、回が並びます。開始時刻は、最初の回と同じにします" }),
      h("div", { class: "f chk wide" }, h("input", { type: "checkbox", id: "f-annual", checked: annual || null,
        onchange: (ev) => { for (const id of ["time", "endtime", "sessions"]) $("#f-" + id).disabled = ev.target.checked; if (ev.target.checked) $("#f-timeUnknown").checked = true; } }),
        h("label", { for: "f-annual" }, "例年の日程(公式の「毎年◯月◯日」や去年までの開催から載せる日付で、その年の発表はまだ。サイトの日付の横に「例年の日程による掲載」と断りが出ます。時刻は入れません)"))),
    group("どこで",
      field("prefecture", "都道府県", h("select", { id: "f-prefecture", name: "prefecture" }, h("option", { value: "" }, "選んでください"), S.prefectures.map((p) => h("option", { selected: p === d.prefecture }, p)))),
      field("city", "市区町村", input("city", d.city, { maxlength: 40 })),
      field("venue", "会場名", input("venue", d.venue, { maxlength: 80 })),
      field("address", "番地までの住所", input("address", d.address, { maxlength: 100 }), { optional: true, help: "地図の位置を付けるのに使います" })),
    group("内容と出典",
      field("url", "公式情報のページの URL", input("url", d.url, { type: "url", maxlength: 300, placeholder: "https://" }), { wide: true }),
      field("description", "ひとこと説明(300字まで)", h("textarea", { id: "f-description", name: "description", rows: 3, maxlength: 300 }, d.description || ""), { wide: true, optional: true,
        help: "開催ページの冒頭に出ます。空のまま掲載すると、毎朝の予定タスクが公式の情報から、ほかの開催と同じ書き方で下書きを作り、「やること」に出します。" }),
      field("source", "出典(確かめたページの名前)", input("source", d.source, { maxlength: 80, placeholder: "例: 〇〇町観光協会" })),
      field("checked", "確認日", input("checked", d.checked || S.today, { type: "date" }), { help: "公式情報で確かめた日" })),
    h("details", { class: "more fs-more", open: social.organizer || social.authorityUrl ? true : null }, h("summary", null, "SNS の投稿をもとに載せるとき"),
      h("div", { class: "grid" },
        field("socialOrganizer", "SNS の保存会・社中の名前", input("socialOrganizer", social.organizer, { maxlength: 100 })),
        field("socialAuthorityUrl", "公式アカウントだと分かるページの URL", input("socialAuthorityUrl", social.authorityUrl, { type: "url", maxlength: 500 }), { help: "団体のサイト・自治体の紹介など" }),
        field("socialAuthorityNote", "主体を確かめた内容", input("socialAuthorityNote", social.authorityNote, { maxlength: 300, placeholder: "例: 観光協会の紹介から、投稿元へのリンクを確認" }), { wide: true }),
        chk("socialVerified", "SNS の個別の投稿を、ログインせずに読み、公式の投稿元・開催日・会場・入力した事実を確かめました(検索の要約だけでは、チェックしない)"))),
    h("details", { class: "more fs-more" }, h("summary", null, "ページの番号(ID)"),
      h("div", { class: "grid" },
        // 掲載後の ID は変えない(ページの URL が変わり、リンク切れになる)
        field("id", "ID(ページの URL になります。英小文字・数字・ハイフン)", input("id", d.id, { required: true, pattern: "[a-z0-9-]+", readonly: e && !item ? true : null }), { wide: true, help: e && !item ? "掲載したあとは変えられません" : "候補が入っています。そのままで構いません" }))),
  ];
  const okText = posting ? "掲載する(サイトに出ます)" : "保存する(サイトに送ります)";
  openForm({
    title: posting ? "内容を確かめて掲載する" : e ? "開催を編集する" : "開催を追加する", body, ok: okText, busyText: "保存しています…", map: { start: "date", end: "endtime" },
    onSubmit: async () => {
      const v = (id) => $("#f-" + id).value.trim();
      const annualOn = $("#f-annual").checked, unknown = annualOn || $("#f-timeUnknown").checked, date = v("date");
      const endDate = v("enddate") || date;
      const ev2 = { id: v("id"), name: v("name"), kagura: v("kagura"), prefecture: v("prefecture"), city: v("city"), venue: v("venue"), address: v("address"),
        start: date ? `${date}T${unknown ? "00:00" : v("time") || "00:00"}` : "", end: v("endtime") && date && !annualOn ? `${endDate}T${v("endtime")}` : "",
        timeUnknown: unknown || (!!date && !v("time")), fee: v("fee"), url: v("url"), description: v("description"), source: v("source"), checked: v("checked"), socialOrganizer: v("socialOrganizer"), socialAuthorityUrl: v("socialAuthorityUrl"), socialAuthorityNote: v("socialAuthorityNote"), socialVerified: $("#f-socialVerified").checked,
        dateBasis: annualOn ? "annual" : "", sessions: annualOn ? "" : v("sessions"), reservationStatus: v("reservationStatus"), reservationSameDay: $("#f-reservationSameDay").checked };
      // サイトにない神楽の種類: 別の書き方(「石見の神楽」・神楽団の名前など)で、種類が増えてしまわないよう確かめる
      if (ev2.kagura && ev2.kagura !== d.kagura && !(S.kaguraKinds || []).includes(ev2.kagura) && !(await confirmNewKind(ev2.kagura)))
        throw Object.assign(new Error("神楽の種類を確かめてください"), { fields: { kagura: "サイトにある種類から選ぶか、名前を直してください" } });
      const r = await call("/api/events/save", { event: ev2, originalId: e && !item ? e.id : null, inboxId: item ? item.id : null, approve: !!opts.approve });
      published(r, posting ? "掲載しました" : "保存しました");
      render();
    },
  });
}
