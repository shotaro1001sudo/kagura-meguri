import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createTripSearch, renderTripOptions, travelArea } from "../scripts/lib/trip-search.mjs";
import { searchBar, almanac } from "../scripts/lib/discovery.mjs";
import { contactForm, formScript } from "../scripts/lib/form.mjs";
import { SPONSOR_PLANS, SPONSOR_TOPIC } from "../scripts/lib/sponsor.mjs";

const esc = text => String(text).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const client = name => readFileSync(`scripts/client/${name}.js`, "utf8");

export function discoveryTests({ ok, section }) {
  section("公演の検索と地域別の宿を探すリンク");
  const today = "2026-10-01", rows = JSON.parse(readFileSync("data/rakuten-stay-issued.json"));
  const build = (rakutenOn, jalanOn) => {
    const options = createTripSearch({ rows, rakutenOn, jalanOn, esc });
    return (x, params) => renderTripOptions(options(x, params));
  };
  const trip = build(true, true);
  const ev = { id: "sample", city: "安芸高田市", start: "2026-11-07T18:30" };
  const raw = trip(ev, { today });
  const node = JSDOM.fragment(raw);
  const rk = node.querySelector(".trip-option > a");
  const vc = node.querySelector("[data-vc-ad=stay]");
  ok(node.querySelectorAll(".trip-condition").length===1 && !node.querySelector(".trip-option small"), "共通の条件を重複させない");
  const different = JSDOM.fragment(trip({...ev, city:"江津市",start:"2030-11-08T12:00"},{today}));
  ok(different.querySelectorAll(".trip-option small").length===1 && different.querySelector(".trip-option small").textContent.includes("11月8日から1泊") && !different.querySelector(".trip-condition") && !different.textContent.includes("リンク先で選択"), "日付なしと日付指定の検索条件を混同しない(日付のない検索には条件を添えない)");
  const dest = new URL(vc.querySelector("template").content.querySelector("a").getAttribute("href"), "https://example.invalid").searchParams.get("vc_url");
  ok(rk.getAttribute("href") === rows[0].href && rk.relList.contains("sponsored") && node.textContent.includes("11月7日から1泊"), "日付・行き先・人数の一致する発行原本を無変更で使用");
  ok(vc.hidden && !vc.querySelector("a") && dest.includes("stayYear=2026&stayMonth=11&stayDay=7&stayCount=1&roomCount=1&adultNum=2"), "広告への同意前はじゃらんを展開せず、検索条件は公演日から1泊");
  ok(!build(true, false)({ ...ev, start:"2030-11-08" }, { today }), "未発行の宛先に日付の異なる楽天リンクを使わない");
  const undated = { ...ev, start:"2030-11-08", city:"江津市" };
  const search = JSDOM.fragment(build(true,false)(undated,{today}));
  ok(search.querySelector("a").getAttribute("href") === rows.find(x=>!x.hasDate && new URL(x.destination).searchParams.get("f_query")==="江津市").href && !search.textContent.includes("1泊") && !search.querySelector(".trip-condition, .trip-option small"), "登録済みの日付なしリンクには日付を指定したと書かない(条件の文も添えない)");
  for (const opts of [{today:"2026-11-07"},{today:"2026-11-08"},{today,regular:true}]) {
    const result = trip({...ev, end:"2026-11-09T06:30"},opts);
    ok(!result.includes("stayYear") && !result.includes("1泊") && !result.includes("trip-condition"), "当日・会期中・定期公演の宿泊日を固定しない");
  }
  ok(!trip(ev,{today:"2026-11-08"}) && !trip({...ev,stayLinks:false},{today}) && !trip({...ev,city:""},{today}) && !build(false,false)(ev,{today}), "終了、掲載対象外、地域なし、広告無効では検索リンクなし");
  ok(!build(false,true)({...ev,city:"𠮷野町"},{today}), "Shift_JISへ戻せない地名を短くしない");
  ok(travelArea({city:"北設楽郡東栄町"})==="奥三河" && travelArea({city:"大和郡山市"})==="大和郡山市" && travelArea({city:"西臼杵郡高千穂町"})==="高千穂町", "検索地域は郡名・市名と奥三河の運用を区別する");

  const dom = new JSDOM(`<a data-trip-jump></a><aside class="stay" data-aff-box="event_stay"><h2 id="stay-h">宿</h2>${raw}<a class="stay-banner"><img></a><p class="trip-hint"></p></aside>`, {
    runScripts:"outside-only", pretendToBeVisual:true, url:"https://example.invalid/events/sample.html?q=secret"
  });
  const w = dom.window, d = w.document, sent = [], observed = new Set();
  let report;
  w.IntersectionObserver = class { constructor(fn) { report = fn; } observe(el){observed.add(el)} unobserve(el){observed.delete(el)} };
  w.gtag = (...args) => sent.push(args);
  w.kaguraGa4Allowed = false;
  let marketing = false;
  w.kaguraConsent = { snapshot:()=>({ready:true, marketing}) };
  for (const script of ["valuecommerce-consent", "ad-fallback", "affiliate"]) w.eval(client(script));
  const issued = d.querySelector(".trip-option > a"), slot = d.querySelector("[data-vc-ad=stay]");
  const see = () => report([issued,slot].map(target=>({target,isIntersecting:true,intersectionRatio:1})));
  d.addEventListener("click", e=>e.preventDefault());
  d.querySelector(".stay-banner img").dispatchEvent(new w.Event("error"));
  ok(!d.querySelector(".stay").hidden && !d.querySelector("[data-trip-jump]").hidden && d.querySelector(".trip-hint").hidden, "バナーが読み込めなくても地域別検索は残す");
  see();issued.click();
  ok(!sent.length && !slot.querySelector("a"), "統計不同意で表示・クリックを送らず、広告不同意でタグを出さない");
  marketing=true; w.kaguraGa4Allowed=true; w.dispatchEvent(new w.Event("kagura:consent"));
  ok(observed.has(issued) && observed.has(slot), "広告枠とテキストの両方を観察");
  see();see();issued.click();slot.querySelector("a").click();
  ok(sent.map(v=>v[1]).join()==="affiliate_view,affiliate_view,affiliate_click,affiliate_click" &&
     sent.every(([, , x])=>x.affiliate_format==="area_search" && x.affiliate_placement==="event_stay" && x.affiliate_content_id==="sample") &&
     sent.map(x=>x[2].affiliate_partner).join()==="rakuten,jalan,rakuten,jalan" && !JSON.stringify(sent).includes("secret"), "両提携先とも表示を重複計上せず、クリックと同じ区分で送る。クエリは送らない");
  marketing=false;w.dispatchEvent(new w.Event("kagura:consent"));
  ok(slot.hidden && !slot.querySelector("a") && issued.isConnected, "広告許可を撤回するとじゃらんのみ解除");
  dom.window.close();

  const cal = almanac({today:"2026-12-31",months:["2026-12","2027-01"],list:[{start:"2026-12-31",end:"2027-01-01"}],onDay:(e,s)=>e.start<=s&&s<=e.end});
  const home=new JSDOM(searchBar(["広島県"],esc,today)+cal,{runScripts:"outside-only"});
  home.window.eval(client("home"));
  const doc=home.window.document, form=doc.querySelector("form");
  form.elements.when.value="range";form.elements.when.dispatchEvent(new home.window.Event("change"));
  form.elements.from.value="2026-11-07";form.elements.from.dispatchEvent(new home.window.Event("input"));
  ok(!form.elements.from.disabled && form.elements.to.value==="2026-11-07","1日の指定を検索の開始日と終了日に反映");
  form.elements.when.value="month";form.elements.when.dispatchEvent(new home.window.Event("change"));
  ok(form.elements.from.disabled && form.elements.to.disabled,"今月に切り替えたとき、指定日を送らない");
  doc.querySelector(".month-switch button:last-child").click();
  ok(doc.querySelector(".pocket-month:not([hidden]) a").href.includes("from=2027-01-01&to=2027-01-01") && doc.querySelector(".month-switch button:last-child").disabled,"年をまたぐ公演の日付を選び、最終月で止まる");
  home.window.close();

  section("協賛の問い合わせ");
  const cfg=JSON.parse(readFileSync("config.json","utf8").replace(/^\uFEFF/,""));
  for (const key of [...Object.keys(SPONSOR_PLANS),"ask","__proto__","invalid"]) {
    const sample=new JSDOM(contactForm(cfg),{url:`https://example.invalid/contact.html?plan=${key}#contact-form`,runScripts:"outside-only"});
    const window=sample.window, get=id=>window.document.getElementById(id);
    window.eval(formScript(cfg));
    const valid=Object.hasOwn(SPONSOR_PLANS,key);
    ok(get("topic").value===(valid||key==="ask"?SPONSOR_TOPIC:"") && get("plan").value===(valid?SPONSOR_PLANS[key]:"") && !get("message").value && !get("agree").checked,"既知の協賛メニューだけを選択、本文と同意は空欄 "+key);
    get("topic").value="その他";get("topic").dispatchEvent(new window.Event("change"));
    ok(get("plan-box").hidden && get("plan").disabled && !get("plan").value,"別の用件に変えたら協賛メニューを解除 "+key);
    window.close();
  }
}
