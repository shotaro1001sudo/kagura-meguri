// Calendar input conventions are not additional event facts.
// text: カレンダーの予定(Google カレンダー・ICS)の説明欄に入れる全文。予定だけを後から見ても、仮の時刻だと分かるように。
// short: 短い形(要点の枠で注意書きが長くならないように)。開催ページのリンクの文字は「Googleカレンダーに追加」だけにし、仮の時刻であることは予定の題(suffix)と説明(text)で伝える
export function calendarNotice(event) {
  if (event.timeUnknown) {
    // 例年の日程(dateBasis: annual): その年の日付も公式の発表前。予定の題と説明で、日付も仮だと分かるようにする
    const annual = event.dateBasis === 'annual' ? '例年の日程による仮の日付です。その年の日程は公式の発表をご確認ください。' : '';
    const text = annual + (event.timeNotice ? event.timeNotice + ' 正確な開始・終了時刻は確定できません。' : '開始・終了時刻は未確認です。') + '日付のみの予定であり、終日開催や終日の観覧を意味しません。';
    return { suffix: annual ? '(例年の日程・時刻未確認)' : '(時刻未確認・日付のみ)', text, short: text };
  }
  if (!event.end) {
    const sessions = event.sessions?.length ? `開始は${event.sessions.join('・')}の${event.sessions.length}回です。この予定は初回の開始を仮登録します。` : '';
    return {
      suffix: '(終了未確認・仮2時間)',
      text: sessions + '終了時刻は未確認です。カレンダーの終了は入力用に開始の2時間後を仮設定しており、公演の終了時刻ではありません。公式情報を確認し、必要に応じて予定を編集してください。',
      short: sessions + '終了時刻は未確認です。カレンダーには、入力用に仮の終了(開始の2時間後)が入ります。'
    };
  }
  // 終了が分かっていて1日に複数回: 予定は初回の開始から最終回の終了までの1つになるため、続けての上演ではないと書く
  if (event.sessions?.length > 1) {
    const text = `${event.sessions.length}回公演です(${event.sessions.map((s) => (/[〜~]/.test(s) ? s : `${s}〜`)).join('、')})。この予定は初回の開始から最終回の終了までをまとめたもので、続けての上演ではありません。`;
    return { suffix: `(${event.sessions.length}回公演)`, text, short: text };
  }
  if (event.timeNotice) {
    const text = event.timeNotice;
    return { suffix: '(時刻は主催者案内の予定・他案内と相違あり)', text, short: text };
  }
  if (event.endEstimated) {
    const text = '終演は' + event.end.slice(11, 16) + 'の予定です。進行により前後することがあります。';
    return { suffix: '(終演予定)', text, short: text };
  }
  return {suffix:'',text:'',short:''};
}
