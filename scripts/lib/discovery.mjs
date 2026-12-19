// トップと地域ページの内部リンク。件数は公開済みの日付付き公演のみ。
const icons = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2"/>',
  pin: '<path d="M12 22s7-7 7-13a7 7 0 1 0-14 0c0 6 7 13 7 13Z"/><circle cx="12" cy="9" r="2.4"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  bed: '<path d="M2 19V5m0 10h20v4M2 12h9V8h7a4 4 0 0 1 4 4v3"/><circle cx="6.5" cy="9" r="2"/>',
  down: '<path d="M12 4v16m-6-6 6 6 6-6"/>',
};
export const icon = name => `<svg class="ink-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${icons[name]}</svg>`;

export function searchBar(prefs, esc, today) {
  return `<form class="cover-search" action="/calendar.html" method="get" role="search" aria-label="公演の絞り込み" hidden>
  <label for="home-when">${icon("calendar")}<span>日程</span><select id="home-when" name="when">
    <option value="">すべての日程</option><option value="weekend">今週末</option><option value="month">今月</option><option value="next">来月</option><option value="range">日付を指定</option>
  </select></label>
  <label for="home-pref">${icon("pin")}<span>地域</span><select id="home-pref" name="pref"><option value="">全国</option>${prefs.map(p => `<option>${esc(p)}</option>`).join("")}</select></label>
  <label class="cover-key" for="home-q"><span>キーワード</span><input id="home-q" aria-label="キーワード" name="q" type="search" maxlength="100" placeholder="公演名・会場・神楽団名"></label>
  <label class="cover-day" for="home-date" hidden><span>観覧日</span><input type="date" id="home-date" name="from" min="${today}" required disabled><input type="hidden" name="to" disabled></label>
  <button type="submit">${icon("search")}公演を探す</button>
</form>`;
}

// 月をまたいだ公演も各開催日から探せる。リンクは既存の絞り込みURL。
export function calendarAt({ month, today, list, onDay }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dates = Array.from({ length: count }, (_, i) => {
    const day = `${month}-${String(i + 1).padStart(2, "0")}`;
    const hits = day < today ? 0 : list.filter(e => onDay(e, day)).length;
    return hits
      ? `<a href="/calendar.html?when=range&amp;from=${day}&amp;to=${day}" aria-label="${m}月${i+1}日、${hits}件の開催">${i+1}</a>`
      : `<span>${i+1}</span>`;
  });
  return `<section class="pocket-month" aria-label="${y}年${m}月">
  <h3>${y}年 ${m}月</h3>
  <div class="month-grid">${[..."日月火水木金土"].map(d=>`<b>${d}</b>`).join("")}${'<i></i>'.repeat(first)}${dates.join("")}</div>
  </section>`;
}

export function almanac({ today, months, list, onDay }) {
  const current = today.slice(0, 7);
  if (!list.length) return "";
  const keys = [...new Set([current, ...months.filter(m => m >= current)])].filter(m =>
    list.some(e => e.start.slice(0, 7) <= m && (e.end || e.start).slice(0, 7) >= m)).slice(0, 12);
  if (!keys.length) return "";
  return `<aside class="almanac" aria-label="日付で探す">
    <div class="month-switch" hidden><button type="button" aria-label="前の掲載月" disabled>‹</button><button type="button" aria-label="次の掲載月">›</button></div>
    <div class="month-pages" aria-live="polite">${keys.map(month => calendarAt({month,today,list,onDay})).join("")}</div>
    <p>朱色の日付に公演があります<span>（全国）</span></p>
  </aside>`;
}

// 開催ページに来た人が、長い説明の手前から必要な項目に進めるようにする。
export function detailNav(x, { regular = false, travel, when, esc }) {
  const area = [x.prefecture, x.city].filter(Boolean).map(esc).join(" ");
  const date = regular ? "" : `<span>${icon("calendar")}${esc(when)}</span>`;
  return `<div class="itinerary">
    <a href="#performance-info">${date}<span>${icon("pin")}${area}</span>${icon("down")}</a>
    ${travel ? `<a href="#stay-h" data-trip-jump>${icon("bed")}宿を探す${icon("down")}</a>` : ""}
  </div>`;
}

export function indexNav({ schedule, travel, extra = "" }) {
  if (!schedule) return "";
  return `<nav class="index-links" aria-label="このページの目次">
    <a href="#${schedule}">${icon("calendar")}日程を見る${icon("down")}</a>
    ${travel ? `<a href="#stay-h" data-trip-jump>${icon("bed")}宿を探す${icon("down")}</a>` : ""}
    ${extra}
  </nav>`;
}
