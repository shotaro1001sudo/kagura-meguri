import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {parse} from '../scripts/adapters/national-official.mjs';
import {reconcile} from '../scripts/lib/collect-core.mjs';
import {fingerprint,recordWatch} from '../scripts/lib/source-watch.mjs';
import {strictRobotsAllows} from '../scripts/lib/strict-robots.mjs';
const sources=JSON.parse(readFileSync('data/sources.json','utf8'));
const newSources=sources.filter(s=>s.nationalExpansion);
assert.equal(newSources.length,18);
assert.equal(new Set(sources.map(s=>s.id)).size,sources.length);
assert(newSources.filter(s=>s.enabled).every(s=>s.termsChecked && s.requestDelayMs>=5000));
assert.equal(newSources.filter(s=>s.enabled && s.collectionMode==="events").length,3);
assert(newSources.filter(s=>s.collectionMode==='review').every(s=>s.adapter==='official-watch'));
const source=sources.find(s=>s.id==='iinan-kaguradan');
const sample=`<h2>2026年</h2>
<p>10月30日（金） 花栗地区 奉納神楽<br>場所:島根県飯石郡飯南町花栗1014 武内神社<br>時間:19:30～<br>演目:神降し</p>
<p>11月3日（祝） 出雲井神社例大祭奉納<br>場所:雲南市三刀屋町殿河内309 出雲井神社<br>時間:14:15〜<br>演目:大蛇</p>
<p>11月14日（土） ラジオ関西<br>場所:飯南町<br>時間:12:00～<br>※一般観覧不可</p>
<p>11月29日（日） 第34回神楽祭<br>場所:佐伯区民文化センターホール<br>時間:9:30開演(9:00開場) 飯南は16:40頃の出演</p>
<p>12月6日（日） 飯南神楽団20周年記念公演<br>場所:赤名農村環境改善センター<br>時間:10:00開演</p>
<h3>以下公演済み</h3><p>12月9日（水） 過去の神楽<br>場所:飯南町<br>時間:10:00開演</p>`;
const items=parse(sample,source);
assert.equal(items.length,3);assert.equal(items[0].start,'2026-10-30T19:30');
assert.equal(items[1].city,'雲南市');assert.equal(items[1].venue,'出雲井神社');
assert.equal(items[2].start,'2026-12-06T10:00');
assert.throws(()=>parse(sample.replace('<h2>2026年</h2>',''),source));
assert.throws(()=>parse(sample.replace('12月6日','2月31日'),source));
assert.equal(parse(sample.replace('時間:10:00開演','時間:10:00開演 中止'),source).length,2);
assert.equal(parse(sample.replace('赤名農村環境改善センター','会場未定'),source).length,2);
const now=new Date('2026-10-30T00:00:00+09:00');
const first=reconcile({events:[],candidates:items,source,now});
assert.equal(first.summary.published.length,3);
const again=reconcile({events:first.events,candidates:items,source,now});
assert.equal(again.summary.published.length,0);assert.equal(again.events.length,3);
const ham=sources.find(s=>s.id==='hamamatsu-kawai-hanamai');
const h='<h1>川合花の舞</h1><p>更新日:2026年9月24日</p><p>日程：2026年10月31日（土曜日）午後2時頃から深夜<br>場所：八坂神社、静岡県浜松市天竜区佐久間町川合833-2-2</p>';
assert.equal(parse(h,ham)[0].start,'2026-10-31T00:00');assert.equal(parse(h,ham)[0].timeUnknown,true);
assert.equal(parse(h,ham)[0].end,undefined);
assert.throws(()=>parse(h.replace('2026年10月31日','10月31日'),ham));
assert.throws(()=>parse(h.replace('2026年10月31日','2026年2月31日'),ham));
const f=fingerprint(h,ham.url), w=recordWatch(null,[f],ham,'2026-10-30');
assert(w.pending);assert(!JSON.stringify(w.pages).includes('午後2時'));
const acknowledged={...w,reviewedDigest:w.digest};
assert.equal(recordWatch(acknowledged,[f],ham,'2026-10-31').pending,false);
assert.equal(recordWatch(w,[f],ham,'2026-10-31').pending,true);
assert(recordWatch(acknowledged,[fingerprint(h.replace('10月31日','11月1日'),ham.url)],ham,'2026-10-31').pending);
assert.notEqual(fingerprint(h+'<a href="/old.pdf">日程</a>',ham.url).digest,fingerprint(h+'<a href="/new.pdf">日程</a>',ham.url).digest);
assert.equal(fingerprint(h+'<script>random1</script>',ham.url).digest,fingerprint(h+'<script>random2</script>',ham.url).digest);
// 取得のたびに変わるキャッシュよけの数字(style.css?1797643910 など)では変化にしない。ファイルの名前が変われば変化(2026-12-19。toei-hanamatsuri が毎週確認待ちになっていた)
assert.equal(fingerprint(h+'<link href="/css/style.css?1797643910"><script src="/a.js?ver=1"></script><img src="/hana.png?20261015">',ham.url).digest,fingerprint(h+'<link href="/css/style.css?1797643999"><script src="/a.js?ver=2"></script><img src="/hana.png?20261219">',ham.url).digest);
assert.equal(fingerprint(h+'<script src="/_Incapsula_Resource?SWJIYLWA=7&ns=1&cb=143555755"></script>',ham.url).digest,fingerprint(h+'<script src="/_Incapsula_Resource?SWJIYLWA=7&ns=1&cb=738315020"></script>',ham.url).digest); // 北広島町: ボット対策の読み込みの番号が毎回変わる
assert.equal(fingerprint(h+'<a href="/event/?123">x</a>',ham.url).digest,fingerprint(h+'<a href="/event/?456">x</a>',ham.url).digest);
assert.notEqual(fingerprint(h+'<img src="/kaisai2026.png?1">',ham.url).digest,fingerprint(h+'<img src="/kaisai2027.png?1">',ham.url).digest);
assert.notEqual(fingerprint(h+'<a href="/event/?id=1">x</a>',ham.url).digest,fingerprint(h+'<a href="/event/?id=2">x</a>',ham.url).digest);
for(const status of [403,429,500]) assert.equal((await strictRobotsAllows('https://example.org/a','KaguraMeguriBot/1.0',async()=>new Response('',{status}))).ok,false);
assert.equal((await strictRobotsAllows('https://example.org/a','KaguraMeguriBot/1.0',async()=>new Response('',{status:404}))).ok,true);
assert.equal((await strictRobotsAllows('https://example.org/a','KaguraMeguriBot/1.0',async()=>{throw Error('offline')})).ok,false);
assert.equal((await strictRobotsAllows('https://example.org/a','KaguraMeguriBot/1.0',async()=>new Response('User-agent: *\nDisallow: /'))).ok,false);
const dir=mkdtempSync(join(tmpdir(),'kagura-national-'));
try {
  const files=Object.fromEntries(['events','sources','watch','report','summary','rejected'].map(k=>[k,join(dir,k+'.json')]));
  const existing={...first.events[0],sourceId:'watch-test',misses:1};
  writeFileSync(files.events,JSON.stringify([existing]));
  writeFileSync(files.sources,JSON.stringify([{id:'watch-test',name:'test',url:'https://example.org/',enabled:true,termsChecked:'2026-10-30',nationalExpansion:true,collectionMode:'review',adapter:'official-watch'}]));
  const mock=join(dir,'mock.mjs');
  writeFileSync(mock,`globalThis.fetch=async (url)=>new Response(String(url).endsWith('/robots.txt')?'User-agent: *\\nAllow: /':${JSON.stringify(h)});`);
  const env={...process.env,EVENTS_FILE:files.events,SOURCES_FILE:files.sources,SOURCE_WATCH_FILE:files.watch,REPORT_FILE:files.report,SUMMARY_FILE:files.summary,REJECTED_FILE:files.rejected,COLLECT_DELAY_MS:'0',COLLECT_NOW:'2026-10-30T00:00:00+09:00'};
  const run=()=>spawnSync(process.execPath,['--import',pathToFileURL(mock).href,'scripts/collect.mjs'],{env,encoding:'utf8'});
  let r=run();assert.equal(r.status,0,r.stderr);
  assert.deepEqual(JSON.parse(readFileSync(files.events)),[existing]); // review never withdraws a public event
  assert.equal(JSON.parse(readFileSync(files.summary)).sourceReviews.length,1);
  assert.equal(JSON.parse(readFileSync(files.summary)).needsAttention,true);
  r=run();assert.equal(r.status,0,r.stderr);
  assert.equal(JSON.parse(readFileSync(files.summary)).sourceReviews.length,1); // unresolved review persists
  const state=readFileSync(files.watch,'utf8');
  writeFileSync(mock,`globalThis.fetch=async()=>new Response('',{status:403});`);
  r=run();assert.equal(r.status,0,r.stderr);
  assert.equal(readFileSync(files.watch,'utf8'),state);assert.deepEqual(JSON.parse(readFileSync(files.events)),[existing]);
  assert.equal(JSON.parse(readFileSync(files.summary)).errors,1);
} finally {rmSync(dir,{recursive:true,force:true});}
console.log('全国収集: 日時・公開範囲・重複・変更監視・robots・CLI統合検査 passed');
