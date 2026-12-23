// 一覧のカードに出す、短い料金。席の種類や割引まで書いた長い料金は、カードが料金の文で埋まり、日付と会場を見比べにくくなるため。
// 省いたときは最後に「 ほか」を付け、全文は開催ページの要点の表で見せる(データは変えない)
export const FEE_LABEL_MAX = 44;
export function shortFee(fee, max = FEE_LABEL_MAX) {
  const full = String(fee ?? "").trim();
  if (full.length <= max) return full;
  // かっこ書きの条件・買い方を外す(それで収まれば、金額はすべて残る)
  let s = full.replace(/[(（][^()（）]*[)）]/g, "").replace(/\s{2,}/g, " ").trim();
  if (s.length > max) {
    // 区切りのところで切る。金額の途中(1,000 のカンマ)や言葉の途中では切らない
    const cut = Math.max(...["・", "、", "。", "/", "／"].map((c) => s.lastIndexOf(c, max)));
    if (cut <= 0) return full;
    s = s.slice(0, cut);
  }
  return `${s.replace(/[・、。/／\s]+$/, "")} ほか`;
}
