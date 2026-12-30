import { readFileSync } from 'node:fs';
import { reservationLabel } from '../scripts/lib/reservation.mjs';
export function reservationTests({ok, section}) {
  section('予約状態の共通表示');
  for (const [input, expected] of [
    [{},'要確認'],[{fee:'無料',booking:'予約については公式へ'},'要確認'],
    [{reservationStatus:'unknown',reservation:'不要'},'要確認'],
    [{reservationStatus:'required'},'事前予約が必要'],
    [{reservationStatus:'recommended'},'事前予約を推奨'],
    [{reservationStatus:'not_required'},'事前申込不要'],
    [{reservationStatus:'recommended',reservationSameDay:true},'事前予約を推奨(当日受付あり・定員に注意)'],
    [{reservationStatus:'required',reservationSameDay:true},'要確認'],
    [{reservationStatus:'invalid'},'要確認'],
    [{reservation:'不要（当日会場へ）'},'不要（当日会場へ）'],
    [{reservation:{status:'required'}},'要確認']
  ]) ok(reservationLabel(input)===expected,`予約状態 ${JSON.stringify(input)}`);
  // 玉造温泉の石見神楽(全14回): 公式に電話予約と当日券の両方が書かれている。予約必須とも、当日の入場を約束するとも読めない表示にする(DOT-016)
  const tamatsukuri = JSON.parse(readFileSync('data/events.json','utf8')).filter((e) => e.id.startsWith('tamatsukuri-iwami-kagura-2027-'));
  ok(tamatsukuri.length === 14 && tamatsukuri.every((e) => reservationLabel(e) === '電話予約可・当日券あり(空きは要確認)' && /当日券あり/.test(e.fee) && /電話でも予約できます/.test(e.description) && /駐車場は使えません/.test(e.description)),
    '本番データ: 玉造温泉の14回は、予約要否の表示が料金・説明の「電話予約可・当日券あり」と一致し、会場の駐車場が使えないことも残す');
}
