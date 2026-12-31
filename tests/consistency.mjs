// ページ間のそろい方のテスト(総点検で決めた決まり)
//  - 日付のある開催の一覧の見出しは「開催予定」
//  - 開催ページ・定期公演ページの並び: 地図・経路 → あわせて観たい神楽 → 旅の準備(宿の案内) → 出典 → 広告
//  - ボタンの色: 朱の塗り=いちばん大事な操作、墨の塗り=選択中、灰の枠=そのほか、金茶=報酬が入るもの
//  - 件数の要約(「開催予定 3件 ・ 定期公演 1件」。0件は出さない)
//  - 見出しの階層(トップと月別の開催名は h3)
//  - 押しやすさ・折り返し(フッター・同意のチェックボックス)、使われなくなった CSS がない
//  - 面・チップ・角の丸みの基準、文の折り返し、パンくず、くり返さない注意書き、月の区切り(2026-11-12 の全体の整理)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as cheerio from "cheerio";
import { JSDOM } from "jsdom";

const read = (p) => readFileSync(p, "utf8");

export function consistencyTests({ ok, section, OUT, build }) {
  const page = (p) => cheerio.load(read(join(OUT, p)));
  const h2s = ($) => $("main h2:not(.sr)").map((_, h) => $(h).text().trim()).get();

  section("そろい方: 一覧の見出し・件数の要約");
  const home = page("index.html"), wk = page("weekend.html"), kg = page("kagura/石見神楽.html"), pf = page("pref/島根県.html");
  ok(h2s(home)[0] === "開催予定" && /^開催予定(\(\d+件\))?$/.test(h2s(wk)[0]) && h2s(kg).includes("開催予定") && h2s(pf).includes("開催予定"), "日付のある開催の一覧の見出しは「開催予定」(トップ・今週末・種類・県)", [h2s(home)[0], h2s(wk)[0]].join(" / "));
  const all = ["index.html", "weekend.html", "this-month.html", "kagura/石見神楽.html", "pref/島根県.html", "pref/広島県.html"].flatMap((p) => h2s(page(p)));
  ok(!all.some((t) => /^(これからの開催|これからの神楽|開催・公演)/.test(t)), "古い見出し(これからの開催・これからの神楽・開催・公演)が残っていない", all.join(","));
  const kIndex = page("kagura/index.html")(".card .meta").first().text();
  ok(/^(開催予定 \d+件)?( ・ )?(定期公演 \d+件)?$/.test(kIndex) && !/ 0件| 件/.test(page("kagura/index.html")("main").text()), "種類の一覧の件数: 「開催予定 1件 ・ 定期公演 1件」の形。0件は出さない", kIndex);
  const lead = kg(".hero p").text();
  ok(/^(開催予定 \d+件|定期公演 \d+件|開催予定 \d+件 ・ 定期公演 \d+件|開催予定はありません)$/.test(lead) && lead !== "開催予定の公演", "種類・県のページの見出しの下は、件数に合わせた文", lead);
  ok(/^(開催予定|定期公演)/.test(pf(".hero p").text()), "県のページの見出しの下も、件数の文", pf(".hero p").text());

  section("そろい方: 開催ページ・定期公演ページの並び");
  // 並びの目印: 会場の欄の地図への案内(要点の表)・宿の案内・本文の列(d-rest)・あわせて観たい神楽
  const orderOf = (p) => {
    const h = read(join(OUT, p));
    const at = (re) => { const m = h.search(re); return m < 0 ? null : m; };
    return { map: at(/class="tomap"/), source: at(/class="d-rest"/), stay: at(/class="(aff )?stay|class="aff"|class="afflist/), related: at(/<h2>あわせて観たい神楽<\/h2>/) };
  };
  const ev = JSON.parse(read("tests/fixtures/events.test.json")).find((e) => e.status === "published" && e.lat != null && e.start >= "2026-10-10");
  const o = orderOf(`events/${ev.id}.html`);
  // 2026-12-20 運営者の依頼: 「あわせて観たい神楽」は要点のまとまりの最後(スマホで、旅の準備の枠より先に見える)
  ok(o.map != null && o.map < o.source && (o.stay == null || (o.map < o.stay && o.stay < o.source)) && (o.related == null || (o.map < o.related && o.related < o.source && (o.stay == null || o.related < o.stay))), "開催ページ: 要点(会場の欄の地図・経路) → あわせて観たい神楽 → 旅の準備(宿の案内) → 出典・ガイドの案内 の順", JSON.stringify(o));
  const r = orderOf("regular/r-weekly.html");
  ok(r.map != null && r.map < r.source && (r.stay == null || (r.map < r.stay && r.stay < r.source)) && r.related != null && r.map < r.related && r.related < r.source && (r.stay == null || r.related < r.stay), "定期公演ページも、要点のあとに「あわせて観たい神楽」、そのあとに旅の準備(宿の案内)", JSON.stringify(r));

  section("そろい方: 見出しの階層・押しやすさ・古い CSS");
  ok(home("#list .card h3").length > 0 && !home("#list h4,.mgroup").length && page("month/2026-11.html")(".card h3").length > 0, "トップと月別は同じ階層で公演名を出す");
  const css = home("style").first().html();
  ok(/footer a\{[^}]*white-space:nowrap/.test(css) && /footer a\{[^}]*display:inline-block/.test(css), "フッターのリンクは、語の途中で折り返さない");
  ok(/\.consent input\{[^}]*width:20px;height:20px/.test(css), "同意のチェックボックスは、押しやすい大きさ(20px)");
  ok(!/\.datenav|\.filters\{/.test(css) && !/\.card h3\b/.test(css.replace(/:is\(h3,h4\)/g, "")), "使われなくなった CSS(.datenav・.filters)が残っていない");
  ok(/@media\(max-width:560px\)\{\.home-hero:before\{inset:-40px 0 auto\}/.test(css), "スマホでは、トップの背景の光を画面の幅に収める");
  ok(page("404.html")('main a[href="/"]').text() === "開催予定を見る", "404 のボタンは、メニューの名前(開催予定)にそろえる");

  // ボタンの色の意味(2026-12-20 運営者の決定。DESIGN.md「ボタンの色」): 朱の塗り=いちばん大事な操作、墨の塗り=選択中、灰の枠=そのほか、金茶=報酬が入るもの
  section("そろい方: ボタンの色の意味");
  const editionHref = home('link[rel="stylesheet"][href^="/edition-"]').attr("href");
  const ed = read(join(OUT, editionHref)).replace(/\/\*[\s\S]*?\*\//g, "");
  const both = css + "\n" + ed;
  const decl = (src, sel) => [...src.matchAll(new RegExp(`(?:^|[}\\n])\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`, "g"))].map((m) => m[1]).join(";");
  ok(/--ad:var\(--ac2\)/.test(css) && /\.trip-option a \{[^}]*border:1px solid var\(--ad\);[^}]*color:var\(--ad\)/.test(ed) && /\.trip-option a:hover \{[^}]*background:var\(--ad\)/.test(ed), "宿の広告のボタンは金茶(--ad)の枠と文字。押したときも金茶");
  ok(/main a\[rel~="sponsored"\],\.sponsor-slot a \{[^}]*color:var\(--ad\)/.test(ed) && /\.btn\[rel~="sponsored"\] \{[^}]*border-color:var\(--ad\)/.test(ed) && /\.strip-card small \{[^}]*color:var\(--ad\)/.test(ed) && /\.pick a,\.pick\.has-img a \{[^}]*color:var\(--ad\)/.test(ed), "報酬が入るリンク(rel=sponsored・協賛枠・PR帯・ふるさと納税の商品)は金茶");
  const plain = [".info .tomap,.info .tocal", "sup.cite a", ".planning-nearby .nearby-sub>.nearby-more,.planning-nearby .nearby-sub>.pc-more>summary"].map((sel) => decl(both, sel));
  ok(plain.every((d) => /color:var\(--ac\)/.test(d) && !/--ac2|--ad/.test(d)), "広告でないリンク(地図・カレンダー・出典の番号・ほかの都道府県から探す)に金茶を使わない");
  ok(/\.finder \.regions button\[aria-pressed=true\] \{ background:var\(--fg\)/.test(ed) && /:is\(\.guide,\.history\) \.gnav a\[aria-current\]\{background:var\(--fg\)/.test(css), "選んでいる項目・今いる場所は墨の塗り(朱の塗りは主ボタンだけ)");
  ok(/\.until\.soon\{color:var\(--ac\)\}/.test(css) && !/\.until[^{]*\{[^}]*background:var\(--ac\)/.test(css) && /\.hero span\.tag \{[^}]*border-color:transparent[^}]*background:none/.test(ed), "押せない印(本日開催・開催までの日数・定期公演)は、朱の塗りや枠でボタンに見せない(2026-12-20 運営者の指摘)");
  ok(/\.keyinfo \.info th \{ color:var\(--mut\)/.test(ed) && /\.rep\{color:var\(--mut\)\}/.test(css) && /\.reg \.date b\{color:var\(--mut\)\}/.test(css) && /\.tag\{[^}]*color:var\(--mut\)/.test(css) && /\.card:has\(\.date\)::after \{[^}]*border:solid var\(--mut\)/.test(ed), "押せない文字(要点の表の見出し・定例開催・定期公演の日・札・カードの矢印)は金茶でなく薄い墨");
  ok(!/\.card\.reg\{[^}]*background/.test(css) && !/\.card\.reg[^{]*\{[^}]*background/.test(ed), "定期公演のカードに金茶の地を付けない(広告のボタンの地と見分ける。2026-12-20 運営者の決定)");
  ok(/\.btn\.ghost\{background:var\(--card\)/.test(css) && /\.index-links a \{[^}]*color:var\(--fg\)/.test(ed), "線だけのボタンは、チップと同じ面の地・墨の文字");
  const disc = page("disclaimer.html")("main").text();
  ok(disc.includes("自動で作る一覧・検索・フィード") && disc.includes("日付・会場・キーワードでの検索") && !disc.includes("月別のページ、カレンダー、"), "免責事項: 自動で作るものの名前が、今の機能(日付・場所での検索)に合っている");
  section("そろい方: 面・チップ・角の丸みの基準(全ページ共通)");
  const src = read("scripts/style.css").replace(/\r\n/g, "\n");
  const list = (s) => s.split(/,\s*/).map((x) => x.trim());
  const tokens = (src.match(/:root\{(--radius:[^}]*)\}/) ?? [])[1] ?? "";
  ok(["--radius:14px", "--radius-s:10px", "--pill:999px", "--edge:", "--shadow:", "--tap:44px"].every((t) => tokens.includes(t)) && (src.match(/--radius:/g) ?? []).length === 1, "形の基準(角の丸み・面の枠と影・押せる高さ)は、style.css の先頭の1か所で決める", tokens);
  const panel = (src.match(/:where\(([^{]*)\)\{border:1px solid var\(--edge\);border-radius:var\(--radius\);background:var\(--card\);box-shadow:var\(--shadow\)\}/) ?? [])[1] ?? "";
  ok([".card", ".keyinfo", ".stay", ".aff", ".finder", ".form fieldset", ".gcard", ".fig", ".era", ".faq details"].every((s) => list(panel).includes(s)), "面(カード・要点の枠・宿の案内・検索の枠・フォーム・ガイドのカードなど)の枠・角・影・地色は、1つの決まりにまとめる", panel);
  const radii = [...src.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(?<![-\w])border-radius:([^;}]+)/g)].map((m) => m[1].trim());
  const odd = [...new Set(radii.filter((v) => !/^(var\(--(radius|radius-s|radius-img|pill)\)|50%|0|2px|4px)$/.test(v)))];
  ok(odd.length === 0, "角の丸みは基準の値(面・小さな角・丸・広告や商品の画像)を使う(小さな印の 2px・4px だけ別)", odd.join(" / "));
  // 2026-11-15 の監査: 広告・商品の画像の角と影は、--radius-img・--shadow-img の1か所で決める(バナーごとに 8px や影を書かない)
  ok(/--radius-img:8px/.test(tokens) && /--shadow-img:/.test(tokens) && !radii.includes("8px") && !/box-shadow:0 1px 3px rgb\(0 0 0\/\.12\)/.test(src.replace(/:root\{[^}]*\}/, "")), "広告・商品の画像の角と影は、--radius-img・--shadow-img を使う");
  ok(!/font-weight:(600|700|bold)/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "太字は 500 まで(600・700 は使わない)");
  // 2026-11-15 運営者の依頼「余白を見やすく整理」「行間・冒頭の説明の文字を統一」: 余白は3段階、行間は5つの基準だけ
  const css0 = src.replace(/\/\*[\s\S]*?\*\//g, "");
  ok(/:root\{--sp-1:16px;--sp-2:40px;--sp-3:64px;--lh-body:1\.95;--lh-lead:1\.9;--lh-sub:1\.8;--lh-ui:1\.6;--lh-head:1\.5\}/.test(css0) && /@media\(max-width:560px\)\{:root\{--sp-2:32px;--sp-3:52px\}\}/.test(css0), "余白(3段階)と行間(5つ)の基準は、style.css の1か所で決める(スマホは余白を少し詰める)");
  ok(/(^|\})h2\{[^}]*margin:var\(--sp-3\) 0 20px/m.test(css0) && [".aff", ".stay", ".more-picks", ".planning-section", ".pr-strip"].every((c) => new RegExp(`(^|\\})\\${c}\\{margin:var\\(--sp-2\\) 0[;}]`, "m").test(css0)) && /\.kagura-folds\{margin:var\(--sp-2\)/.test(css0) && /\.mhead\{[^}]*margin:var\(--sp-2\)/.test(css0) && !/(^|\})(\.aff|\.stay|\.more-picks|\.pr-strip)\{margin:\d/m.test(css0), "見出し(h2)の上は --sp-3、宿・体験・本・旅の手配などの枠と枠のあいだは --sp-2(数字を直接書かない)");
  const lhs = [...new Set([...css0.matchAll(/line-height:([^;}]+)/g)].map((m) => m[1].trim()))].filter((v) => !/^var\(--lh-(body|lead|sub|ui|head)\)$/.test(v) && !["0", "1", "1.2", "1.3", "1.35", "2", "2.4"].includes(v));
  ok(lhs.length === 0, "行間は基準(--lh-*)を使う(画像の 0・記号の 1・大きな日付・縦書き・フッターのリンクの間隔・英語の大見出しだけ別)", lhs.join(" / "));
  ok([".lead", ".desc-lead", ".olead"].every((c) => new RegExp(`(^|\\})\\${c}\\{[^}]*font-size:var\\(--fs-l\\);line-height:var\\(--lh-lead\\);margin:12px 0 24px`, "m").test(css0)), "冒頭の説明(県・各神楽・月の .lead、公演の .desc-lead、主催者・協賛の .olead)は、同じ大きさ・行間・間隔");
  // 協賛・主催者・運営者情報・周辺体験の本文も、ことばの切れ目で折り返す(文字の途中で折り返さない)
  ok(["sponsor.html", "organizers.html", "about.html", "experiences.html"].every((p) => page(p)("main .prose p .bw, main p .bw").length >= 1), "協賛・主催者・運営者情報・周辺体験の本文は、ことばの切れ目で折り返す(.bw)");
  const chip = (src.match(/:is\(([^{]*)\)\{display:inline-flex;align-items:center;min-height:var\(--tap\)/) ?? [])[1] ?? "";
  ok([".chip", ".taglist .tag", ".regions button"].every((s) => list(chip).includes(s)) && !/pref-month-nav|viewing-preparation/.test(src), "チップ(月・種類・県・絞り込み)は、どのページでも同じ形・高さ 44px(広島県の「開催月から探す」「観覧前に確認」は 2026-11-15 に削除したので、その CSS も残さない)", chip);
  ok(/a\.tag,[^{]*\.info \.tomap,\.info \.tocal[^{]*\)::after\{content:"";position:absolute;[^}]*height:var\(--tap\)/.test(src), "小さな札・地図やカレンダーへのリンクは、見た目は小さいまま、押せる範囲を 44px に広げる");
  const phrase = (src.match(/:is\(([^{]*)\)\{word-break:auto-phrase\}/) ?? [])[1] ?? "";
  ok(["h1", "h3", "button", ".btn", ".info .vn", ".monthlist a"].every((s) => list(phrase).includes(s)) && !list(phrase).some((s) => ["td", "dd", "li", "small", ".meta", "a", "figcaption", ".event-facts"].includes(s)), "文節で折り返すのは、見出し・公演名・会場名・ボタン・短いラベルだけ(本文・一覧の長い値・箇条書きは字単位で詰め、スマホで行数を増やさない)", phrase);
  ok(/\.crumbs ol\{[^}]*flex-wrap:nowrap/.test(src) && /\.crumbs li\[aria-current\]\{[^}]*text-overflow:ellipsis/.test(src) && page("pref/島根県.html")(".crumbs li[aria-current]").length === 1, "パンくずは1行に収め、長い題は末尾を省く(今のページの項目に aria-current)");
  ok(/\.f-row>\.f\{[^}]*margin:0/.test(src) && /\.form legend\{[^}]*margin:0 0 14px/.test(src) && /\.fpanel\{display:grid;gap:18px\}/.test(src), "フォーム・検索の欄の間隔をそろえる(2列の欄だけ倍にならない。見出しと最初の欄・「いつ」と「どこ」がくっつかない)");
  ok(/@media\(max-width:560px\)\{[^@]*\.chiprow\{flex-wrap:nowrap;overflow-x:auto/.test(src) && page("pref/広島県.html")(".chiprow").length === 0, "チップの行(.chiprow)は、スマホでは1行にして横に送る(県のページには置かない)");
  // 広島県の一覧の冒頭: 公演検索(calendar.html の when / pref)への1行だけ。開催月の目次は出さない(2026-11-15 削除済み)。定期公演は検索に入らないと添える
  { const hi = page("pref/広島県.html"), links = hi(".pref-upcoming .pref-find a.chip").map((_, a) => hi(a).attr("href")).get(), pfn = "pref=" + encodeURIComponent("広島県");
    ok(links.length >= 1 && links.length <= 2 && links[0] === "/calendar.html?when=weekend&" + pfn && links.slice(1).every((h) => h === "/calendar.html?when=month&" + pfn || h === "/calendar.html?when=next&" + pfn) && hi(".pref-find").length === 1 && hi(".chiprow, .pref-month-nav").length === 0 && /\.pref-find\{[^}]*flex-wrap:wrap/.test(src), "広島県の一覧: 今週末・今月(月末で今月が空なら来月)の検索へのリンクを1行だけ置く。開催月の目次は復活させない", links.join(" "));
    ok(hi(".pref-upcoming a[href='#hiroshima-regular']").length === (hi("#hiroshima-regular").length ? 1 : 0) && (!hi("#hiroshima-regular").length || hi(".pref-find .meta").text() === "定期公演は含みません"), "広島県の一覧: 定期公演は検索に含まれないと書き、定期公演へ戻るリンクを残す");
    ok(page("pref/島根県.html")(".pref-find, .pref-upcoming").length === 0 && page("weekend.html")(".pref-find").length === 0, "検索の1行は広島県だけに出る(ほかの県・全国のページには出さない)");
    for (const h of links) {
      const w = new JSDOM(read(join(OUT, "calendar.html")), { runScripts: "dangerously", url: "https://kagurameguri.jp" + h, beforeParse(win) { win.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }); } }).window.document;
      ok(w.getElementById("pref").value === "広島県" && w.querySelector("[data-w][aria-pressed=true]").dataset.w === new URL("https://x" + h).searchParams.get("when"), "リンク先の検索ページが県と期間を復元する", h);
    } }
  // 2026-11-15 運営者の依頼「種類で探すの『地方から探す』が横に隠れていて分からない」→ 運営者が選んだ「格子のボタン」: スマホでは横に送らず2列に並べる
  ok(/@media\(max-width:560px\)\{[^@]*\.chiprow\.kagura-regions\{display:grid;grid-template-columns:1fr 1fr;[^}]*overflow:visible;[^}]*mask-image:none\}/.test(src) && /\.chiprow\.kagura-regions \.meta\{grid-column:1\/-1/.test(src) && /\.chiprow\.kagura-regions \.chip\{justify-content:center/.test(src), "種類で探すの「地方から探す」は、スマホでは横に送らず、同じ大きさのボタンを2列に並べて全部見せる");
  ok(/@media\(max-width:560px\)\{[^@]*\.chiprow:is\(\.weekend-regions,\.tm-regions,\.month-regions\)\{display:grid;grid-template-columns:repeat\(3,1fr\);[^}]*overflow:visible;[^}]*mask-image:none\}/.test(src) && /\.chiprow:is\(\.weekend-regions,\.tm-regions,\.month-regions\) \.meta\{grid-column:1\/-1/.test(src), "今週末・今月・月別の「各県の全日程を見る」は、スマホでは横に送らず、県のボタンを3列に並べて全部見せる(2026-11-16 運営者の依頼)");
  ok(page("kagura/石見神楽.html")(".card .tag").length === 0 && page("pref/島根県.html")(".card .tag").length > 0 && page("index.html")(".card .tag").length > 0, "種類のページのカードでは、そのページの種類の札をくり返さない(県・トップでは出す)");
  // ヘッダー: 7つの項目が1行に収まる幅(1024px〜)だけ帯にし、それより狭い画面は「メニュー」ボタンにする(タブレットで2段に折れて崩れていた)
  ok(/@media\(max-width:1023px\)\{\s*\.navjs \.top \.wrap\{/.test(src) && /@media\(min-width:1024px\)\{\s*\.top nav\{[^}]*border-radius:var\(--pill\)/.test(src) && !/@media\(min-width:641px\)\{\s*\.top/.test(src) && /\.logo\{[^}]*white-space:nowrap/.test(src) && /@media\(max-width:360px\)\{\.logo\{/.test(src), "ヘッダー: メニューを帯にするのは 1024px から。狭い画面はメニューのボタン。小さなスマホでもロゴとボタンが折れない");
  // 書き損じの見張り: 値の途中に var( が食い込む(「1var(--radius-s)」)と、その宣言ごと捨てられて余白や枠が消える
  for (const f of ["scripts/style.css", "scripts/motion.css", "scripts/lib/sponsor.mjs"]) {
    const bad = read(f).match(/.{0,24}[0-9A-Za-z_]var\(.{0,16}/);
    ok(!bad, `${f}: CSS の値の途中に var( が食い込んでいない`, bad?.[0]);
  }
  ok(/\.ocards>li:last-child:nth-child\(odd\)\{grid-column:1\/-1\}/.test(src) && /\.cta-end,\.prose \.cta-end\{margin-top:40px\}/.test(src) && /\.opoints b\{[^}]*word-break:auto-phrase/.test(src), "要点・案内のカード: 奇数個のときに最後の1枚を半端な幅で残さない。題は文節で折る。末尾のボタンを前の塊にくっつけない");
  {
    const q = page("quiz.html");
    ok(q(".hero p").text().split("。").filter(Boolean).length === 1 && q("main > .lead").text().includes("登録は不要") && q("main > .lead").text().includes("まだ分からない") && q(".page-notes").length === 0, "診断: 見出しの下は一文だけ。回答を送らないことは、はじめるボタンのそばに書く(ページの下の注記にしない)", q(".hero p").text());
    const a = page("about.html");
    const ah2 = a("main h2").map((_, h) => a(h).text()).get();
    ok(ah2.join("|") === "このサイトについて|掲載情報について|収益について" && (a("main").text().match(/出典の名前と確認した日/g) ?? []).length === 1, "運営者情報: 出典・更新・訂正の説明は「掲載情報について」の1か所にまとめる", ah2.join("|"));
    ok(a("table.info a.textlink[href='/contact.html']").length === 1 && /\.toc:not\(\.gnav\)/.test(src) && /\.toc a\{[^}]*min-height:var\(--tap\)/.test(src), "連絡先のリンクと、英語ガイドの目次のリンクも、押せる範囲を 44px に(目次はほかの面と同じ枠)");
    ok(read("scripts/build.mjs").replace(/\r\n/g, "\n").includes('${performanceInfo(x, status)}\n${regular ? bookingFlowHtml(x) : noteBlock(x)}\n') && !/<div class="d-rest">\n\$\{noteBlock\(x\)\}/.test(read("scripts/build.mjs").replace(/\r\n/g, "\n")), "開催ページ: 「この開催のポイント」は、公演情報のすぐあと(スマホで、宿や旅の案内の列より先)に出す");
    const o = page("organizers.html");
    const sendLead = o("main h2").filter((_, h) => o(h).text() === "送り方").next("p").text();
    ok(sendLead.length > 0 && !sendLead.includes("SNS") && o(".oway").first().find("details.tech li").length === 4 && o(".oway").first().text().includes("SNSの自動巡回は行っていません"), "主催者の方へ: 「送り方」は3つの方法を先に見せ、SNS の投稿の決まりは1件ずつの送り方の中にまとめる", sendLead);
  }

  section("そろい方: くり返さない注意書き・月の区切り・今週末の地域");
  const RD = "dist-test-readability";
  const rb = build("tests/fixtures/events.readability.json", RD, { REGULAR_FILE: "tests/fixtures/regular.readability.json" });
  ok(rb.status === 0, "読みやすさの確認用データでビルドできる", rb.stderr);
  if (rb.status === 0) {
    const rd = (p) => cheerio.load(read(join(RD, p)));
    const oct = rd("events/rd-oct.html"), nov = rd("events/rd-nov.html"), nov2 = rd("events/rd-nov2.html");
    ok(oct(".keyinfo .unknown-note").length === 1 && !oct(".desc-lead").text().includes("ご確認ください") && oct(".desc-lead").text().includes("観覧は無料です。") && oct('meta[name="description"]').attr("content").length > 0, "要点の表の下に確認のお願いを出すページでは、説明文の末尾の同じお願いをくり返さない(説明のほかの文は残す)", oct(".desc-lead").text());
    ok(nov(".keyinfo .unknown-note").length === 0 && nov(".desc-lead").text().endsWith("出発前に公式情報をご確認ください。"), "未確認の欄がないページでは、説明文のお願いをそのまま出す(確認のお願いが1つもないページにしない)", nov(".desc-lead").text());
    ok(nov2(".desc-lead").text() === "演目は変更される場合があるため、出かける前に公式案内をご確認ください。", "その公演の事情を書いた文(演目の変更など)は、途中で切らずに残す", nov2(".desc-lead").text());
    const pf = rd("pref/島根県.html"), kg = rd("kagura/石見神楽.html");
    const heads = (q) => q("main .mhead").map((_, x) => q(x).text()).get().join();
    ok(heads(pf) === "10月,11月" && heads(kg) === "10月,11月" && pf("main p.mhead + .card").length === 2 && pf("main .card h3").length >= 3 && pf("main .card h4").length === 0, "県・種類のページの一覧は、月が変わるところに月の区切りを入れる(カードの見出しの段は h3 のまま)", heads(pf) + " / " + heads(kg));
    ok(rd("kagura/出雲神楽.html")("main .mhead").length === 0, "1か月だけの一覧には、月の区切りを入れない");
    const wk = rd("weekend.html");
    ok(wk(".weekend-regions.chiprow a.chip").length === wk(".weekend-regions a").length && wk(".weekend-regions a").length >= 1 && wk(".weekend-regions .meta").text() === "各県の全日程を見る", "今週末: 開催のある県は、チップの行で出す(行き先が各県の全日程であることを書く)");
    { const tm = rd("this-month.html"), hrefs = tm(".tm-regions a").map((_, a) => tm(a).attr("href")).get();
      ok(tm("main .d-top .card").length === 0 ? tm(".tm-regions").length === 0 : tm(".tm-regions.chiprow a.chip").length === hrefs.length && hrefs.length >= 1 && new Set(hrefs).size === hrefs.length && hrefs.every((h) => h.startsWith("/pref/")) && tm(".tm-regions .meta").text() === "各県の全日程を見る" && tm(".tm-regions").next().is(".dpage") && tm(".tm-regions").prev().is(".lead"), "今月: 今週末と同じく、説明の文のすぐ下に、開催のある県のチップの行(各県の全日程へ)を出す(2026-11-16 運営者の依頼)", hrefs.join(" ")); }
    // ---- 2026-11-12 の整理・その2: 用語の説明・長い値の行分け・ほかの探し方・月と種類の一覧 ----
    const terms = rd("events/rd-terms.html");
    const gloss = terms(".keyinfo .gloss dt").map((_, x) => terms(x).text()).get();
    ok(gloss.join("|") === "御初穂料・御神前(ご神前)|神楽宿(かぐらやど)" && terms(".keyinfo .gloss dd").first().text().includes("受付で納める") && oct(".gloss").length === 0 && terms('main a[href^="/guide.html"]').length === 0, "開催ページ: その開催に出てくる専門の言葉(御初穂料・神楽宿など)だけを、要点の枠の下で短く説明する(ガイドへのリンクは置かない)", gloss.join("|"));
    ok(rd("pref/宮崎県.html")(".card .gloss").length === 0 && rd("index.html")(".gloss").length === 0, "ことばの説明は、一覧のカードには出さない");
    // 2026-11-14 運営者の依頼: 日時の欄に、仮の終了(開始の2時間後)の注意書きは出さない。カレンダーの予定の説明には全文を入れる
    ok(terms(".calendar-notice").length === 0 && !terms("main").text().includes("入力用に仮の終了") && new URL(terms("a.tocal").attr("href")).searchParams.get("details").includes("公演の終了時刻ではありません"), "日時の欄にカレンダーの注意書きを出さない。カレンダーの予定の説明には全文を入れる");
    const regp = rd("regular/rd-regular.html");
    const feeLines = regp(".keyinfo tr").filter((_, tr) => regp(tr).find("th").text() === "料金").find(".line").map((_, x) => regp(x).text()).get();
    ok(feeLines.length === 3 && feeLines[0] === "昼の公演: おとな1,200円・こども500円(1回目の終了後に入るときは800円。こどもは300円)。" && feeLines.join("") === "昼の公演: おとな1,200円・こども500円(1回目の終了後に入るときは800円。こどもは300円)。夜の公演: おとな800円。おとなは高校生以上", "要点の表: 2文以上の値は文ごとに行を分ける(かっこの中の「。」では分けない。文言は1字も変えない)", JSON.stringify(feeLines));
    ok(regp(".info .sched-main").text() === "週末の夜 20:30〜と、日曜の昼 12:30〜" && regp(".info .sched-more").text() === "公演日は日程表のとおり。11月は金曜の夜も", "公演日時: かっこの中に「。」があっても、主な上演とかっこ内の補足に正しく分ける", regp(".info .sched-main").text() + " / " + regp(".info .sched-more").text());
    const ways = (q) => q("main h2").filter((_, h) => q(h).text() === "ほかの探し方").next(".taglist").find("a").map((_, a) => q(a).attr("href")).get();
    ok([oct, regp, pf, kg].every((q) => ["/weekend.html", "/this-month.html", "/calendar.html", "/map.html"].every((h) => ways(q).includes(h))) && ways(wk).length > 0 && !ways(wk).includes("/weekend.html"), "開催・定期公演・県・種類のページの終わりにも「ほかの探し方」を置く(今のページ自身へのリンクは出さない)");
    const mon = rd("month/2026-11.html");
    ok(mon(".month-regions.chiprow a.chip").length >= 1 && mon(".month-regions .meta").text() === "各県の全日程を見る" && mon(".lead a").length === 0 && !ways(mon).some((h) => h.startsWith("/month/")) && ways(mon).includes("/weekend.html") && mon("main h2").filter((_, h) => mon(h).text() === "ほかの月").length === 1, "月のページ: 県の並びはチップの行(今週末と同じ形)。月は「ほかの月」に、ほかの探し方には月を重ねない");
    const ki = rd("kagura/index.html");
    const regionsOf = ki(".kagura-region h2").map((_, h) => ki(h).text()).get();
    ok(regionsOf.length >= 2 && regionsOf.every((t) => t.endsWith("の神楽")) && ki(".kagura-regions.chiprow a.chip").length === regionsOf.length && ki(".kagura-region .cardgrid .card h3 a").length === ki("main .card").length && ki("main .card").length >= 3, "種類の一覧: 地方ごとの見出しで区切り、先頭に地方への近道を置く", regionsOf.join("|"));
    const hint = rd("submit.html")("#url-h").text();
    ok(hint.includes("公開投稿も受け付けます") && hint.includes("投稿そのもののURL") && hint.includes("https:// で始まるもの") && !hint.includes("内容と投稿元を確認してから掲載します"), "掲載の依頼: URL の欄の説明は、受け付けるもの・SNS の条件・https の3点(確認してから載せることは、ページの冒頭に1回)", hint);
  }
  const design = read("DESIGN.md");
  ok(/--radius/.test(design) && /--tap/.test(design) && !/影・角丸の大きな箱・グラデーションのボタンは使わない|1画面に1つまで|重い画像を足さない/.test(design) && /改善を止めるための決まりではありません/.test(design), "DESIGN.md が、今の見た目(面・チップ・基準の値)に合っている。今の形や運営の判断と合わない古い決まりを残さない");
  const motionDoc = read("MOTION.md");
  ok(!/REVEAL_SEL|スクロールで現れる|2px浮く/.test(motionDoc) && /ページの出現/.test(motionDoc), "MOTION.md が、今の動き(ページ単位の出現)に合っている");
}
