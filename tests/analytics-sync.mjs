import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { parseRuns, checkRuns } from "../scripts/admin/measure-check.mjs";
import { opsSection } from "../scripts/admin/overview.mjs";

const code=readFileSync("scripts/apps-script/analytics-sheet-sync.gs","utf8");
export function harness({sessions=false} = {}) {
  const props={},tabs=new Map(),calls=[],triggers=[];
  let released=0;
  const diagnostics=[];
  const state={coerceOverallId:false,coerceDates:false,sheetZone:"Asia/Tokyo",brokenRunRead:false,gaFailure:false,gaMetrics:{},funnelRows:undefined,funnelRowCount:undefined,funnelStatus:false,deviceRows:undefined,deviceStatus:200,brokenFunnelRead:false,gscStatus:200,pageStatus:200,pageRows:undefined,brokenPageRead:false,empty:false,zone:"Asia/Tokyo",query:"=private_formula()",brokenRead:false};
  const ss={getSpreadsheetTimeZone:()=>state.sheetZone,getId:()=>"13wwhjxbh9SH0xMXpd8uhNGgiCTv6gJ52qEBNMB-x8vY",getSheetByName:name=>tabs.get(name),insertSheet(name){
    const s={values:[],formats:new Map(),maxRows:1000,getLastRow(){return this.values.length;},getMaxRows(){return this.maxRows;},
      insertRowsAfter(_at,count){this.maxRows+=count;},setFrozenRows(){},getRange(r,c,n,width){return {
        getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:width},(_,j)=>{
          let value=s.values[r-1+i]?.[c-1+j]??"";
          const field=s.values[0]?.[c-1+j];
          if(state.coerceDates && r-1+i>0 && ["date","from","to","fetched_at_JST"].includes(field) && typeof value==='string' && /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}:\d{2})?$/.test(value)) {
            const offset=state.sheetZone==='Asia/Tokyo'?'+09:00':'-07:00';
            value=new FixedDate(value.replace(' ','T')+(value.length===10?'T00:00:00':'')+offset);
          }
          if(state.coerceOverallId && name==='14_計測実行' && r-1+i>0 && c-1+j===0 && typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) value=new FixedDate(value+'T00:00:00'+(state.sheetZone==='Asia/Tokyo'?'+09:00':'-07:00'));
          if(state.brokenSessionRead && name==='13_計測内訳' && s.values[r-1+i]?.[1]==='GA4_SESSION' && j===7)return 'corrupt';
          if(state.brokenSessionLedger && name==='14_計測実行' && String(s.values[r-1+i]?.[0]).endsWith('-GA4_SESSION') && j===3)return 'corrupt';
          if(state.brokenRunRead && name==='14_計測実行' && r-1+i>0 && c-1+j===3)return 'corrupt';
          if(state.brokenFunnelRead&&name==="13_計測内訳"&&s.values[r-1+i]?.[2]==="page_event"&&j===7)return "corrupt";
          if(state.brokenPageRead&&name==="13_計測内訳"&&s.values[r-1+i]?.[2]==="page"&&s.values[r-1+i]?.[1]==="GSC"&&j===7)return "corrupt";
          return state.brokenRead&&name==="12_計測日次"&&r===1&&i===1&&j===4?"corrupt":value;
        })),
        setNumberFormat(format){
          if(state.formatFailure)throw new Error('format failed');
          for(let i=0;i<n;i++)for(let j=0;j<width;j++)s.formats.set((r-1+i)+','+(c-1+j),format);
        },
        setValues(rows){rows.forEach((row,i)=>{s.values[r-1+i]??=[];row.forEach((v,j)=>{
          // Model write-time parsing: changing the format after this is too late.
          if(state.coerceDimensions && r-1+i>0 && s.values[0]?.[c-1+j]==='dimension' &&
            (state.ignorePlainText || s.formats.get((r-1+i)+','+(c-1+j))!=='@') && typeof v==='string') {
            if(/^\d{1,2}\/\d{1,2}$/.test(v))v=new FixedDate('2026-'+v.split('/').map(x=>x.padStart(2,'0')).join('-')+'T00:00:00+09:00');
            else if(/^\d{4}-\d{2}-\d{2}$/.test(v))v=new FixedDate(v+'T00:00:00+09:00');
            else if(/^\d+(?:\.\d+)?$/.test(v))v=Number(v);
          }
          s.values[r-1+i][c-1+j]=v;
        });});},
        clearContent(){s.values.splice(r-1,n);},setWrap(){}
      };}
    };tabs.set(name,s);return s;
  }};
  class FixedDate extends Date { constructor(...args){super(...(args.length?args:[state.now||'2026-10-23T22:30:00Z']));} }
  const context={Map,Date:FixedDate,Number,Array,JSON,Object,String,encodeURIComponent,console:{error:msg=>diagnostics.push(msg)},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k],setProperty:(k,v)=>{props[k]=v;}})},
    SpreadsheetApp:{getActiveSpreadsheet:()=>ss,flush(){}},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){released++;}})},
    Utilities:{formatDate(date,zone,pattern){
      const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date).map(x=>[x.type,x.value]));
      const day=parts.year+'-'+parts.month+'-'+parts.day,time=parts.hour+':'+parts.minute+':'+parts.second;
      return pattern==='HH:mm:ss'?time:pattern.includes('HH')?day+' '+time:day;
    }},
    AnalyticsData:{Properties:{runReport(request){
      calls.push({source:"GA4",request});
      if(request.dimensions.length===0) {
        if(state.sessionFailure)throw new Error('403 secret-response-token');
        return {metricHeaders:request.metrics,rows:state.sessionEmpty?[]:[{metricValues:[{value:state.sessionZero?'0':'2'},{value:state.sessionZero?'0':'7'}]}],
          metadata:{timeZone:state.sessionZone||state.zone,subjectToThresholding:!!state.sessionThreshold}};
      }
      if(state.gaFailure)throw new Error("403 Permission denied: secret-response-token");
      // 広告クリックの内訳(MEAS-20261110-1): ページのパスを正規表現で絞る要求。固定ページの page_event とは別に扱う
      // 公式サイトへのクリックの内訳(MEAS-20261117-1)も同じ形の要求。イベント名の絞り込みで見分ける
      if(request.dimensionFilter?.andGroup?.expressions?.[0]?.filter?.stringFilter) {
        const official=request.dimensionFilter.andGroup.expressions[1]?.filter?.inListFilter?.values?.includes("official_link_click");
        const kind=official?"official_page":request.dimensions.length===2?"aff_page":request.dimensions[0].name==="pagePath"?"aff_detail":"aff_placement";
        if(state.affFailure?.[kind])throw new Error(state.affFailure[kind]);
        const sample={pagePath:"/events/test-1.html",eventName:official?"official_link_click":"affiliate_click","customEvent:affiliate_partner":"jalan","customEvent:affiliate_placement":"event_stay"};
        const rows=state.affRows?.[kind]!==undefined?state.affRows[kind]:state.empty?[]:[{dimensionValues:request.dimensions.map(d=>({value:sample[d.name]})),metricValues:[{value:"1"}]}];
        return {dimensionHeaders:request.dimensions,metricHeaders:request.metrics,rows,rowCount:rows.length,metadata:{timeZone:state.zone}};
      }
      // 再訪した人の数(MEAS-20261226-1): 初めて / 2回目以降の人数
      if(request.dimensions[0].name==="newVsReturning") {
        if(state.repeatFailure)throw new Error(state.repeatFailure);
        return {dimensionHeaders:request.dimensions,metricHeaders:request.metrics,rows:state.userTypeRows??(state.empty?[]:[["new","80","90"],["returning","20","60"],["","0","1"],["(not set)","0","2"]].map(([type,users,visits])=>({dimensionValues:[{value:type}],metricValues:[{value:users},{value:visits}]}))),metadata:{timeZone:state.zone}};
      }
      const dimension=request.dimensions[0].name,funnel=request.dimensions.length===2;
      if(funnel&&state.funnelStatus)throw new Error("403 secret-response");
      const value={date:"20261020",sessionSourceMedium:"google / organic",deviceCategory:"mobile",pagePath:"/",eventName:"page_view"}[dimension];
      return {dimensionHeaders:request.dimensions,metricHeaders:request.metrics,rows:funnel&&state.funnelRows!==undefined?state.funnelRows:state.empty?[]:[{
        dimensionValues:request.dimensions.map(d=>({value:d.name==="eventName"&&funnel?"affiliate_click":value})),metricValues:request.metrics.map(m=>({value:dimension==="sessionSourceMedium"&&m.name in state.gaMetrics?state.gaMetrics[m.name]:m.name==="engagementRate"?"0.5":"1"}))
      }],rowCount:funnel&&state.funnelRowCount!==undefined?state.funnelRowCount:state.empty?0:1,metadata:{timeZone:state.zone}};
    }}},
    ScriptApp:{getOAuthToken:()=>"secret-oauth-token",getProjectTriggers:()=>triggers,
      newTrigger(handler){const builder={timeBased(){return this;},inTimezone(zone){this.zone=zone;return this;},
        atHour(hour){this.hour=hour;return this;},everyDays(days){this.days=days;return this;},create(){
          triggers.push({getHandlerFunction:()=>handler,zone:this.zone,hour:this.hour,days:this.days});return triggers.at(-1);
        }};return builder;}
    },
    UrlFetchApp:{fetch(_url,options){
      if(_url.startsWith("https://analyticsdata.googleapis.com/")) {
        calls.push({source:"GA4",request:JSON.parse(options.payload),url:_url,options});
        const counts=state.visitCounts??(state.empty?[]:[100,20,8,5,3,2,1,1,0,0]);
        const body=state.visitBody??JSON.stringify({funnelTable:{dimensionHeaders:[{name:"funnelStepName"}],metricHeaders:[{name:"activeUsers"},{name:"funnelStepCompletionRate"}],
          rows:counts.map((n,i)=>({dimensionValues:[{value:(i+1)+". visit"+(i+1)}],metricValues:[{value:String(n)},{value:"0.5"}]})).sort((a,b)=>a.dimensionValues[0].value<b.dimensionValues[0].value?-1:1)}}); // 実の GA4 と同じく文字の順(1, 10, 2, …)
        return {getResponseCode:()=>state.visitStatus??200,getContentText:()=>body};
      }
      const request=JSON.parse(options.payload);calls.push({source:"GSC",request});
      const kind=request.dimensions[0],value=kind==="date"?"2026-10-20":kind==="page"?"https://kagurameguri.jp/guide.html":kind==="device"?"MOBILE":state.query;
      return {getResponseCode:()=>kind==="page"?state.pageStatus:kind==="device"?state.deviceStatus:state.gscStatus,getContentText:()=>JSON.stringify({rows:kind==="device"&&state.deviceRows!==undefined?state.deviceRows:kind==="page"&&state.pageRows!==undefined?state.pageRows:state.empty?[]:[{keys:[value],clicks:1,impressions:10,ctr:0.1,position:5}]})};
    }}
  };
  runInNewContext(code,context);
  if(sessions) runInNewContext(readFileSync('scripts/apps-script/analytics-session-report.gs','utf8')+'\n'+readFileSync('scripts/apps-script/analytics-session-sync.gs','utf8'),context);
  const ready=()=>{props.KAGURA_ANALYTICS_FREE_CONFIRMED="yes";props.KAGURA_GA4_PROPERTY_ID="123456";};
  const run=()=>{try{return context.dailyKaguraAnalyticsSync();}catch(error){return {error:error.message};}};
  const records=name=>tabs.get(name)?.values.slice(1)||[];
  const log=id=>records("14_計測実行").find(row=>row[0]===id);
  return {props,tabs,calls,triggers,state,context,ss,ready,run,records,log,diagnostics,get released(){return released;}};
}

export function analyticsSyncTests({ok,section}) {
  section("分析保存: 独立取得・保存照合・エラー診断・日次制御");
  for(const query of ['4/7','2027-04-07','00123','1.50','=SUM(1,2)','+123','@example','-123']) {
    const text=harness({sessions:true});text.ready();text.state.coerceDimensions=true;text.state.coerceDates=true;text.state.query=query;
    ok(text.run().status==='success'&&text.props.KAGURA_SESSION_LAST_SUCCESS==='2026-10-24','文字列dimensionを保存し全媒体のreadback成功 '+query);
    const row=text.records('13_計測内訳').find(r=>r[1]==='GSC'&&r[2]==='query');
    ok(row[6]===(/^[=+@-]/.test(query)?"'"+query:query)&&row[7]==='[1,10,0.1,5]','原文と式escape・metrics_jsonを維持 '+query);
    ok([...text.tabs.get('13_計測内訳').formats.keys()].every(k=>k.endsWith(',6'))&&text.tabs.get('12_計測日次').formats.size===0&&text.tabs.get('14_計測実行').formats.size===0,'書式変更はdimensionデータ列だけ');
    ok(typeof text.records('12_計測日次').find(r=>r[1]==='GA4')[4]==='string'&&typeof text.records('12_計測日次').find(r=>r[0]==='GA4-2026-10-20')[4]==='number','空欄と数値指標の型を保持');
  }
  const repair=harness({sessions:true});repair.ready();repair.state.coerceDimensions=true;repair.state.ignorePlainText=true;repair.state.query='4/7';
  ok(repair.run().error==='SYNC_PARTIAL'&&!repair.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&!repair.props.KAGURA_ANALYTICS_LAST_SUCCESS,'日付への型変化は比較を緩めず拒否');
  ok(repair.records('13_計測内訳').find(r=>r[1]==='GSC'&&r[2]==='query')[6] instanceof repair.context.Date,'旧挙動の失敗後に日付化された部分行が残る');
  const preserved=JSON.stringify(repair.records('13_計測内訳').filter(r=>r[1]!=='GSC'));
  repair.state.ignorePlainText=false;
  // A stale partial row absent from the fresh result must also be removed.
  repair.tabs.get('13_計測内訳').values.push(['stale-partial','GSC','query','','','','old','[]','','']);
  ok(repair.run().status==='success'&&repair.props.KAGURA_ANALYTICS_LAST_SUCCESS==='2026-10-24','通常の2回目で原文を再取得して全体ガード更新');
  ok(repair.records('13_計測内訳').filter(r=>r[1]==='GSC'&&r[2]==='query').length===1&&repair.records('13_計測内訳').find(r=>r[1]==='GSC'&&r[2]==='query')[6]==='4/7','部分行を重複なく置換し古い行を除去');
  ok(JSON.stringify(repair.records('13_計測内訳').filter(r=>r[1]!=='GSC'))===preserved&&repair.calls.filter(c=>c.source==='GA4').length===17&&repair.calls.filter(c=>c.source==='GSC').length===8,'GA4と実在GA4_SESSIONの成功行・APIスキップを維持');
  const limited=harness({sessions:true});limited.ready();limited.state.coerceDimensions=true;limited.state.ignorePlainText=true;limited.state.query='4/7';limited.run();limited.run();const limitedCount=limited.calls.length;limited.state.ignorePlainText=false;
  ok(limited.run().error==='SYNC_PARTIAL'&&limited.calls.length===limitedCount&&!limited.props.KAGURA_ANALYTICS_LAST_SUCCESS,'修正後も1日2回上限を超えず全体成功にしない');
  const formatting=harness();formatting.ready();formatting.state.formatFailure=true;
  ok(formatting.run().error==='SYNC_ERROR'&&!formatting.props.KAGURA_ANALYTICS_LAST_SUCCESS,'書式指定失敗は未確認のまま成功ガードを更新しない');
  for(const zone of ['Asia/Tokyo','America/Los_Angeles']) {
    const dates=harness();dates.ready();dates.state.coerceDates=true;dates.state.sheetZone=zone;
    ok(dates.run().status==='success',`日付/日時のDate読戻をシート時間帯で照合 ${zone}`);
    const count=dates.calls.length;
    ok(dates.run().status==='success'&&dates.calls.length===count,`Date履歴再読込でも同日重複抑止 ${zone}`);
    ok(dates.records('13_計測内訳').some(r=>r[2]==='page_event')&&dates.records('13_計測内訳').some(r=>r[1]==='GSC'&&r[2]==='device'),'追加内訳まで保存する');
  }
  for(const zone of ['Asia/Tokyo','America/Los_Angeles']) {
    const ids=harness();ids.ready();ids.state.coerceDates=true;ids.state.coerceOverallId=true;ids.state.sheetZone=zone;
    ok(ids.run().status==='success'&&ids.props.KAGURA_ANALYTICS_LAST_SUCCESS==='2026-10-24',`全体IDがDateでも全体readbackを確認 ${zone}`);
    const before=ids.calls.length;ids.run();
    ok(ids.calls.length===before&&ids.records('14_計測実行').filter(r=>r[0]==='2026-10-24').length===1,`旧Date IDを同じキーに正規化し全体行重複なし ${zone}`);
    ok(ids.records('14_計測実行').some(r=>r[0]==='2026-10-24-GA4')&&ids.records('14_計測実行').some(r=>r[0]==='2026-10-24-GSC'),'媒体別IDのsuffix維持');
  }
  const ids=harness(),DId=ids.context.Date,header=['ID','status','fetched_at_JST','notes'];
  const cmpId=(id,name='14_計測実行')=>ids.context.kaguraComparable_([header,[id,'success','2026-10-24 07:30:00','verified']],header,'Asia/Tokyo',name);
  ok(cmpId(new DId('2026-10-23T15:00:00Z'))===cmpId('2026-10-24'),'全体IDの暦日はJSTで照合');
  ok(cmpId(new DId('2026-10-23T15:00:00Z'))!==cmpId('2026-10-25'),'別日のIDは不一致');
  ok(cmpId(new DId('2026-10-23T15:00:00Z'))!==cmpId('2026-10-24-GA4'),'Date IDと媒体suffix IDは不一致');
  ok(cmpId(46319)!==cmpId('46319'),'数値IDと文字列IDを同一視しない');
  ok(cmpId(new DId('2026-10-23T15:00:00Z'),'12_計測日次')!==cmpId('2026-10-24','12_計測日次'),'別シートのIDは日付正規化しない');
  for(const raw of ['invalid','2026-10-23T15:00:01Z','2026-10-23T15:00:00.001Z']) {let rejected=false;try{cmpId(new DId(raw));}catch(_){rejected=true;}ok(rejected,'不正/非0時/ミリ秒IDを拒否 '+raw);}
  const retryId=harness();retryId.ready();retryId.run();
  const ledger=retryId.tabs.get('14_計測実行'),DateId=retryId.context.Date;
  ledger.values.find(r=>r[0]==='2026-10-24')[0]=new DateId('2026-10-23T15:00:00Z');
  ledger.values.push(['2026-10-24','success','2026-10-24 07:30:00','unverified duplicate']);
  ledger.values.push([new DateId('2026-10-22T15:00:00Z'),'error','2026-10-23 07:30:00','historical']);
  delete retryId.props.KAGURA_ANALYTICS_LAST_SUCCESS;
  retryId.state.coerceOverallId=true;retryId.state.coerceDates=true;
  const requestCount=retryId.calls.length;
  ok(retryId.run().status==='success'&&retryId.calls.length===requestCount&&retryId.props.KAGURA_ANALYTICS_LAST_SUCCESS==='2026-10-24','媒体成功/全体未確認からAPI再取得なしで全体readback成功後にガード更新');
  ok(retryId.records('14_計測実行').filter(r=>r[0]==='2026-10-24').length===1&&retryId.records('14_計測実行').some(r=>r[0]==='2026-10-23'&&r[3]==='historical'),'Dateと文字列の同日IDを更新で集約し別日の履歴を保持');
  delete retryId.props.KAGURA_ANALYTICS_LAST_SUCCESS;retryId.state.brokenRunRead=true;
  ok(retryId.run().error==='SHEET_READBACK_MISMATCH'&&!retryId.props.KAGURA_ANALYTICS_LAST_SUCCESS&&retryId.calls.length===requestCount,'全体記録に本当の不一致があればガード未更新、API再取得なし');
  const cmp=harness(),compare=(rows,header)=>cmp.context.kaguraComparable_(rows,header,'Asia/Tokyo');
  const D=cmp.context.Date;
  ok(compare([['date'],[new D('2026-10-19T15:00:00Z')]],['date'])===compare([['date'],['2026-10-20']],['date']),'UTC前日でも日付はシート暦日を保持');
  ok(compare([['fetched_at_JST'],[new D('2026-10-23T22:30:00Z')]],['fetched_at_JST'])!==compare([['fetched_at_JST'],['2026-10-24 07:30:01']],['fetched_at_JST']),'日時1秒差は不一致');
  ok(compare([['sessions'],[1]],['sessions'])!==compare([['sessions'],['1']],['sessions']),'数値と文字列を同一視しない');
  ok(compare([['dimension'],["'=SUM(1)"]],['dimension'])===compare([['dimension'],['=SUM(1)']],['dimension']),'数式escapeの既存比較を保持');
  let nonMidnight=false;try{compare([['date'],[new D('2026-10-20T01:00:00Z')]],['date']);}catch(_){nonMidnight=true;}
  ok(nonMidnight,'日付欄の余計な時刻を切り捨てない');
  let invalidDate=false;try{compare([['date'],[new D('invalid')]],['date']);}catch(_){invalidDate=true;}
  ok(invalidDate,'不正Dateを空欄やnullとして受理しない');
  ok(compare([['dimension'],[new D('2026-10-19T15:00:00Z')]],['dimension'])!==compare([['dimension'],['2026-10-20']],['dimension']),'日付正規化をdimension列へ拡張しない');
  const corruptedDates=harness();corruptedDates.ready();corruptedDates.state.coerceDates=true;corruptedDates.state.brokenPageRead=true;
  ok(corruptedDates.run().error==='SYNC_PARTIAL'&&!corruptedDates.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&corruptedDates.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4,'Date正規化後も実データ破損は成功にしない');
  const logging=harness();logging.ready();logging.state.gaFailure=true;logging.state.brokenRunRead=true;
  ok(logging.run().error==='SHEET_READBACK_MISMATCH'&&logging.calls.some(c=>c.source==='GSC'),'エラー記録の不一致でもGSC取得へ進み、全体を成功としない');
  ok(!logging.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4&&!logging.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&!logging.props.KAGURA_ANALYTICS_LAST_SUCCESS,'実行記録が壊れた場合は成功ガードを更新しない');
  ok(logging.diagnostics.length===2&&!logging.diagnostics.join().includes('secret')&&logging.released===1,'安全な原因コードだけ診断しロック解放');
  const h=harness();
  ok(!h.context.checkKaguraAnalyticsSetup().readyForOwnerTest&&h.calls.length===0,"設定診断はAPIを呼ばない");
  ok(h.run().error==="FREE_SETUP_NOT_CONFIRMED"&&h.calls.length===0&&h.log("2026-10-24")[1]==="setup_required","無料条件未確認を実行台帳に記録しAPIを止める");
  h.props.KAGURA_ANALYTICS_FREE_CONFIRMED="yes";
  ok(h.run().error==="PROPERTY_ID_REQUIRED"&&h.calls.length===0,"プロパティ未設定もAPIなしで理由を区別する");
  h.ready();
  ok(h.run().status==="success"&&h.calls.length===16,"1回の正常実行は16読取(GA4 12＋GSC 4)で成功");
  const daily=h.records("12_計測日次"),ga=daily.find(r=>r[0]==="GA4-2026-10-20"),gsc=daily.find(r=>r[0]==="GSC-2026-10-20");
  ok(daily.length===56&&ga[4]===1&&gsc[4]===""&&gsc[8]===1,"28日×2媒体を別定義で保存");
  ok(ga[3]==="Asia/Tokyo"&&gsc[3]==="America/Los_Angeles","GA4とGSCの異なる時間帯を保持");
  const missing=daily.find(r=>r[0]==="GA4-2026-10-23");
  ok(missing[4]===""&&missing[12].includes("not_returned"),"未返却日を明示して0アクセスと混同しない");
  ok(h.calls.find(c=>c.source==="GSC").request.endDate==="2026-10-22"&&h.calls[0].request.dateRanges[0].endDate==="2026-10-23","GSCのPT前日とGA4のプロパティ前日を使う");
  h.run();ok(h.calls.length===16,"同日成功済みの媒体を再取得しない");
  const details=h.records("13_計測内訳");
  const pageRequest=h.calls.find(c=>c.source==="GSC"&&c.request.dimensions[0]==="page").request;
  ok(JSON.stringify(pageRequest)==='{"startDate":"2026-09-25","endDate":"2026-10-22","dimensions":["page"],"type":"web","dataState":"final","rowLimit":1000}',"GSC page単独・PTの28日・final・最大1000件、追加filter/paginationなし");
  ok(h.calls.filter(c=>c.source==="GSC").map(c=>c.request.dimensions.join()).join()==="date,query,page,device","既存date/queryとpageを別要求にし、query×pageを取得しない");
  const page=details.find(r=>r[1]==="GSC"&&r[2]==="page");
  ok(page[0]==="GSC-page-2026-10-22-https://kagurameguri.jp/guide.html"&&page[3]==="2026-09-25"&&page[4]==="2026-10-22"&&page[5]==="America/Los_Angeles"&&page[7]==="[1,10,0.1,5]","page専用IDとURL・期間・時間帯・4指標を既存内訳列へ保存");
  ok(page[8].includes("page aggregation differs from property totals")&&h.log("2026-10-24-GSC")[3].includes("page:")&&h.log("2026-10-24-GSC")[3].includes("saved/readback verified"),"ページ集約と全体の差を注記し、page取得と保存読戻を実行記録へ残す");
  ok(details.some(r=>r[6]==="'=private_formula()"),"検索語の数式注入を防止");
  h.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4="";h.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC="";
  h.run();ok(h.records("13_計測内訳").length===details.length,"媒体の最新内訳を置換し日々の同じ28日分を蓄積しない");
  ok(h.records("14_計測実行").filter(r=>r[0]==="2026-10-24-GA4").length===1,"同日再取得は元の実行IDを更新");

  const partial=harness();partial.ready();partial.state.gscStatus=403;
  ok(partial.run().error==="SYNC_PARTIAL"&&partial.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4==="2026-10-24"&&!partial.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC,"GSC失敗でもGA4を保存し全体はpartial");
  ok(partial.log("2026-10-24-GSC")[3].includes("GSC_HTTP_403")&&!JSON.stringify(partial.records("14_計測実行")).includes("secret"),"HTTP原因を安全なコードで残しトークン/応答本文を残さない");
  partial.state.gscStatus=200;partial.run();
  ok(partial.calls.filter(c=>c.source==="GA4").length===12&&partial.calls.filter(c=>c.source==="GSC").length===5,"再実行では失敗した媒体だけ取得");

  const failed=harness();failed.ready();failed.state.gaFailure=true;failed.state.gscStatus=429;
  failed.run();failed.run();const count=failed.calls.length;failed.run();
  ok(failed.calls.length===count&&failed.log("2026-10-24-GSC")[3].includes("DAILY_ATTEMPT_LIMIT"),"媒体別の失敗試行は1日2回までで停止");
  ok(failed.released===3,"失敗時にもロックを解放");

  const mismatch=harness();mismatch.ready();mismatch.state.zone="UTC";
  ok(mismatch.run().error==="SYNC_PARTIAL"&&mismatch.log("2026-10-24-GA4")[3].includes("GA4_TIMEZONE_MISMATCH")&&mismatch.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC,"GA4時間帯不一致は保存せずGSCは継続");
  const empty=harness();empty.ready();empty.state.empty=true;
  ok(empty.run().status==="no_data"&&empty.records("12_計測日次").every(r=>r[4]===""&&r[8]===""),"空応答はno_dataとして保存し0で埋めない");
  ok(empty.run().status==="no_data","成功ガード後も空応答をsuccessへ誤変換しない");

  const corrupt=harness();corrupt.ready();corrupt.state.brokenRead=true;
  ok(corrupt.run().error==="SYNC_PARTIAL"&&!corrupt.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4,"書込後の読戻不一致では成功時刻を進めない");
  const headers=harness();headers.ready();headers.ss.insertSheet("12_計測日次").values=[["wrong"]];
  ok(headers.run().error==="DESTINATION_INVALID"&&headers.calls.length===0&&headers.log("2026-10-24")[3]==="SHEET_HEADERS_MISMATCH","保存先の列不一致はAPI取得前に台帳へ記録");
  let rejected=false;try{h.context.kaguraReportRows_({dimensionHeaders:[{name:"date"}],metricHeaders:[{name:"sessions"}],rows:[{dimensionValues:[{value:"20261020"}],metricValues:[{value:"NaN"}]}]},["date"],["sessions"]);}catch(_){rejected=true;}
  ok(rejected,"不正な数値を0へ変換しない");
  section("分析保存: 常連(くり返し来る人)の人数(MEAS-20261226-1)");
  const rep=harness();rep.ready();
  const people=(x,kind)=>x.records("13_計測内訳").filter(r=>r[2]===kind);
  ok(rep.run().status==="success"&&people(rep,"user_type").map(r=>r[6]+r[7]).join()==="new[80,90],returning[20,60],(blank)[0,1],(not set)[0,2]","初めて・2回目以降の人数と訪問数を保存");
  ok(people(rep,"visit_count").length===10&&people(rep,"visit_count")[2][6]==="visits>=03"&&people(rep,"visit_count")[2][7]==="[8]"&&people(rep,"visit_count")[2][8].includes("cumulative"),"N回以上来た人数を、1〜10回の累計で保存");
  const visitCall=rep.calls.find(c=>c.url),visitReq=visitCall.request;
  ok(visitCall.url==="https://analyticsdata.googleapis.com/v1alpha/properties/123456:runFunnelReport"&&visitCall.options.followRedirects===false&&visitReq.funnel.isOpenFunnel===false&&visitReq.funnel.steps.length===10&&visitReq.funnel.steps.every(x=>x.filterExpression.funnelEventFilter.eventName==="session_start")&&visitReq.dateRanges[0].startDate==="2026-09-26"&&visitReq.dateRanges[0].endDate==="2026-10-23","session_start を10段くり返す閉じたファネルを、同じ28日で要求");
  ok(!/userId|clientId|userPseudoId|sessionId/i.test(JSON.stringify(rep.calls)),"人・端末・訪問のIDは要求しない");
  for(const [label,change,kind,code] of [
    ["権限エラー",{visitStatus:403},"visit_count","GA4_FUNNEL_HTTP_403"],
    ["JSONでない応答",{visitBody:"secret-body"},"visit_count","GA4_FUNNEL_JSON_INVALID"],
    ["形の違う応答",{visitBody:"{}"},"visit_count","GA4_SCHEMA_INVALID"],
    ["段が抜けた応答",{visitBody:JSON.stringify({funnelTable:{dimensionHeaders:[{name:"funnelStepName"}],metricHeaders:[{name:"activeUsers"}],rows:[["1. visit1","5"],["3. visit3","2"]].map(([a,b])=>({dimensionValues:[{value:a}],metricValues:[{value:b}]}))}})},"visit_count","GA4_SCHEMA_INVALID"],
    ["回数が増えると人数も増える応答",{visitCounts:[5,6]},"visit_count","GA4_SCHEMA_INVALID"],
    ["user_type の失敗",{repeatFailure:"429 quota secret"},"user_type","QUOTA_EXCEEDED"],
    ["user_type の想定外の値",{userTypeRows:[{dimensionValues:[{value:"private"}],metricValues:[{value:"1"},{value:"1"}]}]},"user_type","GA4_SCHEMA_INVALID"]
  ]) {
    const bad=harness();bad.ready();Object.assign(bad.state,change);
    const other=kind==="visit_count"?"user_type":"visit_count";
    ok(bad.run().status==="success"&&!people(bad,kind).length&&people(bad,other).length>0&&bad.log("2026-10-24-GA4")[3].includes(kind+": unavailable ("+code+")")&&!/secret|private/.test(JSON.stringify(bad.records("14_計測実行"))),"任意の内訳なので、失敗しても GA4 の成功は変えず、理由だけ残す: "+label);
  }
  const none=harness();none.ready();none.state.visitCounts=[];none.run();
  ok(!people(none,"visit_count").length&&none.log("2026-10-24-GA4")[3].includes("missing steps are not zero; no_rows"),"返ってこない段は 0 人として保存しない");
  const manual=harness();manual.ready();manual.run();
  const others=JSON.stringify(manual.records("13_計測内訳").filter(r=>!["user_type","visit_count"].includes(r[2]))),used=manual.calls.length;
  manual.state.visitCounts=[90,10];manual.context.console.log=()=>{};
  ok(manual.context.syncKaguraRepeatVisitors().visit_count==="visits>=01=[90] visits>=02=[10]"&&manual.calls.length===used+2&&JSON.stringify(manual.records("13_計測内訳").filter(r=>!["user_type","visit_count"].includes(r[2])))===others,"手動の取得は2要求だけで、ほかの内訳を変えない");
  const notReady=harness();let refused="";try{notReady.context.syncKaguraRepeatVisitors();}catch(e){refused=e.message;}
  ok(refused==="REPEAT_EXISTING_SETUP_REQUIRED"&&notReady.calls.length===0,"手動の取得も、設定の確認が済むまで API を呼ばない");
  const trigger=harness();trigger.ready();rejected=false;
  try{trigger.context.installKaguraAnalyticsDailyTrigger();}catch(_){rejected=true;}
  ok(rejected&&trigger.triggers.length===0,"初回の両媒体保存成功前にトリガーを作らない");
  trigger.run();trigger.triggers.push({getHandlerFunction:()=>"dailyValueCommerceSync"});
  trigger.context.installKaguraAnalyticsDailyTrigger();trigger.context.installKaguraAnalyticsDailyTrigger();
  ok(trigger.triggers.length===2&&trigger.triggers[1].zone==="Asia/Tokyo"&&trigger.triggers[1].hour===7&&trigger.triggers[1].days===1,"本人起動のトリガー設定は日次7時台で冪等、VCトリガーを維持");
  // 2026-11-15 運営者の依頼: 7時台が時間切れで止まった日は、8時台にもう一度取り直す(9時の分析より前)。そろっている日は API を呼ばない
  { const before=trigger.calls.length;
    ok(trigger.context.retryKaguraAnalyticsSync().status==="already_synced"&&trigger.calls.length===before,"取り直し: その日の分がそろっていれば、APIを呼ばない");
    trigger.context.installKaguraAnalyticsRetryTrigger();trigger.context.installKaguraAnalyticsRetryTrigger();
    const retries=trigger.triggers.filter(t=>t.getHandlerFunction()==="retryKaguraAnalyticsSync");
    ok(trigger.triggers.length===3&&retries.length===1&&retries[0].zone==="Asia/Tokyo"&&retries[0].hour===8&&retries[0].days===1,"取り直しのトリガーは8時台に1つだけ(何度設定しても増えない)、日次・VCのトリガーは維持");
    const none=harness();none.ready();rejected=false;
    try{none.context.installKaguraAnalyticsRetryTrigger();}catch(_){rejected=true;}
    ok(rejected&&none.triggers.length===0,"日次のトリガーがないうちは、取り直しのトリガーを作らない");
    const cut=harness();cut.ready();cut.props.KAGURA_ANALYTICS_ATTEMPTS_GA4="2026-10-24:1";
    const res=cut.context.retryKaguraAnalyticsSync();
    ok(res.status==="success"&&cut.props.KAGURA_ANALYTICS_LAST_SUCCESS==="2026-10-24"&&cut.log("2026-10-24-GA4")[3].includes("attempt=2"),"取り直し: 7時台が途中で止まった日は、同じ処理をもう一度動かす(1日2回までの上限の内)");
    const both=harness({sessions:true});both.ready();both.run();const n=both.calls.length;
    ok(both.context.retryKaguraAnalyticsSync().status==="already_synced"&&both.calls.length===n,"取り直し: 訪問の内訳までそろっていれば、APIを呼ばない"); }
  // MEAS-20261214-1: 今日の全体の行(ID が日付だけ)が無い・success でなければ、例外で止める(トリガーの失敗の通知でメールが届く)。台帳を読むだけ
  { const chk=(h)=>{try{return h.context.checkKaguraAnalyticsRunToday().status;}catch(e){return e.message;}};
    const ok1=harness();ok1.ready();ok1.run();const n0=ok1.calls.length;
    ok(chk(ok1)==="ok"&&ok1.calls.length===n0,"当日点検: 今日の全体の行が success なら通り、APIを呼ばない");
    const date=harness();date.ready();date.run();date.state.coerceOverallId=true;
    ok(chk(date)==="ok","当日点検: シートが ID を日付の値で返しても、今日の行として読む");
    const none=harness();none.ready();
    ok(chk(none)==="RUN_MISSING_2026-10-24","当日点検: 今日の行が無ければ RUN_MISSING_<日付> で止める");
    const part=harness();part.ready();part.state.gaFailure=true;part.run();
    ok(/^RUN_NOT_SUCCESS_2026-10-24_(PARTIAL|ERROR)$/.test(chk(part)),"当日点検: success でなければ、状態を添えて止める");
    const n1=part.records("14_計測実行").length;chk(part);
    ok(part.records("14_計測実行").length===n1,"当日点検: 台帳に書き込まない");
    let rejected=false;try{none.context.installKaguraAnalyticsCheckTrigger();}catch(_){rejected=true;}
    ok(rejected&&none.triggers.length===0,"当日点検のトリガーは、取り直しのトリガーがあるときだけ作る");
    trigger.context.installKaguraAnalyticsCheckTrigger();trigger.context.installKaguraAnalyticsCheckTrigger();
    const checks=trigger.triggers.filter(t=>t.getHandlerFunction()==="checkKaguraAnalyticsRunToday");
    ok(checks.length===1&&checks[0].hour===9&&checks[0].zone==="Asia/Tokyo"&&trigger.triggers.length===4,"当日点検のトリガーは9時台に1つだけ。ほかのトリガーは維持"); }
  // PC側の点検(scripts/admin/measure-check.mjs)。14_計測実行 をコネクタで読んだ表から、今日の取得を確かめる
  { const at=(t)=>Date.parse(t);
    const csv='ID,status,fetched_at_JST,notes\n2026/12/18,success,2026-12-18 07:31:00,\n2026-12-19-GA4,error,2026-12-19 07:30:00,"QUOTA, x"\n2026-12-19,partial,2026-12-19 07:31:00,"GA4=error; GSC=success"\n';
    const runs=parseRuns(csv);
    ok(runs.length===3&&runs[1].notes==="QUOTA, x","PC側の点検: CSV(引用符のカンマ)を読む");
    const f=checkRuns(runs,at("2026-12-19T09:10:00+09:00"));
    ok(f.state==="failed"&&f.alert&&f.message.includes("partial"),"PC側の点検: 今日の全体の行が success でなければ知らせる(GA4 だけの行は全体の行と見なさない)");
    ok(f.recentMissing.includes("2026-12-17")&&!f.recentMissing.some(d=>d.startsWith("2026-12-18")),"PC側の点検: 直近7日の抜けた日を出す(2026/12/18 の書き方も日付として読む)");
    const vals={values:[["ID","status","fetched_at_JST","notes"],["2026-12-19","success","2026-12-19 07:40:00",""]]};
    ok(checkRuns(parseRuns(vals),at("2026-12-19T09:10:00+09:00")).state==="ok","PC側の点検: Sheets のコネクタの形({values})を読み、success なら知らせない");
    const early=checkRuns(parseRuns(vals),at("2026-12-20T08:30:00+09:00")),late=checkRuns(parseRuns(vals),at("2026-12-20T09:00:00+09:00"));
    ok(early.state==="waiting"&&!early.alert&&late.state==="missing"&&late.alert,"PC側の点検: 9:00 前は待ち、9:00 を過ぎても無ければ知らせる");
    ok(checkRuns(parseRuns("見出しのない表"),at("2026-12-19T09:10:00+09:00")).state==="unreadable","PC側の点検: 表が読めなければ、読めないと知らせる(成功と見なさない)");
    const sig=(mc)=>opsSection({state:{updated:"2026-12-18",snapshot:{health:{successDays7:7}}},series:{days:{}},measureCheck:mc,today:"2026-12-19",nowMs:at("2026-12-19T10:00:00+09:00")}).signals.find(s=>s.id==="measure");
    ok(sig(f).state==="stop"&&sig({...f,day:"2026-12-18"}).state==="ok"&&sig(checkRuns(parseRuns(vals),at("2026-12-19T09:10:00+09:00"))).detail.includes("今日の取得: 済み"),"管理者用ページの「計測」: 今日の点検で抜け・失敗があれば停止(前の日の点検は使わない)"); }
  const config=harness();config.ready();config.run();config.props.KAGURA_GA4_PROPERTY_ID="999999";config.run();
  ok(config.calls.filter(c=>c.source==="GA4").length===24,"プロパティ設定変更時に別プロパティの成功記録を流用しない");
  config.props.KAGURA_GA4_PROPERTY_ID="777777";rejected=false;
  try{config.context.installKaguraAnalyticsDailyTrigger();}catch(_){rejected=true;}
  ok(rejected,"設定変更後に旧プロパティの成功でトリガーを作らない");
  const wrongSheet=harness();wrongSheet.ready();wrongSheet.ss.getId=()=>"another-sheet";
  ok(wrongSheet.run().error==="BOUND_SHEET_REQUIRED"&&wrongSheet.calls.length===0,"指定以外のSheetへデータを保存しない");

  section("GSCページ内訳: 上限・失敗・置換・読戻");
  const pageRow=(url="https://kagurameguri.jp/guide.html")=>({keys:[url],clicks:1,impressions:10,ctr:0.1,position:5});
  const capped=harness();capped.ready();capped.state.pageRows=Array.from({length:1000},(_,i)=>pageRow("https://kagurameguri.jp/events/test-"+i+".html"));
  ok(capped.run().status==="success"&&capped.calls.length===16&&capped.records("13_計測内訳").filter(r=>r[1]==="GSC"&&r[2]==="page").length===1000,"1000ページでも追加ページングせず1回で保存する");
  ok(capped.log("2026-10-24-GSC")[3].includes("limit reached; completeness not guaranteed")&&capped.records("13_計測内訳").filter(r=>r[1]==="GSC"&&r[2]==="page").every(r=>r[8].includes("limit reached")),"上限到達を行と実行ログの両方に残し、全件とは扱わない");
  const gaSnapshot=JSON.stringify(capped.records("13_計測内訳").filter(r=>r[1]==="GA4"));
  const historicalDaily=[...capped.records("12_計測日次").find(r=>r[1]==="GSC")];historicalDaily[0]="GSC-2026-08-01";historicalDaily[2]="2026-08-01";
  const historicalRun=["2026-08-02-GSC","success","2026-08-02 07:30:00","saved/readback verified"];
  capped.tabs.get("12_計測日次").values.push(historicalDaily);capped.tabs.get("14_計測実行").values.push(historicalRun);
  capped.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC="";capped.state.pageRows=[];
  ok(capped.run().status==="success"&&capped.records("13_計測内訳").filter(r=>r[1]==="GSC"&&r[2]==="page").length===0,"page空応答でも日次があれば媒体success、古い1000ページを清掃して0行へ置換");
  ok(capped.log("2026-10-24-GSC")[3].includes("missing pages are not zero; no_rows")&&JSON.stringify(capped.records("13_計測内訳").filter(r=>r[1]==="GA4"))===gaSnapshot&&capped.records("13_計測内訳").some(r=>r[1]==="GSC"&&r[2]==="query"),"空pageは0指標を捏造せず、GA4とGSC queryは維持");
  ok(JSON.stringify(capped.records("12_計測日次").find(r=>r[0]===historicalDaily[0]))===JSON.stringify(historicalDaily)&&JSON.stringify(capped.log(historicalRun[0]))===JSON.stringify(historicalRun),"page最新置換でも期間外の日次履歴・過去日の実行記録は保持");
  const pageFailure=harness();pageFailure.ready();pageFailure.run();
  const oldDaily=JSON.stringify(pageFailure.records("12_計測日次")),oldDetails=JSON.stringify(pageFailure.records("13_計測内訳"));
  pageFailure.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC="";pageFailure.state.pageStatus=403;
  ok(pageFailure.run().error==="SYNC_PARTIAL"&&!pageFailure.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&pageFailure.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4==="2026-10-24","pageだけ失敗した場合もGSC全体を未確認とし、GA4成功を維持");
  ok(JSON.stringify(pageFailure.records("12_計測日次"))===oldDaily&&JSON.stringify(pageFailure.records("13_計測内訳"))===oldDetails&&pageFailure.log("2026-10-24-GSC")[3].includes("GSC_HTTP_403"),"page取得失敗は既存GSC日次/query/pageを置換せず、エラーを記録");
  const attempts=pageFailure.calls.length;pageFailure.run();ok(pageFailure.calls.length===attempts,"page失敗も同じ媒体別2回上限に含め、自動再試行を増やさない");
  for(const rows of [[pageRow("")],[pageRow("not-a-url")],[pageRow(null)],[pageRow("https://other.test/")],[pageRow("https://kagurameguri.jp/ bad")],[{...pageRow(),clicks:null}],[{...pageRow(),keys:[]}],[pageRow(),pageRow()],[null],Array.from({length:1001},(_,i)=>pageRow("https://kagurameguri.jp/"+i))]) {
    const invalid=harness();invalid.ready();invalid.state.pageRows=rows;
    ok(invalid.run().error==="SYNC_PARTIAL"&&invalid.log("2026-10-24-GSC")[3].includes("GSC_SCHEMA_INVALID")&&!invalid.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&invalid.records("13_計測内訳").every(r=>r[1]==="GA4"),"不正pageのキー・指標・重複・過剰行を成功や0に変換しない");
  }
  const readback=harness();readback.ready();readback.state.brokenPageRead=true;
  ok(readback.run().error==="SYNC_PARTIAL"&&readback.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4&&!readback.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&readback.log("2026-10-24-GSC")[3].includes("SHEET_READBACK_MISMATCH"),"page保存の読戻不一致はGSC成功を更新せずGA4を保持");
  readback.state.brokenPageRead=false;
  ok(readback.run().status==="success"&&readback.calls.filter(c=>c.source==="GA4").length===12&&readback.calls.filter(c=>c.source==="GSC").length===8&&readback.records("13_計測内訳").filter(r=>r[1]==="GSC"&&r[2]==="page").length===1,"読戻失敗後はGSCだけ再取得し、pageを重複させず回復する");

  section("意思決定用内訳: 流入元品質・固定ページ導線・検索端末");
  const sourceReq=h.calls.find(c=>c.source==="GA4"&&c.request.dimensions[0].name==="sessionSourceMedium").request;
  ok(sourceReq.metrics.map(m=>m.name).join()==="sessions,engagedSessions,engagementRate"&&sourceReq.dimensions.length===1,"流入元の既存1要求に品質2指標だけを追加する");
  const sourceRow=details.find(r=>r[1]==="GA4"&&r[2]==="source");
  ok(sourceRow[7]==="[1,1,0.5]"&&sourceRow[8].includes("schema=2"),"sourceの旧sessions先頭を維持し、3指標の順序とschemaを明示");
  const funnelReq=h.calls.find(c=>c.source==="GA4"&&c.request.dimensions.length===2).request;
  const filters=funnelReq.dimensionFilter.andGroup.expressions.map(e=>e.filter),pages=filters[0].inListFilter.values,events=filters[1].inListFilter.values;
  ok(funnelReq.dimensions.map(d=>d.name).join()==="pagePath,eventName"&&funnelReq.metrics.map(m=>m.name).join()==="eventCount"&&funnelReq.limit===1000&&funnelReq.dateRanges[0].startDate==="2026-09-26"&&funnelReq.dateRanges[0].endDate==="2026-10-23","ページ別導線はGA4時間帯28日・標準2dimension・eventCount・1000件上限");
  ok(filters.map(f=>f.fieldName).join()==="pagePath,eventName"&&filters.every(f=>f.inListFilter.caseSensitive)&&events.join()==="official_link_click,affiliate_click,affiliate_view","API側で既存の公式/広告イベントだけをcase-sensitive完全一致で限定");
  const regular=JSON.parse(readFileSync('data/regular.json','utf8')).map(r=>'/regular/'+r.id+'.html');
  const fixed=['/','/index.html','/guide.html','/experiences.html','/weekend.html','/this-month.html','/map.html','/calendar.html','/kagura/index.html',...regular];
  ok(pages.length===15&&new Set(pages).size===pages.length&&pages.every(p=>fixed.includes(p)),"許可パスはrepoの固定ページと実在定期公演だけで任意slugを含まない");
  const browser=readFileSync('scripts/client/analytics-events.js','utf8')+readFileSync('scripts/client/affiliate.js','utf8');
  ok(events.every(e=>browser.includes(e))&&!JSON.stringify(funnelReq).includes('pageLocation'),"新規イベントやフルURL・利用者IDの要求を追加しない");
  const funnelRow=details.find(r=>r[2]==="page_event");
  ok(funnelRow[0]==='GA4-page_event-2026-10-23-["/","affiliate_click"]'&&funnelRow[6]==='["/","affiliate_click"]'&&funnelRow[7]==='[1]'&&funnelRow[8].includes('not users or conversions'),"page_eventはJSONの複合dimension/IDで衝突を避け、イベント件数を人数や成約と区別");
  const deviceReq=h.calls.find(c=>c.source==="GSC"&&c.request.dimensions[0]==="device").request;
  ok(deviceReq.dimensions.length===1&&deviceReq.startDate==='2026-09-25'&&deviceReq.endDate==='2026-10-22'&&deviceReq.dataState==='final'&&deviceReq.type==='web'&&deviceReq.rowLimit===1000,"GSC deviceはPTの28日・final・webの単独集約");
  const deviceRow=details.find(r=>r[1]==='GSC'&&r[2]==='device');
  ok(deviceRow[0]==='GSC-device-2026-10-22-MOBILE'&&deviceRow[7]==='[1,10,0.1,5]'&&deviceRow[8].includes('not additive'),"GSC端末4指標とGA4端末sessionsを別媒体・別IDで保持");
  const optional=harness();optional.ready();optional.state.gaMetrics={engagedSessions:null,engagementRate:''};
  ok(optional.run().status==='success'&&optional.records('13_計測内訳').find(r=>r[2]==='source')[7]==='[1,null,null]'&&optional.log('2026-10-24-GA4')[3].includes('optional_metrics_missing (not zero)'),"任意品質指標の値欠損はnullと注記で保存し、sessionsや0と取り違えない");
  for(const metrics of [{sessions:null},{engagedSessions:'NaN'},{engagedSessions:'-1'},{engagedSessions:'2'},{engagementRate:'1.1'},{engagementRate:'Infinity'}]) {
    const invalid=harness();invalid.ready();invalid.state.gaMetrics=metrics;
    ok(invalid.run().error==='SYNC_PARTIAL'&&!invalid.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4&&invalid.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&invalid.log('2026-10-24-GA4')[3].includes('GA4_METRIC_INVALID'),"必須sessions欠損・不正品質指標ではGA4を成功にせずGSC保存を継続");
  }
  const route=(path='/',event='affiliate_click',value='1')=>({dimensionValues:[{value:path},{value:event}],metricValues:[{value}]});
  for(const rows of [[route('/guide.html?email=secret')],[route('/user/private-name.html')],[route('/events/private-name.html')],[route('/%67uide.html')],[route('/','purchase')],[route('/','affiliate_click',null)],[route(),route()]]) {
    const invalid=harness();invalid.ready();invalid.state.funnelRows=rows;
    ok(invalid.run().error==='SYNC_PARTIAL'&&!invalid.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4&&invalid.records('13_計測内訳').every(r=>r[1]==='GSC')&&!JSON.stringify(invalid.records('14_計測実行')).includes('private-name'),"返却側もパス/イベント/指標/複合ID重複を検証し、不正値を保存・ログ出力しない");
  }
  const replace=harness();replace.ready();replace.run();
  const gscSnapshot=JSON.stringify(replace.records('13_計測内訳').filter(r=>r[1]==='GSC'));
  replace.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4='';replace.state.funnelRows=[route('/guide.html','affiliate_click','2'),route('/guide.html','affiliate_view','3')];replace.state.gaMetrics={sessions:'4',engagedSessions:'2',engagementRate:'0.5'};
  ok(replace.run().status==='success'&&replace.records('13_計測内訳').filter(r=>r[2]==='page_event').length===2&&replace.records('13_計測内訳').find(r=>r[2]==='source')[7]==='[4,2,0.5]'&&JSON.stringify(replace.records('13_計測内訳').filter(r=>r[1]==='GSC'))===gscSnapshot,'sourceを同じIDで更新し古いpage_eventを置換、GSC原本を保持');
  const emptyNew=harness();emptyNew.ready();emptyNew.state.funnelRows=[];emptyNew.state.deviceRows=[];
  ok(emptyNew.run().status==='success'&&emptyNew.records('13_計測内訳').every(r=>r[2]!=='page_event'&&!(r[1]==='GSC'&&r[2]==='device'))&&emptyNew.log('2026-10-24-GA4')[3].includes('page_event:')&&emptyNew.log('2026-10-24-GSC')[3].includes('missing devices are not zero; CTR/position are not additive; no_rows'),'新内訳が空でも日次があればsuccess、架空0行を作らずno_rowsを記録');
  for(const rows of [[pageRow('PHONE')],[pageRow('mobile')],[pageRow('MOBILE'),pageRow('MOBILE')],[{...pageRow('TABLET'),ctr:2}]]) {
    const invalid=harness();invalid.ready();invalid.state.deviceRows=rows;
    ok(invalid.run().error==='SYNC_PARTIAL'&&invalid.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4&&!invalid.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&invalid.log('2026-10-24-GSC')[3].includes('GSC_SCHEMA_INVALID'),'GSC端末は3種の列挙値・重複なし・正しい数値だけを保存');
  }
  const failNew=harness();failNew.ready();failNew.run();const saved=JSON.stringify(failNew.records('13_計測内訳'));
  failNew.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4='';failNew.state.funnelStatus=true;
  ok(failNew.run().error==='SYNC_PARTIAL'&&JSON.stringify(failNew.records('13_計測内訳'))===saved&&failNew.calls.filter(c=>c.source==='GSC').length===4,'page_event要求失敗ではGA4の旧スナップショットを保持し成功済みGSCを再取得しない');
  const corruptFunnel=harness();corruptFunnel.ready();corruptFunnel.state.brokenFunnelRead=true;
  ok(corruptFunnel.run().error==='SYNC_PARTIAL'&&!corruptFunnel.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4&&corruptFunnel.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC&&corruptFunnel.log('2026-10-24-GA4')[3].includes('SHEET_READBACK_MISMATCH'),'複合dimension行のreadback不一致でも成功ガードを進めない');
  corruptFunnel.state.brokenFunnelRead=false;
  ok(corruptFunnel.run().status==='success'&&corruptFunnel.records('13_計測内訳').filter(r=>r[2]==='page_event').length===1&&corruptFunnel.calls.filter(c=>c.source==='GA4').length===24&&corruptFunnel.calls.filter(c=>c.source==='GSC').length===4,'読戻失敗はGA4だけ上限内で再取得し、重複なく回復する');
  const truncated=harness();truncated.ready();truncated.state.funnelRowCount=1001;
  ok(truncated.run().status==='success'&&truncated.records('13_計測内訳').find(r=>r[2]==='page_event')[8].includes('truncated')&&truncated.calls.length===16,'GA4返却件数が総行数より少なければ打切り注記、追加ページングなし');
  const deviceFailure=harness();deviceFailure.ready();deviceFailure.run();const prior=JSON.stringify(deviceFailure.records('13_計測内訳'));
  deviceFailure.props.KAGURA_ANALYTICS_LAST_SUCCESS_GSC='';deviceFailure.state.deviceStatus=429;
  ok(deviceFailure.run().error==='SYNC_PARTIAL'&&JSON.stringify(deviceFailure.records('13_計測内訳'))===prior&&deviceFailure.log('2026-10-24-GSC')[3].includes('GSC_HTTP_429')&&deviceFailure.calls.filter(c=>c.source==='GA4').length===12,'device要求失敗でもGSC旧行を保持しGA4成功と取得回数を維持');
  let badHeader=false;
  try{h.context.kaguraReportRows_({dimensionHeaders:[{name:'sessionSourceMedium'}],metricHeaders:[{name:'sessions'}],rows:[]},['sessionSourceMedium'],['sessions','engagedSessions','engagementRate'],['engagedSessions','engagementRate']);}catch(_){badHeader=true;}
  ok(badHeader,'任意指標でも列定義欠落はschemaエラーとし、旧配列を新schemaとして誤読しない');

  section("広告クリックの内訳(MEAS-20261110-1): 全ページのページ別・広告別、失敗しても本体は止めない");
  const S=runInNewContext(code+";KAGURA_ANALYTICS_SYNC",{});
  const isOfficialReq=r=>r.dimensionFilter.andGroup.expressions[1].filter.inListFilter.values.includes("official_link_click");
  const affReqs=h.calls.filter(c=>c.source==="GA4"&&c.request.dimensionFilter?.andGroup?.expressions?.[0]?.filter?.stringFilter).map(c=>c.request).filter(r=>!isOfficialReq(r));
  ok(affReqs.length>=2&&affReqs.length%2===0&&affReqs[0].dimensions.map(d=>d.name).join()==="pagePath,eventName"&&affReqs[1].dimensions.map(d=>d.name).join()==="pagePath,customEvent:affiliate_partner,customEvent:affiliate_placement,eventName"&&affReqs.every(r=>r.metrics.map(m=>m.name).join()==="eventCount"&&r.limit===1000&&r.dateRanges[0].startDate==="2026-09-26"&&r.dateRanges[0].endDate==="2026-10-23"),"ページ別(標準の項目だけ)と、ページ×広告×置き場所(カスタムディメンション)の2要求。28日・eventCount・1000件上限");
  const affFilters=affReqs.map(r=>r.dimensionFilter.andGroup.expressions.map(e=>e.filter));
  ok(affFilters.every(f=>f[0].fieldName==="pagePath"&&f[0].stringFilter.matchType==="FULL_REGEXP"&&f[0].stringFilter.caseSensitive===true&&f[0].stringFilter.value===S.AFF_ROUTE&&f[1].fieldName==="eventName"&&f[1].inListFilter.values.join()==="affiliate_click,affiliate_view"&&f[1].inListFilter.caseSensitive===true),"API側で、公開ページのパスの形と、広告の表示・クリックのイベントだけに絞る");
  ok(!JSON.stringify(affReqs).includes("pageLocation")&&!/user|client|session/i.test(affReqs.map(r=>r.dimensions.map(d=>d.name).join()).join()),"フルURL・利用者ID・セッションIDは要求しない");
  const affRoute=new RegExp(S.AFF_ROUTE);
  ok(["/","/events/hanamatsuri-toei-tsuki-2026.html","/regular/takachiho-jinja-kagura.html","/kagura/三川内神楽（大井地区）.html","/pref/広島県.html","/history/","/guide.html","/month/2026-11.html"].every(p=>affRoute.test(p)),"開催・定期公演・種類・県・歴史・案内のページのパスは通す");
  ok(["/events/x.html?email=a@example.jp","/user/private-name.html","/events/private name.html","/events/Private.html","/sponsor.html)にまとめています","/kagura/a/b.html","//evil.test/","/events/"].every(p=>!affRoute.test(p)),"クエリ付き・空白入り・大文字・想定外の階層のパスは通さない");
  const affPage=details.find(r=>r[2]==="aff_page"),affDetail=details.find(r=>r[2]==="aff_detail");
  ok(affPage?.[0]==='GA4-aff_page-2026-10-23-["/events/test-1.html","affiliate_click"]'&&affPage[6]==='["/events/test-1.html","affiliate_click"]'&&affPage[7]==='[1]'&&affPage[8].includes("events are not users or conversions")&&affPage[8].includes("missing rows are not zero"),"ページ別の内訳を、複合のIDと注記つきで保存する(件数は人数・成約ではない)");
  ok(affDetail?.[6]==='["/events/test-1.html","jalan","event_stay","affiliate_click"]'&&affDetail[7]==='[1]'&&affDetail[8].includes("(not set)=before custom dimension registration"),"広告・置き場所別の内訳を保存し、(not set) の意味を注記する");
  ok(h.log("2026-10-24-GA4")[3].includes("aff_page:")&&h.log("2026-10-24-GA4")[3].includes("aff_detail:"),"2つの内訳の取得を、実行記録に残す");
  const client=readFileSync('scripts/client/affiliate.js','utf8');
  const lists=[...client.matchAll(/!\[([^\]]+)\]\.includes\((partner|placement)\)/g)].map(m=>[m[2],m[1].replace(/'/g,"").split(",")]);
  // 一覧(includes)で調べる値に加えて、affiliate_placement に直接書いた値(宿のバナー・PR枠など)も、送る値に数える
  // (2026-11-15 の監査: PR枠の side_rail が Apps Script の一覧に無く、広告・置き場所別の内訳が取れなくなるところだった)
  const direct=[...client.matchAll(/affiliate_placement:([^,}]+)/g)].flatMap(m=>[...m[1].matchAll(/["']([a-z_]+)["']/g)].map(x=>x[1])).filter(v=>v!=="rail"&&v!=="stay"&&v!=="banner");
  lists.push(["placement",direct]);
  ok(direct.includes("side_rail")&&direct.includes("stay_banner"),"PR枠・宿のバナーの配置の値を、送る値として拾えている");
  const sent=(k)=>new Set(lists.filter(([n])=>n===k).flatMap(([,v])=>v));
  ok(sent("partner").size>0&&[...sent("partner")].every(v=>S.AFF_PARTNERS.includes(v))&&["jalan","rakuten","amazon"].every(v=>S.AFF_PARTNERS.includes(v)&&client.includes(v)),"サイトが送る広告主の値を、すべて受け入れる(一覧のずれを防ぐ)");
  ok(sent("placement").size>0&&[...sent("placement")].every(v=>S.AFF_PLACEMENTS.includes(v))&&["event_stay","stay_banner","travel_block"].every(v=>S.AFF_PLACEMENTS.includes(v)&&client.includes(v))&&S.AFF_PLACEMENTS.every(v=>client.includes(v))&&S.AFF_PARTNERS.every(v=>client.includes(v)),"サイトが送る置き場所の値を、すべて受け入れ、サイトにない値は受け入れない");

  // カスタムディメンションが GA4 に未登録(API がエラーを返す)でも、GA4 全体は成功のまま。ページ別は保存される
  const unreg=harness();unreg.ready();unreg.state.affFailure={aff_detail:"API call failed: Field customEvent:affiliate_partner is not a valid dimension. secret-response-body",aff_placement:"API call failed: Field customEvent:affiliate_partner is not a valid dimension. secret-response-body"};
  ok(unreg.run().status==="success"&&unreg.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4==="2026-10-24"&&unreg.props.KAGURA_ANALYTICS_LAST_SUCCESS==="2026-10-24","広告・置き場所別の取得に失敗しても、GA4 と全体は成功のまま");
  ok(unreg.log("2026-10-24-GA4")[3].includes("aff_detail: unavailable (GA4_DIMENSION_NOT_REGISTERED); optional breakdown not saved; missing is not zero")&&!JSON.stringify(unreg.records("14_計測実行")).includes("secret"),"未登録を安全な原因コードで実行記録に残し、APIの応答本文は残さない");
  ok(unreg.records("13_計測内訳").some(r=>r[2]==="aff_page")&&!unreg.records("13_計測内訳").some(r=>r[2]==="aff_detail"||r[2]==="aff_placement")&&unreg.records("13_計測内訳").some(r=>r[2]==="page_event")&&unreg.calls.length===16,"失敗した内訳だけを保存せず、ページ別・既存の内訳は保存する。取得回数も増やさない");
  const bothDown=harness();bothDown.ready();bothDown.state.affFailure={aff_page:"429 quota secret",aff_detail:"403 permission secret",aff_placement:"403 permission secret"};
  ok(bothDown.run().status==="success"&&!bothDown.records("13_計測内訳").some(r=>/^aff_/.test(r[2]))&&bothDown.log("2026-10-24-GA4")[3].includes("aff_page: unavailable (QUOTA_EXCEEDED)")&&bothDown.records("12_計測日次").length===56,"両方の内訳が失敗しても、日次と既存の内訳は保存する");
  // 登録後に取れるようになったら、次の取得で入る。古い行は残さない
  const recover=harness();recover.ready();recover.state.affFailure={aff_detail:"Field customEvent:affiliate_placement is not a valid dimension"};recover.run();
  recover.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4="";recover.state.affFailure={};
  ok(recover.run().status==="success"&&recover.records("13_計測内訳").filter(r=>r[2]==="aff_detail").length===1&&recover.records("13_計測内訳").filter(r=>r[2]==="aff_page").length===1,"登録のあとは、次の取得から広告・置き場所別が入る(重複なし)");
  const aff=(dims,value="1")=>({dimensionValues:dims.map(value=>({value})),metricValues:[{value}]});
  for(const rows of [[aff(["/events/private name.html","affiliate_click"])],[aff(["/user/secret-person.html","affiliate_click"])],[aff(["/events/a.html","purchase"])],[aff(["/events/a.html","affiliate_click"]),aff(["/events/a.html","affiliate_click"])],[aff(["/events/a.html","affiliate_click"],null)]]) {
    const invalid=harness();invalid.ready();invalid.state.affRows={aff_page:rows};
    ok(invalid.run().status==="success"&&!invalid.records("13_計測内訳").some(r=>r[2]==="aff_page")&&invalid.records("13_計測内訳").some(r=>r[2]==="aff_detail")&&/aff_page: unavailable \(GA4_(SCHEMA|METRIC)_INVALID\)/.test(invalid.log("2026-10-24-GA4")[3])&&!JSON.stringify(invalid.records("14_計測実行")).includes("secret-person")&&!JSON.stringify(invalid.records("13_計測内訳")).includes("private name"),"返ってきたパス・イベント・件数・重複を確かめ直し、想定外の値は保存も記録もしない(1行でも不正なら、その内訳は保存しない)");
  }
  for(const row of [["/events/a.html","unknown-shop","event_stay","affiliate_click"],["/events/a.html","jalan","made_up_place","affiliate_click"],["/events/a.html","jalan <b>","event_stay","affiliate_click"]]) {
    const invalid=harness();invalid.ready();invalid.state.affRows={aff_detail:[aff(row)]};
    ok(invalid.run().status==="success"&&!invalid.records("13_計測内訳").some(r=>r[2]==="aff_detail")&&invalid.log("2026-10-24-GA4")[3].includes("aff_detail: unavailable (GA4_SCHEMA_INVALID)"),"サイトが送らない広告主・置き場所の値は保存しない");
  }
  // MEAS-20261123-1: 置き場所×広告主の合計(ページを分けない)。ページ別の aff_detail が1000行で打ち切られても、クリックを全部数える
  { const h=harness();h.ready();h.run();
    const req=h.calls.find(c=>c.source==="GA4"&&c.request.dimensions[0]?.name==="customEvent:affiliate_partner")?.request;
    ok(req&&req.dimensions.map(d=>d.name).join()==="customEvent:affiliate_partner,customEvent:affiliate_placement,eventName"&&req.dimensionFilter.andGroup.expressions[0].filter.fieldName==="pagePath"&&req.dimensionFilter.andGroup.expressions[0].filter.stringFilter.matchType==="FULL_REGEXP","置き場所の合計は、ページを内訳にせず、公開ページの形だけに絞って取る");
    const row=h.records("13_計測内訳").find(r=>r[2]==="aff_placement");
    ok(row&&row[6]==='["jalan","event_stay","affiliate_click"]'&&row[7]==="[1]"&&row[8].includes("all public pages summed")&&row[8].includes("missing rows are not zero"),"置き場所の合計を、広告主・置き場所・イベント名の組で保存する");
    for(const bad of [["unknown-shop","event_stay","affiliate_click"],["jalan","made_up_place","affiliate_click"],["jalan","event_stay","purchase"]]) {
      const invalid=harness();invalid.ready();invalid.state.affRows={aff_placement:[aff(bad)]};
      ok(invalid.run().status==="success"&&!invalid.records("13_計測内訳").some(r=>r[2]==="aff_placement")&&invalid.records("13_計測内訳").some(r=>r[2]==="aff_detail")&&invalid.log("2026-10-24-GA4")[3].includes("aff_placement: unavailable (GA4_SCHEMA_INVALID)"),"置き場所の合計も、サイトが送らない値なら保存しない "+bad.join("/"));
    }
    const ok2=harness();ok2.ready();ok2.state.affRows={aff_placement:[aff(["(not set)","(not set)","affiliate_view"],"4"),aff(["rakuten","stay_banner","affiliate_click"],"2")]};
    ok(ok2.run().status==="success"&&ok2.records("13_計測内訳").filter(r=>r[2]==="aff_placement").map(r=>r[7]).join()==="[4],[2]","置き場所の合計の (not set) も、そのまま保存する"); }
  const unset=harness();unset.ready();unset.state.affRows={aff_detail:[aff(["/kagura/花祭.html","(not set)","(not set)","affiliate_view"],"12"),aff(["/kagura/花祭.html","rakuten-furusato","kagura_furusato","affiliate_click"],"3")]};
  ok(unset.run().status==="success"&&unset.records("13_計測内訳").filter(r=>r[2]==="aff_detail").map(r=>r[7]).join()==="[12],[3]","登録前の (not set) の行は、そのまま保存する(別の広告主に置き換えない)");
  const noAds=harness();noAds.ready();noAds.state.affRows={aff_page:[],aff_detail:[],aff_placement:[]};
  ok(noAds.run().status==="success"&&!noAds.records("13_計測内訳").some(r=>/^aff_/.test(r[2]))&&noAds.log("2026-10-24-GA4")[3].includes("missing rows are not zero; no_rows / aff_detail:"),"広告のイベントが1件もない期間は、0の行を作らず no_rows と記録する");

  section("公式サイトへ進んだ回数の内訳(MEAS-20261117-1): 開催・定期公演のページ別、上位200行、失敗しても本体は止めない");
  const offReqs=h.calls.filter(c=>c.source==="GA4"&&c.request.dimensionFilter?.andGroup?.expressions?.[0]?.filter?.stringFilter&&isOfficialReq(c.request)).map(c=>c.request);
  const offReq=offReqs[0],offFilters=offReq?.dimensionFilter.andGroup.expressions.map(e=>e.filter)??[];
  const ga4Runs=h.calls.filter(c=>c.source==="GA4"&&c.request.dimensions?.[0]?.name==="date").length;
  ok(ga4Runs>0&&offReqs.length===ga4Runs&&offReqs.every(r=>JSON.stringify(r)===JSON.stringify(offReq))&&offReq.dimensions.map(d=>d.name).join()==="pagePath,eventName"&&offReq.metrics.map(m=>m.name).join()==="eventCount"&&offReq.limit===200&&offReq.dateRanges[0].startDate==="2026-09-26"&&offReq.dateRanges[0].endDate==="2026-10-23","1回の取得で1要求。[ページ, イベント名]・eventCount・28日・200行まで");
  ok(offReq.orderBys[0].metric?.metricName==="eventCount"&&offReq.orderBys[0].desc===true&&offReq.orderBys[1].dimension?.dimensionName==="pagePath","多い順に並べて上位200行を取る(同数はパスの順)");
  ok(offFilters[0].fieldName==="pagePath"&&offFilters[0].stringFilter.matchType==="FULL_REGEXP"&&offFilters[0].stringFilter.caseSensitive===true&&offFilters[0].stringFilter.value===S.OFFICIAL_ROUTE&&offFilters[1].fieldName==="eventName"&&offFilters[1].inListFilter.values.join()==="official_link_click"&&offFilters[1].inListFilter.caseSensitive===true,"API側で、開催・定期公演のページのパスと official_link_click だけに絞る");
  ok(!JSON.stringify(offReq).includes("pageLocation")&&!JSON.stringify(offReq).includes("customEvent")&&!/user|client|session/i.test(offReq.dimensions.map(d=>d.name).join()),"フルURL・利用者ID・セッションID・カスタムディメンションは要求しない");
  const clientEvents=readFileSync("scripts/client/analytics-events.js","utf8"),offRoute=new RegExp(S.OFFICIAL_ROUTE);
  ok(clientEvents.includes('send("official_link_click"')&&/data-official-link/.test(clientEvents)&&clientEvents.includes("/^\\/(events|regular)\\/([A-Za-z0-9_-]+)\\.html$/"),"サイトは、開催・定期公演のページの「公式情報を見る」からだけ official_link_click を送る(新しく測るものはない)");
  ok(["/events/hanamatsuri-toei-tsuki-2026.html","/regular/takachiho-jinja-kagura.html","/events/npo-hiroshima-71199c5a25.html"].every(p=>offRoute.test(p))&&["/","/guide.html","/kagura/石見神楽.html","/events/x.html?email=a@example.jp","/events/private name.html","/events/a/b.html","/events/.html","//evil.test/events/a.html"].every(p=>!offRoute.test(p)),"開催・定期公演のページのパスだけを通す(クエリ付き・空白入り・ほかの階層は通さない)");
  const offRow=details.find(r=>r[2]==="official_page");
  ok(offRow?.[0]==='GA4-official_page-2026-10-23-["/events/test-1.html","official_link_click"]'&&offRow[6]==='["/events/test-1.html","official_link_click"]'&&offRow[7]==='[1]'&&offRow[8].includes("top 200 event/regular pages by eventCount")&&offRow[8].includes("events are not users or conversions")&&offRow[8].includes("missing rows are not zero"),"ページ別の回数を、複合のIDと注記つきで保存する(回数は人数・成約ではない)");
  ok(h.log("2026-10-24-GA4")[3].includes("official_page:"),"取得したことを、実行記録に残す");
  const offDown=harness();offDown.ready();offDown.state.affFailure={official_page:"429 quota secret-response"};
  ok(offDown.run().status==="success"&&offDown.props.KAGURA_ANALYTICS_LAST_SUCCESS_GA4==="2026-10-24"&&!offDown.records("13_計測内訳").some(r=>r[2]==="official_page")&&offDown.records("13_計測内訳").some(r=>r[2]==="aff_page")&&offDown.records("13_計測内訳").some(r=>r[2]==="page_event")&&offDown.log("2026-10-24-GA4")[3].includes("official_page: unavailable (QUOTA_EXCEEDED); optional breakdown not saved; missing is not zero")&&!JSON.stringify(offDown.records("14_計測実行")).includes("secret"),"取得に失敗しても GA4 は成功のまま。この内訳だけ保存せず、ほかの内訳は保存する");
  const off=(path,value="1",event="official_link_click")=>({dimensionValues:[{value:path},{value:event}],metricValues:[{value}]});
  for(const rows of [[off("/guide.html")],[off("/user/secret-person.html")],[off("/events/a.html","1","affiliate_click")],[off("/events/a.html"),off("/events/a.html")],[off("/events/a.html",null)],Array.from({length:201},(_,i)=>off(`/events/e-${i}.html`))]) {
    const invalid=harness();invalid.ready();invalid.state.affRows={official_page:rows};
    ok(invalid.run().status==="success"&&!invalid.records("13_計測内訳").some(r=>r[2]==="official_page")&&invalid.records("13_計測内訳").some(r=>r[2]==="aff_page")&&/official_page: unavailable \(GA4_(SCHEMA|METRIC)_INVALID\)/.test(invalid.log("2026-10-24-GA4")[3])&&!JSON.stringify(invalid.records("14_計測実行")).includes("secret-person"),"返ってきたパス・イベント・件数・重複・行数を確かめ直し、想定外なら保存も記録もしない");
  }
  const full=harness();full.ready();full.state.affRows={official_page:Array.from({length:200},(_,i)=>off(`/events/e-${i}.html`,String(200-i)))};
  ok(full.run().status==="success"&&full.records("13_計測内訳").filter(r=>r[2]==="official_page").length===200&&full.records("13_計測内訳").find(r=>r[2]==="official_page")[8].includes("limit reached; completeness not guaranteed"),"200行ちょうどなら、上位だけで全部ではないと注記する");
  const noClicks=harness();noClicks.ready();noClicks.state.affRows={official_page:[]};
  ok(noClicks.run().status==="success"&&!noClicks.records("13_計測内訳").some(r=>r[2]==="official_page")&&((n)=>n.slice(n.indexOf("official_page:")).split(" / ")[0].includes("missing rows are not zero; no_rows"))(noClicks.log("2026-10-24-GA4")[3]),"1回も押されていない期間は、0の行を作らず no_rows と記録する");
}
