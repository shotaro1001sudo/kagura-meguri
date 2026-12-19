// トップの「これからの神楽」のテスト: 直近2か月だけをカードで出し、その先は月のボタン。地方のボタンで絞り込む
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import * as cheerio from "cheerio";
import { JSDOM } from "jsdom";

const read = (p) => readFileSync(p, "utf8");

export async function homeTests({ ok, section, OUT, build }) {
  section("トップ: これからの神楽(月ごと・地方の絞り込み)");
  const html = read(join(OUT, "index.html"));
  const $ = cheerio.load(html);
  // テストの基準日(2026-10-09): 開催のある月は 10月・11月・12月
  ok($("#list .mgroup").length === 2 && $("#list .mhead").map((_, h) => $(h).text()).get().join() === "10月,11月", "直近2か月(開催のある月)だけを、月の見出しつきで出す");
  const later = $(".later a").map((_, a) => ({ href: $(a).attr("href"), n: $(a).attr("data-n"), c: JSON.parse($(a).attr("data-c")), text: $(a).text() })).get();
  ok(later.length === 1 && later[0].href === "/month/2026-12.html" && later[0].text === "12月 2件" && later[0].c["中国"] === 2 && later[0].c["九州・沖縄"] === 0, "その先の月は、件数つきのボタンで、月のページへ", JSON.stringify(later));
  ok($("#list .card").length === 4 && !$("#list").text().includes("12月5日"), "一覧のカードは、直近2か月の分だけ");
  ok($(".regions:not(.prefs)").attr("hidden") !== undefined && $(".regions:not(.prefs) button").map((_, b) => $(b).text()).get().join() === "全国,中国,九州・沖縄", "地方のボタン(開催のある地方だけ)。JS が動くときだけ表示する");
  ok(!$('main a[href="/submit.html"]').length, "トップの一覧の途中に、投稿のボタンを置かない(入口は、メニューの「主催者の方へ」)");
  ok(!$("main select#f").length && !$("main").text().includes("月ごとに探す"), "都道府県の選択欄と、重複する「月ごとに探す」はなくした");

  // 地方のボタンの動き(ブラウザと同じように、ページのスクリプトを動かす)
  const dom = new JSDOM(html, { runScripts: "dangerously" });
  const d = dom.window.document;
  const visible = () => [...d.querySelectorAll("#list [data-r]")].filter((x) => !x.hidden && !x.closest(".mgroup").hidden).map((x) => x.dataset.r);
  const press = (r) => [...d.querySelectorAll(".regions:not(.prefs) button")].find((b) => b.textContent === r).click();
  ok(!d.querySelector(".regions:not(.prefs)").hidden, "JS が動くと、地方のボタンが出る");
  press("九州・沖縄");
  ok(visible().length > 0 && visible().every((r) => r === "九州・沖縄") && d.querySelector(".later a").hidden && d.querySelector(".laterwrap").hidden, "九州・沖縄: 九州の開催だけになり、該当のない先の月は隠れる", visible().join());
  ok([...d.querySelectorAll(".mgroup")].filter((m) => m.hidden).length === 1, "該当のない月は、見出しごと隠れる");
  press("中国");
  ok(visible().every((r) => r === "中国") && !d.querySelector(".later a").hidden && d.querySelector(".later a span").textContent === "2件", "中国: 先の月の件数も、その地方の数になる");
  press("全国");
  ok(visible().length === 4 && d.querySelector(".later a span").textContent === "2件" && d.querySelector(".regions:not(.prefs) button[aria-pressed=true]").textContent === "全国", "全国に戻すと、元の表示になる");
  dom.window.close();

  section("メインメニュー(探し方で並べる)");
  const navOf = (p) => { const q = cheerio.load(read(join(OUT, p))); return q(".top nav a").map((_, a) => ({ t: q(a).text(), h: q(a).attr("href"), c: q(a).attr("aria-current") })).get(); };
  ok(navOf("index.html").map((x) => x.t).join() === "開催予定,日付・会場・キーワードから探す,地図で探す,種類で探す,神楽の好み診断,神楽を初めて観る方へ,神楽の歴史,主催者の方へ,広告・協賛", "メニューは「開催予定・日付・場所で探す・地図で探す・種類で探す・神楽の好み診断・神楽を初めて観る方へ・神楽の歴史・主催者の方へ・広告・協賛」");
  { const q = cheerio.load(read(join(OUT, "index.html"))); ok(q(".top nav a").toArray().every((a) => q(a).children().length === 2 && q(a).children().first().is('svg.ni[aria-hidden="true"]') && q(a).children().last().is("span") && q(a).find("span").text().length > 0), "メニューの各項目は、絵(読み上げない)と文字(スマホ・タブレットの開くメニューでは、絵と文字のカード)"); }
  ok(!/data-guide/.test(read(join(OUT, "index.html"))) && !/a\[data-guide\]/.test(read("scripts/style.css")), "「神楽を初めて観る方へ」のタブは、ほかのタブと同じ見た目(枠で目立たせない)");
  const cur = (p) => navOf(p).filter((x) => x.c).map((x) => `${x.t}:${x.c}`).join();
  ok(cur("index.html") === "開催予定:page" && cur("organizers.html") === "主催者の方へ:page" && cur("submit.html") === "主催者の方へ:true" && cur("calendar.html") === "日付・会場・キーワードから探す:page" && cur("weekend.html") === "日付・会場・キーワードから探す:true" && cur("this-month.html") === "日付・会場・キーワードから探す:true" && cur("month/2026-11.html") === "日付・会場・キーワードから探す:true" && cur("kagura/index.html") === "種類で探す:page" && cur("guide.html") === "神楽を初めて観る方へ:page", "今いる場所: そのページなら page、日付の各ページでは「日付・会場・キーワードから探す」を true で示す", ["weekend.html", "this-month.html", "month/2026-11.html"].map(cur).join(" / "));
  ok(cur("quiz.html") === "神楽の好み診断:page" && cur("sponsor.html") === "広告・協賛:page" && cur("pr/sample.html") === "広告・協賛:true", "今いる場所: 好み診断・広告協賛(記事広告の見本も)");
  const cal = cheerio.load(read(join(OUT, "calendar.html")));
  ok(cal("#finder").attr("hidden") !== undefined && cal('#finder [data-w]').map((_, b) => cal(b).text()).get().join() === "すべて,今週末,今月,来月,日付を指定" && cal("#region option").first().text() === "全国" && cal("#pref option[data-r]").length > 0 && cal("#cal").length === 0, "「日付・場所で探す」: いつ(すべて・今週末・今月・来月・日付を指定)と、どこ(地方・都道府県)で探す。JS が動くときだけ出す");
  {
    const evJson = read(join(OUT, "events.json"));
    const fd = new JSDOM(read(join(OUT, "calendar.html")), { runScripts: "dangerously", url: "https://kagurameguri.jp/calendar.html?when=range&from=2026-10-01&to=2026-11-30&pref=%E5%BA%83%E5%B3%B6%E7%9C%8C", beforeParse(w) { w.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(evJson)) }); } });
    await new Promise((r) => setTimeout(r, 30));
    ok(fd.window.document.getElementById("weekend-empty").hidden, "検索結果がある場合は空結果専用の週末案内を出さない");
    // 結果に出た各地域を、リンク先の開催からも確認
    const byId = Object.fromEntries(JSON.parse(evJson).map((x) => [x.id, x]));
    const D = fd.window.document, items = () => [...D.querySelectorAll("#results li.card")].map((li) => byId[li.querySelector("h3 a").getAttribute("href").slice(8, -5)]?.prefecture || "?");
    const all = JSON.parse(evJson).filter((x) => x.up);
    const exp = all.filter((x) => x.prefecture === "広島県" && (x.end || x.start).slice(0, 10) >= "2026-10-01" && x.start.slice(0, 10) <= "2026-11-30").length;
    ok(!D.getElementById("finder").hidden && D.getElementById("range").hidden === false && D.getElementById("region").value === "中国" && items().length === exp && exp > 0 && items().every((t) => t.includes("広島県")) && D.getElementById("count").textContent === `当てはまる開催 ${exp}件`, "URL の条件(期間・県)を戻し、当てはまる開催と件数を出す。県を選ぶと地方も合わせる", `${items().length}/${exp}`);
    ok([...D.querySelectorAll('#results li.card')].every(li=>{const f=[...li.querySelectorAll('.event-facts>div')].map(x=>x.textContent);return li.closest('ol.fcards')&&li.querySelector('.date b')&&li.querySelectorAll('.date small').length===2&&li.querySelectorAll('h3 a').length===1&&li.querySelector('.hit-when').textContent.includes('広島県')&&f.length===1&&f[0].startsWith('会場:')&&li.querySelectorAll('.tag,.sl,.comparison-facts').length===0&&!/料金|予約/.test(li.textContent)}), '検索結果は1件ずつカード: 日付・公演名・会場に開催地と時刻の欄を添える');
    const rg = D.getElementById("region"); rg.value = "九州・沖縄"; rg.dispatchEvent(new fd.window.Event("change"));
    ok(D.getElementById("pref").value === "" && [...D.querySelectorAll("#pref option[data-r]")].every((o) => o.hidden === (o.dataset.r !== "九州・沖縄")) && items().every((t) => !t.includes("広島県")) && /region=/.test(fd.window.location.search) && !/pref=/.test(fd.window.location.search), "地方を変えると、都道府県の選択肢をその地方だけにし、条件を URL に残す", fd.window.location.search);
    [...D.querySelectorAll("[data-w]")].find((b) => b.dataset.w === "all").click(); rg.value = ""; rg.dispatchEvent(new fd.window.Event("change"));
    ok(items().length === all.length && D.getElementById("range").hidden && fd.window.location.search === "", "「すべて」「全国」に戻すと、開催予定がすべて出る");
    const kw = D.getElementById("keyword");
    ok(!D.getElementById("panel-kw").hidden && !D.getElementById("panel-dp").hidden, "日付・場所とキーワードを同時に指定できる");
    const search = (text) => { kw.value = text; kw.dispatchEvent(new fd.window.Event("input")); };
    search("高千穂 神楽殿");
    ok(items().length === 1 && D.querySelector('#results a').getAttribute('href') === '/events/t-full.html', "名称と会場をまたぐ複数語のAND検索");
    search("西臼杵郡");
    ok(items().length === 1, "市町村名で検索できる");
    search("通年の観光神楽");
    ok(items().length === 1, "公開説明に記載された語も検索対象");
    search("高千穂　神楽殿");
    ok(items().length === 1, "全角スペースも複数語の区切りとして扱う");
    const prefecture = D.getElementById('pref'); prefecture.value = '広島県'; prefecture.dispatchEvent(new fd.window.Event('change'));
    search("高千穂");
    ok(items().length === 0 && new URL(fd.window.location.href).searchParams.get("pref") === "広島県", "キーワードと開催地が両方合う場合だけ出す");
    prefecture.value = ""; rg.value = ""; rg.dispatchEvent(new fd.window.Event("change"));
    D.querySelector('[data-w="month"]').click();
    ok(items().length === 0 && kw.value === "高千穂", "10月に限定すると11月の公演は出ない");
    D.querySelector('[data-w="next"]').click();
    ok(items().includes("宮崎県") && kw.value === "高千穂", "11月に変えると同じ語で公演が見つかる");
    search("該当しない語");
    ok(items().length === 0 && D.getElementById('count').textContent.includes('キーワード'), "0件時は条件変更を案内");
    D.getElementById('reset').click();
    ok(kw.value === '' && items().length === all.length && fd.window.location.search === '', "リセットでキーワード・日付・地域をすべて解除");
    search('<img src=x onerror=alert(1)>');
    ok(D.querySelectorAll('#results img').length === 0, "検索入力をHTMLとして結果へ挿入しない");
    const savedUrl = 'https://kagurameguri.jp/calendar.html?q='+encodeURIComponent('高千穂　神楽殿')+'&when=range&from=2026-11-01&to=2026-11-30&pref='+encodeURIComponent('宮崎県');
    const restored = new JSDOM(read(join(OUT, 'calendar.html')), { runScripts:'dangerously', url:savedUrl, beforeParse(w){w.fetch=()=>Promise.resolve({ok:true,json:()=>Promise.resolve(JSON.parse(evJson))});} });
    await new Promise((r)=>setTimeout(r,30));
    ok(restored.window.document.getElementById('keyword').value === '高千穂　神楽殿' && restored.window.document.querySelectorAll('#results li').length === 1 && restored.window.document.getElementById('from').value === '2026-11-01' && restored.window.document.getElementById('pref').value === '宮崎県' && new URL(restored.window.location.href).searchParams.get('q') === '高千穂　神楽殿', "共有・戻る時にキーワード・日程・県を復元");
    restored.window.close();
    const troupeData = [{ ...all[0], name: 'ＡＢＣ公演', description: '出演：御嶽神楽団', up:true }];
    const normalized = new JSDOM(read(join(OUT,'calendar.html')), {runScripts:'dangerously',url:'https://kagurameguri.jp/calendar.html?q=abc',beforeParse(w){w.fetch=()=>Promise.resolve({ok:true,json:()=>Promise.resolve(troupeData)});}});
    await new Promise((r)=>setTimeout(r,30));
    const ND = normalized.window.document, NK = ND.getElementById('keyword');
    ok(ND.querySelectorAll('#results li').length === 1, '全角英字・英字の大小を区別せず検索');
    NK.value='御嶽神楽団'; NK.dispatchEvent(new normalized.window.Event('input'));
    ok(ND.querySelectorAll('#results li').length === 1, '公開説明に掲載された神楽団名で検索');
    NK.value='未確定の入力'; NK.dispatchEvent(new normalized.window.InputEvent('input',{isComposing:true}));
    ok(ND.querySelectorAll('#results li').length === 1, '日本語IME変換中は結果を変更しない');
    NK.dispatchEvent(new normalized.window.CompositionEvent('compositionend'));
    ok(ND.querySelectorAll('#results li').length === 0, '日本語IMEの入力確定時に結果を更新');
    normalized.window.close();
    // 終了した開催も探せる(2026-11-18 運営者の依頼): 「終了した開催も含める」のチェック。初めはオフ。すべての終了した開催を、これからの開催の後ろに新しい順で
    {
      const evs = JSON.parse(evJson), past = evs.filter((x) => !x.up), upc = evs.filter((x) => x.up);
      const open = (url) => new JSDOM(read(join(OUT, 'calendar.html')), { runScripts: 'dangerously', url, beforeParse(w) { w.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(evJson)) }); } });
      const pd = open('https://kagurameguri.jp/calendar.html');
      await new Promise((r) => setTimeout(r, 30));
      const P = pd.window.document, box = P.getElementById('past'), change = () => box.dispatchEvent(new pd.window.Event('change'));
      ok(!!box && box.type === 'checkbox' && !box.checked && !!box.closest('#finder') && box.closest('label').textContent.trim() === '終了した開催も含める' && P.querySelectorAll('#results .rpast').length === 0 && P.querySelectorAll('#results li.card').length === upc.length, '「終了した開催も含める」は、初めはオフで、これからの開催だけを出す');
      box.checked = true; change();
      const pastCards = [...P.querySelectorAll('#results .rpast li.card')], starts = pastCards.map((li) => byId[li.querySelector('h3 a').getAttribute('href').slice(8, -5)]?.start ?? '');
      ok(past.length > 0 && pastCards.length === past.length && starts.every((s, i) => i === 0 || s <= starts[i - 1]) && pastCards.every((li) => li.classList.contains('past') && /^\d{4}年の開催\(終了\)$/.test(li.querySelector('.past-note')?.textContent ?? '') && li.querySelectorAll('.event-facts>div').length === 1)
        && P.querySelectorAll('#results .rgroup:not(.rpast) li.card.past').length === 0
        && P.querySelectorAll('#results .rgroup:not(.rpast) li.card').length === upc.length && P.getElementById('count').textContent === `これからの開催 ${upc.length}件・終了した開催 ${past.length}件` && new URL(pd.window.location.href).searchParams.get('past') === '1',
      'チェックすると、終了した開催をすべて、これからの開催の後ろに「終了した開催」として新しい順に出し、年を添える。条件を URL に残す', P.getElementById('count').textContent);
      const k = P.getElementById('keyword'); k.value = '終了した神楽'; k.dispatchEvent(new pd.window.Event('input'));
      ok(P.querySelectorAll('#results li.card').length === 1 && P.querySelectorAll('#results .rpast li.card').length === 1 && P.querySelector('#results .rpast').open, 'キーワードでも終了した開催を探せる(これからの開催がなければ、終了した開催の欄を開いて出す)');
      box.checked = false; change();
      ok(P.querySelectorAll('#results li.card').length === 0 && P.getElementById('count').textContent.includes('「終了した開催も含める」'), 'オフに戻すと、終了した開催は出ない。0件のときは「終了した開催も含める」で探せることを知らせる');
      box.checked = true; change(); P.getElementById('reset').click();
      ok(!box.checked && !/past=/.test(pd.window.location.search), 'リセットで、終了した開催のチェックも外す');
      pd.window.close();
      const rd = open('https://kagurameguri.jp/calendar.html?q=' + encodeURIComponent('終了した神楽') + '&past=1');
      await new Promise((r) => setTimeout(r, 30));
      ok(rd.window.document.getElementById('past').checked && rd.window.document.querySelectorAll('#results .rpast li.card').length === 1, '共有・戻るときに、URL の past=1 から「終了した開催も含める」を戻す');
      rd.window.close();
    }
    // Empty dated-event results must not imply there are no recurring performances.
    let finishEmpty;
    const emptyDom = new JSDOM(read(join(OUT, 'calendar.html')), {runScripts:'dangerously',url:'https://kagurameguri.jp/calendar.html?when=weekend&region='+encodeURIComponent('中国')+'&pref='+encodeURIComponent('島根県'),beforeParse(w){w.fetch=()=>new Promise(resolve=>{finishEmpty=resolve;});}});
    const E=emptyDom.window.document, hint=E.getElementById('weekend-empty');
    ok(hint.hidden, '週末案内: 読込中を空結果として扱わない');
    finishEmpty({ok:true,json:()=>Promise.resolve([])});
    await new Promise(r=>setTimeout(r,30));
    ok(!hint.hidden && E.getElementById('count').textContent.includes('日付付きの公演情報') && hint.textContent.includes('主催者の最新案内'), '週末の空結果: 掲載範囲を明示し定期公演を確定開催と扱わない');
    const next=hint.querySelector('a'); next.focus();
    ok(next.getAttribute('href')==='/weekend.html' && E.activeElement===next && E.getElementById('pref').value==='島根県' && emptyDom.window.location.search.includes('when=weekend'), '週末の案内リンクはキーボード操作可能で検索条件を変更しない');
    E.querySelector('[data-w="month"]').click();
    ok(hint.hidden,'今月の空結果では週末専用の案内を表示しない');
    E.querySelector('[data-w="weekend"]').click(); E.getElementById('keyword').value='神楽'; E.getElementById('keyword').dispatchEvent(new emptyDom.window.Event('input'));
    ok(hint.hidden,'週末選択後もキーワード検索では週末専用案内を表示しない');
    E.getElementById('reset').click();
    ok(hint.hidden && emptyDom.window.location.search==='', 'リセットで週末案内も解除される');
    emptyDom.window.close();
    const failedDom=new JSDOM(read(join(OUT,'calendar.html')),{runScripts:'dangerously',url:'https://kagurameguri.jp/calendar.html?when=weekend',beforeParse(w){w.fetch=()=>Promise.reject(new Error('offline'));}});
    await new Promise(r=>setTimeout(r,30));
    ok(failedDom.window.document.getElementById('weekend-empty').hidden && failedDom.window.document.getElementById('count').textContent.includes('読み込めません'), '取得失敗は0件と区別し週末空結果案内を表示しない');
    failedDom.window.close();
    fd.window.close();
  }
  ok($("#menubtn").attr("hidden") !== undefined && $("#menubtn").attr("aria-controls") === "gnav" && $("#gnav").length === 1, "スマホのメニューのボタン: JS が動くときだけ出す(JS がなければ、メニューは常に見える)");
  const dm = new JSDOM(html, { runScripts: "dangerously" });
  const dd = dm.window.document, btn = dd.getElementById("menubtn"), nav = dd.getElementById("gnav");
  btn.click();
  const opened = btn.getAttribute("aria-expanded") === "true" && nav.classList.contains("open");
  dd.dispatchEvent(new dm.window.KeyboardEvent("keydown", { key: "Escape" }));
  ok(!btn.hidden && dd.documentElement.classList.contains("navjs") && opened && btn.getAttribute("aria-expanded") === "false" && !nav.classList.contains("open"), "ボタンでメニューが開き、Esc キーで閉じる(読み上げにも開閉の状態を伝える)");
  dm.window.close();

  section("開催ページ: 経路のボタン・あわせて観たい神楽");
  const evs = JSON.parse(read("tests/fixtures/events.test.json")).filter((e) => e.status === "published");
  const withMap = evs.find((e) => e.lat != null), noMap = evs.find((e) => e.lat == null);
  const pg = (e) => cheerio.load(read(join(OUT, `events/${e.id}.html`)));
  const wm = pg(withMap), route = wm('a[href*="google.com/maps"]');
  ok(route.length === 1 && route.text() === "地図・経路を見る" && route.closest(".keyinfo").length === 1 && route.attr("target") === "_blank" && wm("#map").length === 0, "地図・経路は、要点の会場の欄から Google マップで見る(ページ内に地図は置かない)");
  ok(!noMap || pg(noMap)('a[href*="google.com/maps"]').length === 0, "地図のない開催では、経路のボタンを出さない", noMap?.id);
  const rel = wm("h2").filter((_, h) => wm(h).text() === "あわせて観たい神楽");
  // 「ほかの探し方」(今週末・地図などへの近道)は別。開催を「ほかの〜」という見出しでいくつもの一覧に分けない
  ok(wm("h2").filter((_, h) => /^ほかの(?!探し方$)/.test(wm(h).text())).length === 0 && (rel.length === 0 || /・/.test(rel.next(".monthlist").find(".meta").first().text())), "関連の開催は「あわせて観たい神楽」の1つの一覧(各行に種類・県)", rel.next().text().slice(0, 80));
  ok(wm("h2").filter((_, h) => wm(h).text() === "ほかの探し方").next(".taglist").find('a[href="/weekend.html"], a[href="/map.html"]').length === 2, "開催ページの終わりに「ほかの探し方」(今週末・地図などへの近道)を置く");
  ok(/.crumbs li{display:flex;align-items:center}/.test(read("scripts/style.css")), "パンくずの、リンクと今のページ名の高さをそろえる");

  section("検索向け: タイトルの年・開催の構造化データ");
  const titleOf = (p) => cheerio.load(read(join(OUT, p)))("title").text();
  ok(titleOf("kagura/石見神楽.html").startsWith("石見神楽スケジュール2026") && titleOf("pref/広島県.html").startsWith("広島県の神楽スケジュール2026｜"), "神楽の種類・都道府県のページの題に、開催の年を入れる(「◯◯神楽 2026」で探す人に合わせる)", titleOf("kagura/石見神楽.html"));
  const ldOf = (id) => { const $e = cheerio.load(read(join(OUT, `events/${id}.html`))); return $e('script[type="application/ld+json"]').map((_, s) => JSON.parse($e(s).text())).get().flat().find((x) => x["@type"] === "Event"); };
  const full = ldOf("t-full"), xss = ldOf("t-xss");
  ok(!full.offers && !xss.offers, "自由記述料金から販売中・券種価格・販売URLを推測しない", JSON.stringify([full.offers, xss.offers]));

  // 開催が多いとき: 最初は8件まで出し、残りは「すべて見る」・地方・県で出す(JS がなければ、日付・場所で探すへ)
  const base = JSON.parse(read("tests/fixtures/events.test.json")).find((e) => e.status === "published" && e.prefecture === "広島県");
  const many = Array.from({ length: 13 }, (_, i) => ({ ...base, id: `t-many-${i}`, name: `多い月の神楽${i}`, start: `2026-10-${String(12 + i).padStart(2, "0")}T18:00`, end: undefined, prefecture: i < 10 ? "広島県" : i < 12 ? "岡山県" : "宮崎県", lat: undefined, lng: undefined }));
  const F = "tests/.tmp-home.json", D = "dist-test-home";
  writeFileSync(F, JSON.stringify(many));
  const r = build(F, D);
  const m = cheerio.load(read(join(D, "index.html")));
  ok(r.status === 0 && m("#list [data-r]").length === 13 && m("#list .ov").length === 5 && m("#showall").attr("href") === "/calendar.html" && m("#showall").text().includes("13件"), "最初は8件まで。残りは隠し、「すべて見る」(JS がなければ、日付・場所で探すへ)", r.stderr);
  const dom2 = new JSDOM(read(join(D, "index.html")), { runScripts: "dangerously" });
  const d2 = dom2.window.document, vis2 = () => [...d2.querySelectorAll("#list [data-r]")].filter((x) => !x.hidden);
  d2.getElementById("showall").click();
  ok(vis2().length === 13 && d2.getElementById("showall").parentNode.hidden, "「すべて見る」を押すと、残りも出て、ボタンは消える");
  [...d2.querySelectorAll(".regions:not(.prefs) button")].find((b) => b.textContent === "中国").click();
  const pfb = [...d2.querySelectorAll(".regions.prefs button")].filter((b) => !b.hidden).map((b) => b.textContent);
  ok(vis2().length === 12 && !d2.querySelector(".regions.prefs").hidden && pfb.join() === "すべての県,岡山県,広島県", "地方で絞ると、その地方の開催をすべて出し、県のボタンが出る(北から南の順)", pfb.join());
  [...d2.querySelectorAll(".regions.prefs button")].find((b) => b.textContent === "岡山県").click();
  ok(vis2().length === 2 && vis2().every((x) => x.dataset.p === "岡山県"), "県で絞り込める");
  [...d2.querySelectorAll(".regions:not(.prefs) button")].find((b) => b.textContent === "九州・沖縄").click();
  ok(d2.querySelector(".regions.prefs").hidden && vis2().length === 1, "開催のある県が1つだけの地方では、県のボタンを出さない");
  dom2.window.close();
  rmSync(F, { force: true }); rmSync(D, { recursive: true, force: true });
}
