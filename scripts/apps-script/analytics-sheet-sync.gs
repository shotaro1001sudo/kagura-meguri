/** GA4/GSC -> existing PRIVATE bound Sheet. Deployment never runs this script.
 * Require owner-confirmed no-billing setup, explicit read-only OAuth scopes and
 * API enablement. Preserve existing VC functions/scopes/triggers. Never log tokens.
 */
const KAGURA_ANALYTICS_SYNC = Object.freeze({
  SPREADSHEET_ID: "13wwhjxbh9SH0xMXpd8uhNGgiCTv6gJ52qEBNMB-x8vY",
  SITE: "https://kagurameguri.jp/", DAYS: 28, LIMIT: 1000, MAX_ATTEMPTS: 2,
  // Exact public routes only; never accept arbitrary slugs, query strings or user paths.
  FUNNEL_PAGES: ["/","/index.html","/guide.html","/experiences.html","/weekend.html","/this-month.html","/map.html","/calendar.html","/kagura/index.html",
    "/regular/takachiho-jinja-kagura.html","/regular/hiroshima-kagura-teiki-2026.html","/regular/masuda-iwami-yokagura.html",
    "/regular/hamada-yokagura-shusai.html","/regular/gotsu-arifuku-kagura.html","/regular/yunotsu-yokagura.html"],
  FUNNEL_EVENTS: ["official_link_click","affiliate_click","affiliate_view"],
  // MEAS-20261110-1: sponsored-link breakdowns for every public page (event pages included).
  // Optional kinds: a failure is recorded in the run note and never breaks GA4/GSC success.
  OPTIONAL_KINDS: ["aff_page","aff_detail","aff_placement","official_page"],
  AFF_EVENTS: ["affiliate_click","affiliate_view"],
  // MEAS-20261117-1: taps on the official-site button (公式情報を見る), per event/regular page.
  // The site sends official_link_click only from /events/<id>.html and /regular/<id>.html
  // (scripts/client/analytics-events.js), so only those route shapes are accepted.
  // Top OFFICIAL_LIMIT pages by eventCount; standard dimensions only (no custom dimension).
  OFFICIAL_EVENTS: ["official_link_click"], OFFICIAL_LIMIT: 200,
  OFFICIAL_ROUTE: "^/(?:events|regular)/[A-Za-z0-9_-]{1,80}\\.html$",
  // Public route shapes of the static site only. No query strings, no free-form or user paths.
  AFF_ROUTE: "^/(?:(?:events|regular)/[-a-z0-9]{1,80}\\.html|(?:kagura|pref)/[^/?#\\s]{1,60}\\.html|month/\\d{4}-\\d{2}\\.html|history/(?:[-a-z0-9]{1,40}\\.html)?|(?:index|guide|experiences|weekend|this-month|map|calendar)\\.html)?$",
  // Values the site itself sends (scripts/client/affiliate.js). "(not set)" = before the GA4
  // custom dimension was registered, or the parameter was missing; it is not a partner.
  AFF_PARTNERS: ["jalan","rakuten","amazon","jtb","nta","rakuten-ichiba","vc-asoview","vc-jalan-rental","rakuten-rental","rakuten-carshare","vc-jalan-activity","rakuten-books","rakuten-furusato"],
  AFF_PLACEMENTS: ["event_stay","stay_banner","side_rail","travel_block","guide_supplies","guide_rental","experience_guide","experience_directory","nearby_experiences","event_experiences","event_rental","regular_experiences","regular_rental","kagura_learn","history_learn","pref_furusato","kagura_furusato","event_learn","event_furusato","regular_learn","regular_furusato","home_furusato","calendar_furusato","month_furusato","weekend_furusato"],
  // MEAS-20261226-1: how many PEOPLE come back (not how many visits). See kaguraRepeatRows_.
  REPEAT_KINDS: ["user_type","visit_count"], REPEAT_MAX_VISITS: 10,
  DAILY: "12_計測日次", DETAIL: "13_計測内訳", RUNS: "14_計測実行",
  DAILY_HEADER: ["ID","source","date","timezone","active_users","sessions","PV","engagement_rate","clicks","impressions","CTR","position","quality","fetched_at_JST"],
  DETAIL_HEADER: ["ID","source","breakdown","from","to","timezone","dimension","metrics_json","quality","fetched_at_JST"],
  RUN_HEADER: ["ID","status","fetched_at_JST","notes"]
});
function kaguraDay_(date, zone, offset) {
  const day = Utilities.formatDate(date, zone, "yyyy-MM-dd");
  return new Date(Date.parse(day + "T12:00:00Z") + offset * 86400000).toISOString().slice(0,10);
}
function kaguraFailure_(code) { const error = new Error(code); error.kaguraCode = code; return error; }
function kaguraErrorCode_(error) {
  if (/^[A-Z0-9_]+$/.test(error?.kaguraCode || "")) return error.kaguraCode;
  const message = String(error?.message || "");
  // A GA4 custom dimension (customEvent:*) that is not registered in the property yet.
  if (/not a valid dimension/i.test(message)) return "GA4_DIMENSION_NOT_REGISTERED";
  if (/not defined|undefined.*Properties/.test(message)) return "SERVICE_NOT_ENABLED";
  if (/403|permission|authoriz|access denied/i.test(message)) return "PERMISSION_OR_API_DISABLED";
  if (/429|quota|rate limit/i.test(message)) return "QUOTA_EXCEEDED";
  return "UNCLASSIFIED_ERROR"; // Do not expose provider messages/response bodies.
}
function kaguraSafeCell_(value) {
  return typeof value === "string" && /^[=+@-]/.test(value) ? "'" + value : value;
}
// Only the overall execution ledger uses a bare calendar date as its ID.
function kaguraOverallId_(value, name, header, sheetZone) {
  if(name !== KAGURA_ANALYTICS_SYNC.RUNS || header.join() !== KAGURA_ANALYTICS_SYNC.RUN_HEADER.join() || !(value instanceof Date)) return value;
  if(!Number.isFinite(value.getTime()) || value.getUTCMilliseconds() !== 0 ||
    Utilities.formatDate(value, sheetZone, "HH:mm:ss") !== "00:00:00") throw kaguraFailure_("SHEET_READBACK_MISMATCH");
  return Utilities.formatDate(value, sheetZone, "yyyy-MM-dd");
}
function kaguraComparable_(rows, header, sheetZone, name) {
  return JSON.stringify(rows.map((row, r)=>row.map((v, c)=>{
    if(r > 0 && c === 0) v = kaguraOverallId_(v, name, header, sheetZone);
    // Sheets may coerce date-looking strings to Date objects. Recover the sheet's
    // wall-clock text, not UTC or the GA4/GSC reporting timezone. Never coerce metrics.
    const dateOnly = ["date","from","to"].includes(header[c]);
    const timestamp = header[c] === "fetched_at_JST";
    if(r > 0 && v instanceof Date && (dateOnly || timestamp)) {
      if(!Number.isFinite(v.getTime()) || v.getUTCMilliseconds() !== 0 ||
        (dateOnly && Utilities.formatDate(v, sheetZone, "HH:mm:ss") !== "00:00:00"))
        throw kaguraFailure_("SHEET_READBACK_MISMATCH");
      return Utilities.formatDate(v, sheetZone, dateOnly ? "yyyy-MM-dd" : "yyyy-MM-dd HH:mm:ss");
    }
    return typeof v === "string" ? v.replace(/^'(?=[=+@-])/, "") : v;
  })));
}
function kaguraTable_(ss,name,header) {
  let sheet=ss.getSheetByName(name);
  if(!sheet) sheet=ss.insertSheet(name);
  const rows=sheet.getLastRow()?sheet.getRange(1,1,sheet.getLastRow(),header.length).getValues():[];
  if(rows.length && rows[0].join()!==header.join()) throw kaguraFailure_("SHEET_HEADERS_MISMATCH");
  return {sheet,rows};
}
function kaguraUpsert_(ss,name,header,rows,replaceSource) {
  const table=kaguraTable_(ss,name,header),sheetZone=ss.getSpreadsheetTimeZone();
  const canonicalRow=row=>[kaguraOverallId_(row[0],name,header,sheetZone),...row.slice(1)];
  const records=new Map(table.rows.slice(1).map(canonicalRow).filter(row=>row[0] && (!replaceSource || row[1]!==replaceSource)).map(row=>[String(row[0]),row]));
  rows.map(canonicalRow).forEach(row=>records.set(String(row[0]),row.map(kaguraSafeCell_)));
  const values=[header].concat(Array.from(records.values()));
  if(values.length>20000) throw kaguraFailure_("SHEET_ROW_LIMIT");
  if(table.sheet.getMaxRows()<values.length) table.sheet.insertRowsAfter(table.sheet.getMaxRows(),values.length-table.sheet.getMaxRows());
  // Preserve raw dimensions (including date/numeric-looking queries) before parsing.
  // Failed source snapshots are replaced from fresh API rows on the normal retry;
  // formatting alone cannot recover a previously coerced Date's original text.
  const dimensionColumn=header.indexOf("dimension")+1;
  if(dimensionColumn && values.length>1) table.sheet.getRange(2,dimensionColumn,values.length-1,1).setNumberFormat("@");
  table.sheet.getRange(1,1,values.length,header.length).setValues(values);
  if(table.rows.length>values.length) table.sheet.getRange(values.length+1,1,table.rows.length-values.length,header.length).clearContent();
  table.sheet.setFrozenRows(1);
  table.sheet.getRange(1,1,values.length,header.length).setWrap(true);
  SpreadsheetApp.flush();
  const saved=table.sheet.getRange(1,1,values.length,header.length).getValues();
  if(kaguraComparable_(saved,header,sheetZone,name)!==kaguraComparable_(values,header,sheetZone,name)) throw kaguraFailure_("SHEET_READBACK_MISMATCH");
}
function kaguraReportRows_(report,dimensions,metrics,optionalMetrics) {
  if(!report || !Array.isArray(report.dimensionHeaders) || !Array.isArray(report.metricHeaders) ||
    report.dimensionHeaders.map(x=>x.name).join()!==dimensions.join() ||
    report.metricHeaders.map(x=>x.name).join()!==metrics.join() ||
    (report.rows!==undefined && !Array.isArray(report.rows))) throw kaguraFailure_("GA4_SCHEMA_INVALID");
  return (report.rows||[]).map(row=>{
    if(row.dimensionValues?.length!==dimensions.length || row.metricValues?.length!==metrics.length) throw kaguraFailure_("GA4_SCHEMA_INVALID");
    const numbers=row.metricValues.map((x,i)=>{
      if(x?.value==null || String(x.value).trim()==="") {
        if((optionalMetrics||[]).includes(metrics[i])) return null;
        throw kaguraFailure_("GA4_METRIC_INVALID");
      }
      if(!Number.isFinite(Number(x.value)) || Number(x.value)<0) throw kaguraFailure_("GA4_METRIC_INVALID");
      return Number(x.value);
    });
    return row.dimensionValues.map(x=>x.value).concat(numbers);
  });
}
function kaguraDailyRows_(source,from,to,zone,observed,quality,fetched) {
  const byDate=new Map();
  observed.forEach(row=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(row[0]) || row[0]<from || row[0]>to || byDate.has(row[0])) throw kaguraFailure_("DATE_RANGE_INVALID");
    byDate.set(row[0],row.slice(1));
  });
  const rows=[];
  for(let timestamp=Date.parse(from+"T12:00:00Z");timestamp<=Date.parse(to+"T12:00:00Z");timestamp+=86400000) {
    const day=new Date(timestamp).toISOString().slice(0,10), values=byDate.get(day);
    const metrics=Array(8).fill("");
    if(values) values.forEach((value,i)=>{metrics[(source==="GA4"?0:4)+i]=value;});
    rows.push([source+"-"+day,source,day,zone,...metrics,quality+(values?"":"; not_returned (not zero)"),fetched]);
  }
  return rows;
}
/** MEAS-20261226-1 (optional): repeat visitors as people, for the same 28 days.
 * user_type: activeUsers and sessions for new / returning (standard Data API, v1beta).
 * visit_count: users with at least N visits. The Data API has no "sessions per user" breakdown,
 * so this asks for a closed funnel whose steps are session_start repeated N times: a user reaches
 * step N only with N separate session_start events. Funnel reports exist only in v1alpha, so it is
 * called by URL with the same read-only scope. Aggregates only: no user, client or session IDs. */
function kaguraRepeatRows_(kind,property,zone,from,to,fetched) {
  const S=KAGURA_ANALYTICS_SYNC,base="processing/revisions possible; self/debug not certified; consented visits only; people are counted per browser; not additive";
  let rows,quality;
  if(kind==="user_type") {
    const dimensions=["newVsReturning"],metrics=["activeUsers","sessions"];
    const report=AnalyticsData.Properties.runReport({dateRanges:[{startDate:from,endDate:to}],dimensions:dimensions.map(name=>({name})),
      metrics:metrics.map(name=>({name})),limit:10,returnPropertyQuota:true},"properties/"+property);
    if(report?.metadata?.timeZone!==zone) throw kaguraFailure_("GA4_TIMEZONE_MISMATCH");
    const seen=new Set();
    rows=kaguraReportRows_(report,dimensions,metrics).map(([type,users,sessions])=>{
      const name=type===""?"(blank)":type; // GA4 returns blank and "(not set)" as separate rows.
      if(!["new","returning","(not set)","(blank)"].includes(name) || seen.has(name)) throw kaguraFailure_("GA4_SCHEMA_INVALID");
      seen.add(name);return [name,[users,sessions]];
    });
    quality=base+"; metrics=activeUsers,sessions; one person can be both new and returning"+
      (report.metadata.subjectToThresholding?"; thresholded":"")+(report.metadata.samplingMetadatas?.length?"; sampled":"");
  } else {
    const steps=Array.from({length:S.REPEAT_MAX_VISITS},(_,i)=>({name:"visit"+(i+1),filterExpression:{funnelEventFilter:{eventName:"session_start"}}}));
    const response=UrlFetchApp.fetch("https://analyticsdata.googleapis.com/v1alpha/properties/"+property+":runFunnelReport",{
      method:"post",contentType:"application/json",followRedirects:false,muteHttpExceptions:true,
      headers:{Authorization:"Bearer "+ScriptApp.getOAuthToken()},
      payload:JSON.stringify({dateRanges:[{startDate:from,endDate:to}],funnel:{isOpenFunnel:false,steps}})
    });
    const status=response.getResponseCode();
    if(status!==200) throw kaguraFailure_("GA4_FUNNEL_HTTP_"+Number(status));
    let table;
    try {table=JSON.parse(response.getContentText())?.funnelTable;} catch(_) {throw kaguraFailure_("GA4_FUNNEL_JSON_INVALID");}
    const step=table?.dimensionHeaders?.findIndex(x=>x.name==="funnelStepName"),users=table?.metricHeaders?.findIndex(x=>x.name==="activeUsers");
    if(!(step>=0) || !(users>=0) || (table.rows!==undefined && !Array.isArray(table.rows))) throw kaguraFailure_("GA4_SCHEMA_INVALID");
    let previous=Infinity;
    // Rows come back in text order ("1. visit1", "10. visit10", "2. visit2"): sort by step number.
    const stepNumber=row=>parseInt(row?.dimensionValues?.[step]?.value,10)||0;
    rows=(table.rows||[]).slice().sort((a,b)=>stepNumber(a)-stepNumber(b)).map((row,i)=>{
      const value=row.metricValues?.[users]?.value,count=Number(value);
      // No gaps or repeats, and later steps can only stay level or shrink.
      if(row.dimensionValues?.[step]?.value!==(i+1)+". visit"+(i+1) || value==null || String(value).trim()==="" ||
        !Number.isSafeInteger(count) || count<0 || count>previous) throw kaguraFailure_("GA4_SCHEMA_INVALID");
      previous=count;return ["visits>="+String(i+1).padStart(2,"0"),[count]];
    });
    if(rows.length>steps.length) throw kaguraFailure_("GA4_SCHEMA_INVALID");
    quality=base+"; metrics=activeUsers; cumulative (visits>=03 includes visits>=04); two visits can be on the same day; missing steps are not zero"+
      (table.metadata?.samplingMetadatas?.length?"; sampled":"");
  }
  return {flag:kind+": "+quality+(rows.length?"":"; no_rows"),
    details:rows.map(([dimension,values])=>["GA4-"+kind+"-"+to+"-"+dimension,"GA4",kind,from,to,zone,dimension,JSON.stringify(values),quality,fetched])};
}
function kaguraCollectGa4_(property,zone,now,fetched) {
    const from=kaguraDay_(now,zone,-KAGURA_ANALYTICS_SYNC.DAYS),to=kaguraDay_(now,zone,-1),details=[],flags=[];
  let observed=[];
  const jobs=[
    ["daily",["date"],["activeUsers","sessions","screenPageViews","engagementRate"]],
    ["source",["sessionSourceMedium"],["sessions","engagedSessions","engagementRate"]],
    ["device",["deviceCategory"],["sessions"]],
    ["page",["pagePath"],["screenPageViews"]],
    ["event",["eventName"],["eventCount"]],
    ["page_event",["pagePath","eventName"],["eventCount"]],
    // MEAS-20261110-1 (optional): which page / which partner and placement the sponsored-link
    // views and clicks came from. aff_page uses standard dimensions only; aff_detail needs the
    // event-scoped custom dimensions affiliate_partner and affiliate_placement registered in GA4.
    ["aff_page",["pagePath","eventName"],["eventCount"]],
    ["aff_detail",["pagePath","customEvent:affiliate_partner","customEvent:affiliate_placement","eventName"],["eventCount"]],
    // MEAS-20261123-1 (optional): the same partner/placement totals WITHOUT the page, so every
    // click is counted (aff_detail is cut at LIMIT rows once there are many pages; on 11-22 it
    // reached 1000 rows and 9 of 40 clicks had no placement). Same public-route filter as aff_detail.
    ["aff_placement",["customEvent:affiliate_partner","customEvent:affiliate_placement","eventName"],["eventCount"]],
    // MEAS-20261117-1 (optional): how many times each event/regular page sent visitors on to the
    // official site. Top 200 pages by eventCount, so event pages are included (page_event is fixed pages only).
    ["official_page",["pagePath","eventName"],["eventCount"]]
  ];
  const S=KAGURA_ANALYTICS_SYNC;
  const runJob=([kind,dimensions,metrics])=>{
    const optional=S.OPTIONAL_KINDS.includes(kind),official=kind==="official_page";
    const limit=official?S.OFFICIAL_LIMIT:S.LIMIT,events=official?S.OFFICIAL_EVENTS:S.AFF_EVENTS,routeShape=official?S.OFFICIAL_ROUTE:S.AFF_ROUTE;
    const request={dateRanges:[{startDate:from,endDate:to}],
      dimensions:dimensions.map(name=>({name})),metrics:metrics.map(name=>({name})),limit,returnPropertyQuota:true,
      // The official breakdown keeps the pages with the most taps (top 200); ties by path. Others sort by dimension.
      orderBys:official?[{metric:{metricName:"eventCount"},desc:true},{dimension:{dimensionName:"pagePath"}}]:dimensions.map(dimensionName=>({dimension:{dimensionName}}))};
    if(kind==="page_event") request.dimensionFilter={andGroup:{expressions:[
      {filter:{fieldName:"pagePath",inListFilter:{values:KAGURA_ANALYTICS_SYNC.FUNNEL_PAGES,caseSensitive:true}}},
      {filter:{fieldName:"eventName",inListFilter:{values:KAGURA_ANALYTICS_SYNC.FUNNEL_EVENTS,caseSensitive:true}}}
    ]}};
    if(optional) request.dimensionFilter={andGroup:{expressions:[
      {filter:{fieldName:"pagePath",stringFilter:{matchType:"FULL_REGEXP",value:routeShape,caseSensitive:true}}},
      {filter:{fieldName:"eventName",inListFilter:{values:events,caseSensitive:true}}}
    ]}};
    const report=AnalyticsData.Properties.runReport(request,"properties/"+property);
    const rows=kaguraReportRows_(report,dimensions,metrics,kind==="source"?["engagedSessions","engagementRate"]:[]);
    if(rows.length>limit) throw kaguraFailure_("GA4_SCHEMA_INVALID");
    if(kind==="source" && rows.some(row=>(row[2]!==null&&row[2]>row[1])||(row[3]!==null&&row[3]>1))) throw kaguraFailure_("GA4_METRIC_INVALID");
    if(kind==="page_event") {
      const seen=new Set();
      rows.forEach(row=>{
        const key=JSON.stringify(row.slice(0,2));
        if(!KAGURA_ANALYTICS_SYNC.FUNNEL_PAGES.includes(row[0]) || !KAGURA_ANALYTICS_SYNC.FUNNEL_EVENTS.includes(row[1]) || seen.has(key)) throw kaguraFailure_("GA4_SCHEMA_INVALID");
        seen.add(key);
      });
    }
    if(optional) {
      // Re-check what the API returned: route shape, known events, known partner/placement
      // values and no duplicate composite key. Nothing unexpected is saved or logged.
      const route=new RegExp(routeShape),seen=new Set(),unset="(not set)";
      rows.forEach(row=>{
        const key=JSON.stringify(row.slice(0,dimensions.length));
        const byPage=kind!=="aff_placement";
        if(byPage && (typeof row[0]!=="string" || row[0].length>160 || !route.test(row[0])) ||
          !events.includes(row[dimensions.length-1]) || seen.has(key)) throw kaguraFailure_("GA4_SCHEMA_INVALID");
        const p=byPage?1:0;
        if((kind==="aff_detail"||kind==="aff_placement") && ((row[p]!==unset && !S.AFF_PARTNERS.includes(row[p])) ||
          (row[p+1]!==unset && !S.AFF_PLACEMENTS.includes(row[p+1])))) throw kaguraFailure_("GA4_SCHEMA_INVALID");
        seen.add(key);
      });
    }
    if(report.metadata?.timeZone!==zone) throw kaguraFailure_("GA4_TIMEZONE_MISMATCH");
    const quality=["processing/revisions possible; self/debug not certified",
      report.rowCount>rows.length?"truncated":"",rows.length===limit?"limit reached; completeness not guaranteed":"",
      kind==="source"?"metrics=sessions,engagedSessions,engagementRate; schema=2" : "",
      kind==="source"&&rows.some(row=>row.slice(1).includes(null))?"optional_metrics_missing (not zero)":"",
      kind==="page_event"?"fixed public routes only; metrics=eventCount; events are not users or conversions":"",
      official?"top "+S.OFFICIAL_LIMIT+" event/regular pages by eventCount; official-site button only; consented visits only; metrics=eventCount; events are not users or conversions; missing rows are not zero":
      optional?"public route shapes only; sponsored links; consented visits only; metrics=eventCount; events are not users or conversions; missing rows are not zero":"",
      kind==="aff_detail"?"dimension=[pagePath,affiliate_partner,affiliate_placement,eventName]; (not set)=before custom dimension registration or parameter missing":"",
      kind==="aff_placement"?"dimension=[affiliate_partner,affiliate_placement,eventName]; all public pages summed; (not set)=before custom dimension registration or parameter missing":"",
      report.metadata?.subjectToThresholding?"thresholded":"",
      report.metadata?.samplingMetadatas?.length?"sampled":""].filter(Boolean).join("; ");
    const out={flag:kind+": "+quality+(rows.length?"":"; no_rows"),details:[],daily:null};
    if(kind==="daily") {
      out.daily=rows.map(row=>[String(row[0]).replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3"),...row.slice(1)]);
      if(out.daily.some(row=>row[4]>1)) throw kaguraFailure_("GA4_METRIC_INVALID");
    } else rows.forEach(row=>{
      const dimension=dimensions.length>1?JSON.stringify(row.slice(0,dimensions.length)):row[0];
      out.details.push(["GA4-"+kind+"-"+to+"-"+dimension,"GA4",kind,from,to,zone,dimension,JSON.stringify(row.slice(dimensions.length)),quality,fetched]);
    });
    return out;
  };
  for(const job of jobs) {
    if(S.OPTIONAL_KINDS.includes(job[0])) {
      // Optional breakdown: say why it is missing and go on. Its rows are saved only when the
      // whole job passed, so a failure never leaves partial rows or breaks the GA4 success state.
      try { const r=runJob(job); details.push(...r.details); flags.push(r.flag); }
      catch(error) { flags.push(job[0]+": unavailable ("+kaguraErrorCode_(error)+"); optional breakdown not saved; missing is not zero"); }
      continue;
    }
    const r=runJob(job);
    if(r.daily) observed=r.daily;
    details.push(...r.details); flags.push(r.flag);
  }
  for(const kind of S.REPEAT_KINDS) {
    try { const r=kaguraRepeatRows_(kind,property,zone,from,to,fetched); details.push(...r.details); flags.push(r.flag); }
    catch(error) { flags.push(kind+": unavailable ("+kaguraErrorCode_(error)+"); optional breakdown not saved; missing is not zero"); }
  }
  return {daily:kaguraDailyRows_("GA4",from,to,zone,observed,flags[0],fetched),details,
    status:observed.length?"success":"no_data",note:flags.join(" / ")+"; missing_days="+(KAGURA_ANALYTICS_SYNC.DAYS-observed.length)};
}
function kaguraCollectGsc_(now,fetched) {
  const zone="America/Los_Angeles",from=kaguraDay_(now,zone,-KAGURA_ANALYTICS_SYNC.DAYS),to=kaguraDay_(now,zone,-1),details=[];
  let observed=[];
  const flags=[];
  for(const kind of ["daily","query","page","device"]) {
    const response=UrlFetchApp.fetch("https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(KAGURA_ANALYTICS_SYNC.SITE)+"/searchAnalytics/query",{
      method:"post",contentType:"application/json",followRedirects:false,muteHttpExceptions:true,
      headers:{Authorization:"Bearer "+ScriptApp.getOAuthToken()},
      payload:JSON.stringify({startDate:from,endDate:to,dimensions:[kind==="daily"?"date":kind],type:"web",dataState:"final",rowLimit:KAGURA_ANALYTICS_SYNC.LIMIT})
    });
    const status=response.getResponseCode();
    if(status!==200) throw kaguraFailure_("GSC_HTTP_"+Number(status));
    let report;
    try {report=JSON.parse(response.getContentText());} catch(_) {throw kaguraFailure_("GSC_JSON_INVALID");}
    if(!report || report.error || (report.rows!==undefined && !Array.isArray(report.rows))) throw kaguraFailure_("GSC_SCHEMA_INVALID");
    const rows=report.rows||[],quality=(kind==="page"
      ?"final; top rows only; page aggregation differs from property totals; missing pages are not zero"
      :kind==="device"?"final; device aggregation; missing devices are not zero; CTR/position are not additive"
      :"final; anonymized queries omitted; top rows only")+(rows.length===KAGURA_ANALYTICS_SYNC.LIMIT?"; limit reached; completeness not guaranteed":"");
    if(rows.length>KAGURA_ANALYTICS_SYNC.LIMIT) throw kaguraFailure_("GSC_SCHEMA_INVALID");
    const pageKeys=new Set();
    rows.forEach(row=>{
      if(!row || row.keys?.length!==1 || ![row.clicks,row.impressions,row.ctr,row.position].every(v=>Number.isFinite(v)&&v>=0) || row.ctr>1) throw kaguraFailure_("GSC_SCHEMA_INVALID");
      if(kind==="page") {
        const page=row.keys[0];
        if(typeof page!=="string" || !page.startsWith(KAGURA_ANALYTICS_SYNC.SITE) || /[\s\u0000-\u001f\u007f]/.test(page) || pageKeys.has(page)) throw kaguraFailure_("GSC_SCHEMA_INVALID");
        pageKeys.add(page);
      }
      if(kind==="device") {
        if(!["DESKTOP","MOBILE","TABLET"].includes(row.keys[0]) || pageKeys.has(row.keys[0])) throw kaguraFailure_("GSC_SCHEMA_INVALID");
        pageKeys.add(row.keys[0]);
      }
      if(kind==="daily") observed.push([row.keys[0],row.clicks,row.impressions,row.ctr,row.position]);
      else details.push(["GSC-"+kind+"-"+to+"-"+row.keys[0],"GSC",kind,from,to,zone,row.keys[0],JSON.stringify([row.clicks,row.impressions,row.ctr,row.position]),quality,fetched]);
    });
    flags.push(kind+": "+quality+(rows.length?"":"; no_rows"));
  }
  return {daily:kaguraDailyRows_("GSC",from,to,zone,observed,flags[0],fetched),details,
    status:observed.length?"success":"no_data",note:flags.join(" / ")+"; missing_days="+(KAGURA_ANALYTICS_SYNC.DAYS-observed.length)};
}
/** Local settings only: never calls GA4/GSC, grants access, or creates a trigger. */
function checkKaguraAnalyticsSetup() {
  const props=PropertiesService.getScriptProperties();
  const free=props.getProperty("KAGURA_ANALYTICS_FREE_CONFIRMED")==="yes";
  const property=/^\d+$/.test(props.getProperty("KAGURA_GA4_PROPERTY_ID")||""),ss=SpreadsheetApp.getActiveSpreadsheet();
  const bound=!!ss && ss.getId()===KAGURA_ANALYTICS_SYNC.SPREADSHEET_ID;
  return {freeConfirmed:free,propertyIdConfigured:property,
    ga4ServiceAvailable:typeof AnalyticsData!=="undefined",boundSheet:bound,
    readyForOwnerTest:free&&property&&bound&&typeof AnalyticsData!=="undefined",
    note:"OAuth scopes/API enablement and access still require owner test; no API requests made"};
}
/** Owner/manual: fetch only the repeat-visitor rows now (2 reads) and save them to 13_計測内訳.
 * For the day of installation, when the daily sync has already finished. The next daily run replaces them. */
function syncKaguraRepeatVisitors() {
  const setup=checkKaguraAnalyticsSetup();
  if(!setup.readyForOwnerTest) throw kaguraFailure_("REPEAT_EXISTING_SETUP_REQUIRED");
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000)) throw kaguraFailure_("SYNC_ALREADY_RUNNING");
  try {
    const S=KAGURA_ANALYTICS_SYNC,props=PropertiesService.getScriptProperties(),now=new Date();
    const zone=props.getProperty("KAGURA_GA4_TIMEZONE")||"Asia/Tokyo",property=props.getProperty("KAGURA_GA4_PROPERTY_ID");
    const from=kaguraDay_(now,zone,-S.DAYS),to=kaguraDay_(now,zone,-1),fetched=Utilities.formatDate(now,"Asia/Tokyo","yyyy-MM-dd HH:mm:ss");
    const details=[],result={from,to};
    for(const kind of S.REPEAT_KINDS) {
      try { const r=kaguraRepeatRows_(kind,property,zone,from,to,fetched);details.push(...r.details);result[kind]=r.details.map(row=>row[6]+"="+row[7]).join(" "); }
      catch(error) { result[kind]="unavailable ("+kaguraErrorCode_(error)+")"; }
    }
    if(details.length) kaguraUpsert_(SpreadsheetApp.getActiveSpreadsheet(),S.DETAIL,S.DETAIL_HEADER,details);
    console.log(JSON.stringify(result)); // Totals only.
    return result;
  } finally {lock.releaseLock();}
}
/** Max 21 API calls/run with optional session snapshot (GA4 12 + GSC 4 + 5).
 * Independent same-day guards; <=2 attempts/component/day. No new trigger. */
function dailyKaguraAnalyticsSync() {
  const props=PropertiesService.getScriptProperties(),ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss || ss.getId()!==KAGURA_ANALYTICS_SYNC.SPREADSHEET_ID) throw kaguraFailure_("BOUND_SHEET_REQUIRED");
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000)) throw kaguraFailure_("SYNC_ALREADY_RUNNING");
  try {
    const now=new Date(),day=kaguraDay_(now,"Asia/Tokyo",0),fetched=Utilities.formatDate(now,"Asia/Tokyo","yyyy-MM-dd HH:mm:ss");
    const log=(id,status,note)=>kaguraUpsert_(ss,KAGURA_ANALYTICS_SYNC.RUNS,KAGURA_ANALYTICS_SYNC.RUN_HEADER,[[id,status,fetched,note]]);
    const free=props.getProperty("KAGURA_ANALYTICS_FREE_CONFIRMED")==="yes";
    const property=props.getProperty("KAGURA_GA4_PROPERTY_ID");
    if(!free || !/^\d+$/.test(property||"")) {
      log(day,"setup_required",free?"PROPERTY_ID_REQUIRED":"FREE_SETUP_NOT_CONFIRMED");
      throw kaguraFailure_(free?"PROPERTY_ID_REQUIRED":"FREE_SETUP_NOT_CONFIRMED");
    }
    // Validate all destination schemas before spending an API request.
    try {
      kaguraTable_(ss,KAGURA_ANALYTICS_SYNC.DAILY,KAGURA_ANALYTICS_SYNC.DAILY_HEADER);
      kaguraTable_(ss,KAGURA_ANALYTICS_SYNC.DETAIL,KAGURA_ANALYTICS_SYNC.DETAIL_HEADER);
    } catch(error) {log(day,"error",kaguraErrorCode_(error));throw kaguraFailure_("DESTINATION_INVALID");}
    const results=[];
    for(const source of ["GA4","GSC"]) {
      const key="KAGURA_ANALYTICS_LAST_SUCCESS_"+source;
      const config=source==="GA4"?property+"|"+(props.getProperty("KAGURA_GA4_TIMEZONE")||"Asia/Tokyo"):KAGURA_ANALYTICS_SYNC.SITE;
      if(props.getProperty(key)===day && props.getProperty("KAGURA_ANALYTICS_CONFIG_"+source)===config) {
        results.push(props.getProperty("KAGURA_ANALYTICS_STATE_"+source)||"success");continue;
      }
      const attemptKey="KAGURA_ANALYTICS_ATTEMPTS_"+source;
      const previous=String(props.getProperty(attemptKey)||"").split(":");
      const attempts=previous[0]===day?Number(previous[1])||0:0;
      if(attempts>=KAGURA_ANALYTICS_SYNC.MAX_ATTEMPTS) {log(day+"-"+source,"error","DAILY_ATTEMPT_LIMIT; automatic retries stopped");results.push("error");continue;}
      props.setProperty(attemptKey,day+":"+(attempts+1));
      try {
        const data=source==="GA4"?kaguraCollectGa4_(property,props.getProperty("KAGURA_GA4_TIMEZONE")||"Asia/Tokyo",now,fetched):kaguraCollectGsc_(now,fetched);
        kaguraUpsert_(ss,KAGURA_ANALYTICS_SYNC.DAILY,KAGURA_ANALYTICS_SYNC.DAILY_HEADER,data.daily);
        // Details hold the latest successful snapshot per source, not 28-day copies every day.
        kaguraUpsert_(ss,KAGURA_ANALYTICS_SYNC.DETAIL,KAGURA_ANALYTICS_SYNC.DETAIL_HEADER,data.details,source);
        log(day+"-"+source,data.status,data.note+"; saved/readback verified; attempt="+(attempts+1));
        props.setProperty("KAGURA_ANALYTICS_CONFIG_"+source,config);
        props.setProperty("KAGURA_ANALYTICS_STATE_"+source,data.status);
        props.setProperty(key,day); // Only after data and execution record readbacks.
        results.push(data.status);
      } catch(error) {
        try {
          log(day+"-"+source,"error",kaguraErrorCode_(error)+"; source not confirmed; previous/partial rows must not be used as current");
        } catch(logError) {
          // Preserve independent-source progress even when the error ledger is broken.
          // Normal success/overall ledger readbacks remain mandatory; no success guard here.
          console.error("ANALYTICS_ERROR_LOG_FAILED; source="+source+"; cause="+kaguraErrorCode_(error)+"; ledger="+kaguraErrorCode_(logError));
        }
        results.push("error");
      }
    }
    const status=results.includes("error")?(results.some(x=>x!=="error")?"partial":"error"):results.includes("no_data")?"no_data":"success";
    log(day,status,"GA4="+results[0]+"; GSC="+results[1]+"; independent saves; no_data/not_returned are not zero");
    if(status==="success" || status==="no_data") props.setProperty("KAGURA_ANALYTICS_LAST_SUCCESS",day);
    // An optional companion must never break the existing GA4/GSC success state.
    let sessionSnapshot = {status:'unavailable'};
    if (typeof kaguraSyncSessionSnapshot_ === 'function') {
      try { sessionSnapshot = kaguraSyncSessionSnapshot_(ss,now); }
      catch (error) { sessionSnapshot = {status:'error',reason:kaguraErrorCode_(error)}; }
    }
    if(status==="partial" || status==="error") throw kaguraFailure_("SYNC_"+status.toUpperCase());
    return {status,sources:results,sessionSnapshot};
  } finally {lock.releaseLock();}
}
/** Owner-only explicit opt-in after the first verified sync. No VC trigger changes. */
function installKaguraAnalyticsDailyTrigger() {
  const props=PropertiesService.getScriptProperties();
  const ga4=props.getProperty("KAGURA_ANALYTICS_LAST_SUCCESS_GA4"),gsc=props.getProperty("KAGURA_ANALYTICS_LAST_SUCCESS_GSC");
  const config=props.getProperty("KAGURA_GA4_PROPERTY_ID")+"|"+(props.getProperty("KAGURA_GA4_TIMEZONE")||"Asia/Tokyo");
  if(props.getProperty("KAGURA_ANALYTICS_FREE_CONFIRMED")!=="yes" || !ga4 || ga4!==gsc ||
    props.getProperty("KAGURA_ANALYTICS_CONFIG_GA4")!==config ||
    props.getProperty("KAGURA_ANALYTICS_CONFIG_GSC")!==KAGURA_ANALYTICS_SYNC.SITE) throw kaguraFailure_("FIRST_VERIFIED_SYNC_REQUIRED");
  const existing=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==="dailyKaguraAnalyticsSync");
  if(existing.length>1) throw kaguraFailure_("DUPLICATE_TRIGGERS_REVIEW_REQUIRED");
  if(existing.length===1) return {status:"already_installed"};
  ScriptApp.newTrigger("dailyKaguraAnalyticsSync").timeBased().inTimezone("Asia/Tokyo").atHour(7).everyDays(1).create();
  return {status:"installed",schedule:"07:00-08:00 Asia/Tokyo; approximate"};
}
/** Same-day retry (2026-11-15 owner request): 2026-11-15 07:31 run hit the 6-minute limit and nothing retried that day.
 * Runs the daily sync again only when today's run did not finish; otherwise no API requests.
 * Per-source success guards and the 2 attempts/day limit stay as they are. */
function retryKaguraAnalyticsSync() {
  const props=PropertiesService.getScriptProperties(),day=kaguraDay_(new Date(),"Asia/Tokyo",0);
  const sessionDone=typeof kaguraSyncSessionSnapshot_!=="function"||props.getProperty("KAGURA_SESSION_LAST_SUCCESS")===day;
  if(props.getProperty("KAGURA_ANALYTICS_LAST_SUCCESS")===day && sessionDone) return {status:"already_synced"};
  return dailyKaguraAnalyticsSync();
}
/** Owner-only, after the daily trigger exists. 08:00-09:00 JST: after the 07 run, before the 09:00 analysis task. */
function installKaguraAnalyticsRetryTrigger() {
  const triggers=ScriptApp.getProjectTriggers();
  if(!triggers.some(t=>t.getHandlerFunction()==="dailyKaguraAnalyticsSync")) throw kaguraFailure_("DAILY_TRIGGER_REQUIRED");
  const existing=triggers.filter(t=>t.getHandlerFunction()==="retryKaguraAnalyticsSync");
  if(existing.length>1) throw kaguraFailure_("DUPLICATE_TRIGGERS_REVIEW_REQUIRED");
  if(existing.length===1) return {status:"already_installed"};
  ScriptApp.newTrigger("retryKaguraAnalyticsSync").timeBased().inTimezone("Asia/Tokyo").atHour(8).everyDays(1).create();
  return {status:"installed",schedule:"08:00-09:00 Asia/Tokyo; approximate"};
}
/** MEAS-20261214-1 (2026-12-19): same-day check of today's overall 14_計測実行 row (ID = date only).
 * Reads the ledger only: no GA4/GSC request, no write, no mail scope. When the row is missing or not
 * "success" it throws, so the trigger's own failure notification (set to "immediately") emails the owner.
 * A missed run caused by expired authorization stops this trigger too; the PC-side check
 * (scripts/admin/measure-check.mjs) covers that case. */
function checkKaguraAnalyticsRunToday() {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss || ss.getId()!==KAGURA_ANALYTICS_SYNC.SPREADSHEET_ID) throw kaguraFailure_("BOUND_SHEET_REQUIRED");
  const day=kaguraDay_(new Date(),"Asia/Tokyo",0),name=KAGURA_ANALYTICS_SYNC.RUNS,header=KAGURA_ANALYTICS_SYNC.RUN_HEADER;
  const sheet=ss.getSheetByName(name);
  if(!sheet || !sheet.getLastRow()) throw kaguraFailure_("RUN_MISSING_"+day);
  const rows=sheet.getRange(1,1,sheet.getLastRow(),header.length).getValues();
  if(rows[0].join()!==header.join()) throw kaguraFailure_("SHEET_HEADERS_MISMATCH");
  const zone=ss.getSpreadsheetTimeZone();
  const row=rows.slice(1).find(r=>{try{return String(kaguraOverallId_(r[0],name,header,zone))===day;}catch(e){return false;}});
  if(!row) throw kaguraFailure_("RUN_MISSING_"+day);
  if(row[1]!=="success") throw kaguraFailure_("RUN_NOT_SUCCESS_"+day+"_"+(/^[a-z_]{1,20}$/.test(row[1])?row[1].toUpperCase():"UNKNOWN"));
  return {status:"ok",day};
}
/** Owner-only, after the retry trigger exists. 09:00-10:00 JST: after the 08 retry. */
function installKaguraAnalyticsCheckTrigger() {
  const triggers=ScriptApp.getProjectTriggers();
  if(!triggers.some(t=>t.getHandlerFunction()==="retryKaguraAnalyticsSync")) throw kaguraFailure_("RETRY_TRIGGER_REQUIRED");
  const existing=triggers.filter(t=>t.getHandlerFunction()==="checkKaguraAnalyticsRunToday");
  if(existing.length>1) throw kaguraFailure_("DUPLICATE_TRIGGERS_REVIEW_REQUIRED");
  if(existing.length===1) return {status:"already_installed"};
  ScriptApp.newTrigger("checkKaguraAnalyticsRunToday").timeBased().inTimezone("Asia/Tokyo").atHour(9).everyDays(1).create();
  return {status:"installed",schedule:"09:00-10:00 Asia/Tokyo; approximate"};
}
