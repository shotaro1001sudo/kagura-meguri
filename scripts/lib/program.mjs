// 客席で開くページ(/program/<開催のid>.html): 当日の演目の順番・あらすじ・見どころを、日本語と英語で読む。
// - 載せるのは、主催者が発表した演目と順番だけ(data/programs.json の refs)。日時と会場は data/events.json から取る(二重に持たない)
// - あらすじ・見どころは、演目ごとに出典(plays の refs)を付ける。出典が見つからない演目は story を書かず、「確認中」と出す
// - 一度開いたページは端末に保存し、電波が弱い客席でも開けるようにする(scripts/client/program.js と program-sw.js)
// - 暗い客席で周りの迷惑にならないよう、画面を暗くするボタンを置く。広告は出さない
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const programPath = (id) => `/program/${id}.html`;

/** 開催データと演目データをつき合わせる。開催が一覧から外れた演目表は載せない。演目の書き間違いは、公開の前に止める */
export function loadPrograms(data, events) {
  const byId = new Map(events.map((e) => [e.id, e]));
  return data.programs.flatMap((p) => {
    for (const i of p.items) if (!data.plays[i.play]) throw new Error(`data/programs.json: 演目「${i.play}」が plays にありません(${p.event})`);
    const event = byId.get(p.event);
    if (!event) { console.warn(`PROGRAM_NO_EVENT: ${p.event} の開催が events.json にないため、客席用のページを作りません`); return []; }
    return [{ ...p, event, items: p.items.map((i, n) => ({ ...i, no: n + 1, play: data.plays[i.play] })) }];
  });
}

// 日本語と英語を並べて入れ、見せるほうだけを切り替える(電波がなくても切り替えられるように、1つのページに両方を持つ)
const ja = (tag, html, attrs = "") => `<${tag} data-l="ja"${attrs}>${html}</${tag}>`;
const en = (tag, html, attrs = "") => `<${tag} data-l="en" lang="en" hidden${attrs}>${html}</${tag}>`;
const both = (tag, j, e, attrs = "") => ja(tag, j, attrs) + en(tag, e, attrs);
const jp = (s) => `<span lang="ja" translate="no">${esc(s)}</span>`;
const refLinks = (refs) => refs.map((r) => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a>`).join("、");

function itemHtml(i) {
  const { play } = i;
  const groupJa = `${esc(i.group)}${i.town ? `(${esc(i.town)})` : ""}`;
  const groupEn = `${i.groupEn ? `${esc(i.groupEn)} ` : ""}${jp(i.group)}${i.townEn ? `, ${esc(i.townEn)}` : ""}`;
  const body = play.story
    ? both("p", esc(play.story), esc(play.storyEn))
      + `<div class="pg-look">${both("b", "ここを見て", "Watch for")}${both("p", esc(play.look), esc(play.lookEn))}</div>`
      + `<p class="pg-ref">${both("span", "出典: ", "Source: ")}${refLinks(play.refs)}</p>`
    : both("p", "あらすじは確認中です。確かな出典が見つかりしだい、ここに載せます。", "We are still looking for a reliable source for this story, and will add it here once we find one.");
  return `${i.part ? both("p", esc(i.part), esc(i.partEn), ' class="pg-part"') : ""}<details class="pg-item"><summary><span class="pg-no">${i.no}</span><span class="pg-name">${ja("span", `<b>${esc(play.title)}</b>${play.kana ? `<small>${esc(play.kana)}</small>` : ""}<i>${groupJa}</i>`)}${en("span", `<b>${esc(play.titleEn)}</b><small>${jp(play.title)}</small><i>${groupEn}</i>`)}</span></summary><div class="pg-body">${body}</div></details>`;
}

const EN_MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dateEn = (s) => `${EN_MONTH[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}`;

/** ページの本文。crumbs: パンくず / dateJa: 日付の表記(build.mjs と同じ書き方)/ share: 共有のボタン / script: クライアントの読み込み */
export function programBody(p, { crumbs, dateJa, share, script }) {
  const e = p.event, start = e.timeUnknown ? "" : e.start.slice(11, 16).replace(/^0/, "");
  const venueJa = [e.venue, `${e.prefecture}${e.city ?? ""}`].filter(Boolean).map(esc).join("、");
  return `<div class="pg">${crumbs}
<section class="hero"><h1>${both("span", esc(e.name), esc(p.nameEn))}</h1>
${both("p", `${esc(dateJa)}${start ? ` ${start}開演` : ""}<br>${venueJa}`, `${dateEn(e.start)}${start ? `, starts ${start}` : ""}<br>${esc(p.venueEn)}`)}</section>
<div class="pg-tools" hidden><button type="button" class="chip" data-pg-lang>English</button><button type="button" class="chip" data-pg-dark aria-pressed="false">${both("span", "画面を暗くする", "Dim the screen")}</button></div>
${both("p", esc(p.rules), esc(p.rulesEn), ' class="pg-rules"')}
<h2>${both("span", "演目の順番", "Program")}</h2>
${both("p", `${p.items.length}演目の予定です。演目を押すと、あらすじと見どころが開きます。`, `${p.items.length} pieces are planned. Tap one to read its story.`, ' class="pg-how"')}
<div class="pg-list">${p.items.map(itemHtml).join("\n")}</div>
${p.after ? both("p", esc(p.after), esc(p.afterEn), ' class="pg-after"') : ""}
<p class="pg-saved" role="status" hidden>${both("span", "このページを端末に保存しました。電波が弱くなっても、もう一度開けます。", "This page is saved on your device. You can open it again even with a weak signal.")}</p>
<div class="pg-foot">${both("p", "順番や演目は、当日に変わることがあります。あらすじは演目の一般的な筋で、団体によって筋や登場人物が違うことがあります。", "The order and pieces may change on the day. These are the usual versions of the stories, and each troupe may tell them a little differently.")}
<p>${both("span", "演目と順番の出典: ", "Program source: ")}${refLinks(p.refs)}${both("span", `(${esc(jpDay(p.checked))}に確認)`, ` (checked ${dateEn(p.checked)})`)}</p></div>
${share}
<p class="actions"><a class="btn ghost" href="/events/${esc(e.id)}.html">${both("span", "この公演の日時・会場・料金を見る", "Event details (in Japanese)")}</a></p>
<p class="actions"><a class="btn ghost" data-l="ja" href="/calendar.html">次に観る神楽を探す</a><a class="btn ghost" data-l="en" lang="en" hidden href="/en/">Find more kagura</a></p>
</div>${script}`;
}
const jpDay = (s) => `${+s.slice(0, 4)}年${+s.slice(5, 7)}月${+s.slice(8, 10)}日`;

/** 開催ページから客席用のページへの入口 */
export const programLink = (p) => (p ? `<p class="actions pg-link"><a class="btn ghost" href="${programPath(p.event.id)}">演目の順番とあらすじ(English)</a></p>` : "");

// 色は、サイトの色の変数だけで作る。.pg-dark は、端末の設定が明るいままでも、サイトの暗い配色(style.css の prefers-color-scheme: dark と同じ値)にする
export const PROGRAM_CSS = `[data-l][hidden]{display:none!important}
.pg-tools:not([hidden]){display:flex;flex-wrap:wrap;gap:10px;margin:0 0 16px}
.pg .hero h1{text-wrap:balance}
.pg-rules{margin:0;padding:12px 16px;border:1px solid var(--line);border-radius:var(--radius-s);background:var(--card);line-height:var(--lh-sub)}
.pg h2{margin-top:var(--sp-2)}
.pg-how{margin:0 0 12px;color:var(--mut);font-size:var(--fs-s)}
.pg-part{margin:28px 0 8px;font-family:var(--serif);color:var(--mut)}
.pg-item{border-top:1px solid var(--line)}
.pg-item:last-child{border-bottom:1px solid var(--line)}
.pg-item summary{display:flex;align-items:center;gap:14px;min-height:64px;padding:12px 0;cursor:pointer;list-style:none}
.pg-item summary::-webkit-details-marker{display:none}
.pg-item summary:after{content:"";flex:none;width:9px;height:9px;margin:0 6px 0 auto;border:solid var(--mut);border-width:0 1.5px 1.5px 0;transform:translateY(-3px) rotate(45deg)}
.pg-item[open] summary:after{transform:translateY(3px) rotate(225deg)}
.pg-no{flex:none;width:1.6em;text-align:center;font-family:var(--serif);font-size:var(--fs-xl);color:var(--mut);font-variant-numeric:tabular-nums}
.pg-name>span{display:block;line-height:var(--lh-head)}
.pg-name b{font-family:var(--serif);font-size:var(--fs-l);font-weight:500;margin-right:.6em}
.pg-name small{font-size:var(--fs-xs);color:var(--mut)}
.pg-name i{display:block;margin-top:2px;font-style:normal;font-size:var(--fs-s);color:var(--mut)}
.pg-body{padding:0 0 20px calc(1.6 * var(--fs-xl) + 14px)}
.pg-body>p{margin:0 0 14px}
.pg-look{margin:0 0 12px;padding:12px 16px;border-radius:var(--radius-s);background:var(--card);border:1px solid var(--line)}
.pg-look b{display:block;font-family:var(--serif);font-weight:500;font-size:var(--fs-s);color:var(--mut)}
.pg-look p{margin:0}
.pg .pg-ref,.pg-foot,.pg-saved{font-size:var(--fs-xs);color:var(--mut);line-height:var(--lh-sub)}
.pg-after{margin:20px 0 0}
.pg-foot{margin:28px 0}.pg-foot p{margin:0 0 8px}
@media(max-width:560px){.pg-body{padding-left:0}}
html.pg-dark{color-scheme:dark;--bg:#171513;--fg:#e4ddd0;--mut:#aaa093;--line:#3a352e;--ac:#cf7a68;--ac2:#b3a272;--card:#1e1b18;--onac:#171513;--field:#7d7262;--paper:url(/washi-dark.svg)}`;
