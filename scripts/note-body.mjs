// note の記事の下書き(Markdown)を、note のエディタに貼れる HTML に変え、形を点検する。
//   node scripts/note-body.mjs check drafts/note-YYYY-MM-DD-xxx.md   … 形の点検だけ(問題があれば終了コード1)
//   node scripts/note-body.mjs html  drafts/note-YYYY-MM-DD-xxx.md   … 点検して、貼り付け用の JSON を出す
//
// 使うのは、このPCの予定タスク「kagura-meguri-daily-note」(2日に1回の note 投稿)。
// 毎回その場で変換の手順を作っていたのを、ここに1つにまとめた(2026-12-03)。
//
// 下書きの書き方(drafts/ に置く。公開リポジトリには入らない):
//   1行目            タイトル(# は付けない)
//   2行目から        本文。空行で段落を分ける
//   ## 見出し / ### 小見出し
//   **太字**、[文字](URL) のテキストリンク、- 箇条書き、1. 番号つき、> 引用、--- 区切り線
//   [目次]           この位置に、エディタの「+」→「目次」で目次を入れる(リードの直後に1つ)
//   [カード] URL     この位置に、URL のリンクカード(埋め込み)を入れる。エディタで URL を貼って Enter
//   [画像] note-images/x.jpg | キャプション   この位置に、本文の写真を入れる(エディタの「+」→「画像」)。キャプションに撮影者・ライセンス
//   タグ: 神楽, 花祭  ハッシュタグ(本文には出さない。最後の行に置く)
//
// https://kagurameguri.jp/ へのリンクには、計測用の utm を自動で付ける(付いていなければ)。
// 投稿日は、ファイル名の日付(note-YYYY-MM-DD-…)から。--date YYYY-MM-DD で変えられる。
import { readFileSync, existsSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

const SITE = "https://kagurameguri.jp";
export const TOC = "[目次]";
const CARD_RE = /^\[カード\]\s*(\S+)\s*$/;
const IMG_RE = /^\[画像\]\s*([^|｜]+?)\s*(?:[|｜]\s*(.+))?$/;
const TAG_RE =/^(?:タグ|ハッシュタグ)\s*[:：]\s*(.+)$/;

/** 書かない言い回し(SKILL.md「文章の質」と同じ) */
export const BANNED = [
  "確認できませんでした", "情報がありませんでした", "記載がありません", "させていただきます", "することが可能です",
  "と言えるでしょう", "と言えます", "に他ならない", "であります", "いかがでしたか", "この記事では、", "まとめると、",
];

export function campaignOf(date) { return `note-${date.replaceAll("-", "")}`; }

/** サイトへのリンクに utm を付ける(すでに utm_source があれば、そのまま) */
export function withUtm(url, campaign) {
  if (!url.startsWith(SITE) || /[?&]utm_source=/.test(url)) return url;
  const [base, hash = ""] = url.split("#");
  return `${base}${base.includes("?") ? "&" : "?"}utm_source=note&utm_medium=social&utm_campaign=${campaign}${hash ? `#${hash}` : ""}`;
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(text, campaign) {
  const parts = [];
  // [文字](URL) と、むき出しの URL を先に取り出してから、残りをエスケープする
  const re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)、。」』]+)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    parts.push(fmt(esc(text.slice(last, m.index))));
    const url = withUtm(m[2] ?? m[3], campaign);
    parts.push(`<a href="${esc(url)}">${m[1] ? fmt(esc(m[1])) : esc(url)}</a>`);
    last = re.lastIndex;
  }
  parts.push(fmt(esc(text.slice(last))));
  return parts.join("");
}
const fmt = (s) => s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

/** 下書きを読み分ける: { title, blocks, tags } */
export function parseDraft(md) {
  const lines = md.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  const title = (lines.shift() ?? "").replace(/^#\s+/, "").trim();
  const blocks = [];
  let tags = [];
  for (const raw of lines) {
    const l = raw.trimEnd();
    const t = l.trim();
    let m;
    if (!t) { continue; }
    if ((m = t.match(TAG_RE))) { tags = m[1].split(/[,、\s]+/).map((x) => x.replace(/^#/, "").trim()).filter(Boolean); continue; }
    if (t === TOC) { blocks.push({ type: "toc" }); continue; }
    if ((m = t.match(CARD_RE))) { blocks.push({ type: "card", url: m[1] }); continue; }
    if ((m = t.match(IMG_RE))) { blocks.push({ type: "img", path: m[1].trim(), caption: (m[2] ?? "").trim() }); continue; }
    if (/^###\s/.test(t)) { blocks.push({ type: "h3", text: t.replace(/^###\s+/, "") }); continue; }
    if (/^##\s/.test(t)) { blocks.push({ type: "h2", text: t.replace(/^##\s+/, "") }); continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { blocks.push({ type: "hr" }); continue; }
    if (/^[-*・]\s/.test(t)) { push(blocks, "ul", t.replace(/^[-*・]\s+/, "")); continue; }
    if (/^\d+[.)]\s/.test(t)) { push(blocks, "ol", t.replace(/^\d+[.)]\s+/, "")); continue; }
    if (/^>\s?/.test(t)) { push(blocks, "quote", t.replace(/^>\s?/, "")); continue; }
    // 1行が1段落(note は段落ごとに間があく)。空行は、読みやすさのための区切りで、HTML には出さない
    blocks.push({ type: /^\*\*[^*]+\*\*$/.test(t) ? "label" : "p", text: t });
  }
  return { title, blocks, tags };
}
function push(blocks, type, item) {
  const prev = blocks[blocks.length - 1];
  if (prev?.type === type) prev.items.push(item);
  else blocks.push({ type, items: [item] });
}

/** note のエディタに貼る HTML と、あとでエディタで入れるもの(目次・カード) */
export function toNoteHtml(md, { date } = {}) {
  const { title, blocks, tags } = parseDraft(md);
  const campaign = campaignOf(date);
  const cards = [], images = [];
  const html = blocks.map((b, i) => {
    switch (b.type) {
      case "h2": case "h3": return `<${b.type}>${inline(b.text, campaign)}</${b.type}>`;
      // 「**日時**」の行は、すぐ下の説明と同じ段落に、改行でつなぐ(ラベルが上、説明が下。段落の間があきすぎない)
      case "label": return blocks[i + 1]?.type === "p" ? "" : `<p>${inline(b.text, campaign)}</p>`;
      case "p": return blocks[i - 1]?.type === "label"
        ? `<p>${inline(blocks[i - 1].text, campaign)}<br>${inline(b.text, campaign)}</p>`
        : `<p>${inline(b.text, campaign)}</p>`;
      case "ul": case "ol": return `<${b.type}>${b.items.map((i) => `<li>${inline(i, campaign)}</li>`).join("")}</${b.type}>`;
      case "quote": return `<blockquote>${b.items.map((i) => `<p>${inline(i, campaign)}</p>`).join("")}</blockquote>`;
      case "hr": return "<hr>";
      // 目次とカードは、貼ったあとエディタの操作で入れる。目印の段落を置いておき、そこを置き換える
      case "toc": return `<p>${TOC}</p>`;
      case "card": { const url = withUtm(b.url, campaign); cards.push(url); return `<p>${esc(url)}</p>`; }
      case "img": { const marker = `[画像${images.length + 1}]`; images.push({ marker, path: b.path, caption: b.caption }); return `<p>${marker}</p>`; }
      default: return "";
    }
  }).join("");
  return { title, html, tags, campaign, toc: blocks.some((b) => b.type === "toc"), cards, images };
}

const sentences = (s) => s.split(/(?<=[。!?！？])/).map((x) => x.trim()).filter(Boolean);
const ending = (s) => {
  const e = s.replace(/[。!?！？」』)）]+$/, "");
  if (/ます$/.test(e)) return "ます";
  if (/(です|でした)$/.test(e)) return "です";
  if (/ました$/.test(e)) return "ました";
  return e.slice(-2);
};

// タイトルの先頭が季節・月(検索で打たれる語ではない)
export const SEASON_HEAD = /^(\d{1,2}月|正月|年末|年始|今週末|今月|来月|この(春|夏|秋|冬)|[春夏秋冬]の)/;

/** NOTE-LOG.md の投稿済みのタイトル(古い順)。その日より前の行だけ(点検し直しで、自分の行と比べないため) */
export function loggedTitles(log, beforeDate = "9999") {
  return log.split("\n").map((l) => l.match(/^- (\d{4}-\d{2}-\d{2}) \/ [^/]* \/ ([^/]+?) \/ /)).filter((m) => m && m[1] < beforeDate && m[2] !== "投稿なし").map((m) => m[2].trim());
}

/** 形の点検。返すのは { errors, warnings }(どちらも日本語の文の配列) */
export function checkDraft(md, { date, pastTitles = [] } = {}) {
  const errors = [], warnings = [];
  const { title, blocks, tags } = parseDraft(md);
  const campaign = campaignOf(date);
  const text = (b) => b.text ?? (b.items ?? []).join("\n") ?? "";
  const all = blocks.map(text).join("\n");
  const h2 = blocks.filter((b) => b.type === "h2");

  // タイトル(note公式の目安は15〜25字。検索結果やSNSで切れない長さ)
  const tl = [...title].length;
  if (!title) errors.push("1行目にタイトルがありません");
  else if (tl > 32) errors.push(`タイトルが${tl}字。一覧やSNSで切れないよう、32字までに`);
  else if (tl < 15 || tl > 25) warnings.push(`タイトルは${tl}字。note公式の目安は15〜25字`);
  if (/[【】]|!{2,}|!!|完全|徹底|必見|最強|ヤバ/.test(title)) errors.push(`タイトルに煽りや飾りの記号・語があります: ${title}`);
  // 過去のタイトルと比べる(pastTitles は古い順。2026-12-12 から: 「12月の〇〇、…」が4本続き、一覧で同じに見えたため)
  if (title && pastTitles.includes(title)) errors.push(`過去と同じタイトルです: ${title}`);
  const head4 = [...title].slice(0, 4).join("");
  const same = pastTitles.slice(-3).find((t) => [...t].slice(0, 4).join("") === head4);
  if (title && same) errors.push(`直近の記事「${same}」と書き出しが同じです。神楽名・地名・数字など、別の語から始める`);
  if (SEASON_HEAD.test(title)) warnings.push("季節や月から始まるタイトルです。検索で打たれる神楽名・地名を先に置き、季節は後ろか本文へ");

  // リード → 目次 → 見出し の順
  const firstH = blocks.findIndex((b) => b.type === "h2");
  const lead = blocks.slice(0, firstH < 0 ? blocks.length : firstH).filter((b) => b.type === "p");
  if (!lead.length) errors.push("最初の見出しの前に、リード(何が分かる記事か)の段落がありません");
  else {
    // 本文の冒頭(約200字)が、そのまま検索やSNSの説明文になる。1文目で「いつ・どこで・何の神楽か」を
    const first = sentences(lead[0].text.replace(/\*\*/g, ""))[0] ?? "";
    if ([...first].length > 60) warnings.push(`リードの1文目が${[...first].length}字。note公式の目安は50字ほど(Xや検索の説明で切れない): ${first.slice(0, 30)}…`);
    const leadLen = lead.reduce((n, b) => n + [...b.text].length, 0);
    if (leadLen > 250) warnings.push(`リードが${leadLen}字。目次の前は短く、2〜4行で「何が分かる記事か」だけに`);
  }
  const tocAt = blocks.findIndex((b) => b.type === "toc");
  if (tocAt < 0) errors.push("[目次] の行がありません(リードのすぐあとに置く)");
  else if (firstH >= 0 && tocAt > firstH) errors.push("[目次] は、最初の ## 見出しより前(リードのすぐあと)に置く");
  if (blocks.filter((b) => b.type === "toc").length > 1) errors.push("[目次] は1つだけ");
  if (h2.length < 4) errors.push(`## 見出しが${h2.length}個。目次が役に立つよう、4個以上に分ける`);
  if (firstH >= 0 && blocks.slice(0, firstH).some((b) => b.type === "h3")) errors.push("最初の ## より前に ### があります");
  for (const h of blocks.filter((b) => b.type === "h2" || b.type === "h3")) {
    if ([...h.text].length > 30) warnings.push(`見出しが長め(目次で読みにくい): ${h.text}`);
    if (/\*\*|https?:/.test(h.text)) errors.push(`見出しに太字やURLは入れない: ${h.text}`);
  }
  for (let i = 1; i < blocks.length; i++) {
    if (/^h[23]$/.test(blocks[i].type) && /^h[23]$/.test(blocks[i - 1].type) && !(blocks[i - 1].type === "h2" && blocks[i].type === "h3"))
      warnings.push(`見出しのすぐあとに見出しが続いています: ${blocks[i - 1].text} → ${blocks[i].text}`);
  }

  // 出典は最後の見出し。その前に「神楽めぐり編集部」
  const last = h2[h2.length - 1];
  if (!last || last.text !== "出典") errors.push("最後の ## 見出しは「出典」にする");
  const srcAt = blocks.indexOf(last);
  const before = blocks.slice(0, srcAt < 0 ? blocks.length : srcAt).map(text).join("\n");
  if (!before.includes("神楽めぐり編集部")) errors.push("「出典」の前に「神楽めぐり編集部」の署名がありません");
  if (!/公式|主催者/.test(before) || !/変わる|変更/.test(before)) errors.push("「日時・会場・料金は変わることがあるので、公式情報の確認を」の一文がありません");

  // リンク: サイトへの導線は、テキストリンクかカードで。本文にむき出しのURLを並べない
  const body = blocks.slice(0, srcAt < 0 ? blocks.length : srcAt);
  const bare = body.filter((b) => b.type !== "card").flatMap((b) => [...text(b).replace(/\[[^\]]+\]\([^)]+\)/g, "").matchAll(/https?:\/\/\S+/g)].map((m) => m[0]));
  for (const u of bare) errors.push(`本文にURLがむき出しです(「[文字](URL)」のテキストリンクか「[カード] URL」に): ${u.slice(0, 80)}`);
  const cards = blocks.filter((b) => b.type === "card");
  if (!cards.length) errors.push("サイトのページへの「[カード] URL」が1つもありません(主役の開催ページなど)");
  if (cards.length > 4) warnings.push(`カードが${cards.length}個。多すぎると本文が途切れるので、4個までに`);
  const outside = cards.filter((c) => !c.url.startsWith(SITE) && !c.url.startsWith("https://note.com/"));
  if (outside.length > 1) warnings.push(`ほかのサイトのカードが${outside.length}個。主催者・観光協会の公式ページ1個までに`);
  for (const c of cards) if (!/^https:\/\//.test(c.url)) errors.push(`カードの URL が https:// で始まっていません: ${c.url}`);
  const imgs = blocks.filter((b) => b.type === "img");
  for (const i of imgs) {
    if (!/^note-images\/[\w.-]+\.(jpe?g|png|webp)$/i.test(i.path)) errors.push(`[画像] は note-images/ の写真のファイル名で: ${i.path}`);
    if (!i.caption) errors.push(`[画像] にキャプション(何の写真か・撮影者・ライセンス)がありません: ${i.path}`);
  }
  if (!imgs.length) warnings.push("本文に写真がありません。合う写真があれば1〜3枚(主役の場面・会場・周辺)");
  const { html } = toNoteHtml(md, { date });
  for (const m of html.matchAll(/(?:href="|<p>)(https:\/\/kagurameguri\.jp[^"<]*)/g))
    if (!m[1].replace(/&amp;/g, "&").includes(`utm_campaign=${campaign}`)) errors.push(`サイトへのリンクの utm_campaign が ${campaign} ではありません: ${m[1].slice(0, 80)}`);

  // 書かないこと
  for (const w of BANNED) if (all.includes(w)) errors.push(`使わない言い回し「${w}」があります`);
  if (/\b0?0:00\b/.test(all.replace(/\d{2}:00:00/g, ""))) warnings.push("「00:00」があります。時刻未定の開催の時刻は書かない");
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(all)) errors.push("メールアドレスは書かない");
  for (const b of body.filter((b) => b.type === "p")) {
    if (/^\*\*[^*]{1,12}\*\*\s*[:：]/.test(b.text)) errors.push(`「ラベル: 説明」を1行にしない(ラベルの行と、説明の行に分ける): ${b.text.slice(0, 40)}`);
    const s = sentences(b.text);
    if (s.length > 4) warnings.push(`段落が長め(${s.length}文)。スマホで読みやすいよう、3文までを目安に分ける: ${b.text.slice(0, 30)}…`);
  }
  const ends = body.filter((b) => b.type === "p").flatMap((b) => sentences(b.text)).map(ending);
  for (let i = 2; i < ends.length; i++) if (ends[i] && ends[i] === ends[i - 1] && ends[i] === ends[i - 2]) { warnings.push(`同じ文末「〜${ends[i]}」が3回続くところがあります(${i - 1}〜${i + 1}文目)`); break; }
  const bold = (all.match(/\*\*[^*]+\*\*/g) ?? []).length;
  if (bold > 20) warnings.push(`太字が${bold}か所。強調が多いと、どこも目立たなくなる`);

  // 写真が中にあるときは、出典にクレジット
  const srcText = blocks.slice(srcAt + 1).map(text).join("\n");
  if (srcAt >= 0 && !/写真/.test(srcText)) warnings.push("出典に、見出し画像のクレジット(「写真: …」)がありません");
  if (srcAt >= 0 && !/確認日/.test(srcText)) warnings.push("出典に確認日がありません");
  const srcItems = blocks.slice(srcAt + 1).flatMap((b) => b.items ?? [b.text ?? ""]);
  if (srcAt >= 0 && srcItems.some((x) => /https?:\/\//.test(x.replace(/\[[^\]]+\]\([^)]+\)/g, ""))))
    warnings.push("出典の URL は「[発行元「ページ名」](URL)」のテキストリンクにすると読みやすい");

  // ハッシュタグ
  if (!tags.length) errors.push("最後の行に「タグ: 神楽, …」がありません");
  else {
    if (!tags.includes("神楽")) errors.push("ハッシュタグに「神楽」がありません");
    if (tags.length > 5) errors.push(`ハッシュタグが${tags.length}個。5個までに`);
    if (tags.length < 3) warnings.push(`ハッシュタグが${tags.length}個。note公式の目安は3〜5個`);
  }
  return { errors, warnings };
}

export function dateFromPath(p) { return basename(p).match(/(\d{4}-\d{2}-\d{2})/)?.[1]; }

async function main() {
  const [cmd, file, ...rest] = process.argv.slice(2);
  const di = rest.indexOf("--date");
  const date = di >= 0 ? rest[di + 1] : dateFromPath(file ?? "");
  if (!["check", "html"].includes(cmd) || !file || !/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) {
    console.error("使い方: node scripts/note-body.mjs check|html drafts/note-YYYY-MM-DD-xxx.md [--date YYYY-MM-DD]");
    process.exit(2);
  }
  const md = readFileSync(file, "utf8");
  const pastTitles = existsSync("NOTE-LOG.md") ? loggedTitles(readFileSync("NOTE-LOG.md", "utf8"), date) : [];
  const { errors, warnings } = checkDraft(md, { date, pastTitles });
  if (cmd === "check" || errors.length) {
    for (const e of errors) console.log(`✗ ${e}`);
    for (const w of warnings) console.log(`△ ${w}`);
    console.log(errors.length ? `直すところ ${errors.length} 件(△は見直しの目安)` : `形はOK(△ ${warnings.length} 件は見直しの目安)`);
    process.exit(errors.length ? 1 : 0);
  }
  process.stdout.write(JSON.stringify({ ...toNoteHtml(md, { date }), warnings }) + "\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
