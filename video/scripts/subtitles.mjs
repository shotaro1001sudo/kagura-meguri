import { loadDefaultJapaneseParser } from 'budoux';

const parser = loadDefaultJapaneseParser();

const SENTENCE_END = new Set(['。', '！', '？', '!', '?', '…']);
const CLOSERS = new Set(['」', '』', '）', ')', '】', '”', '’']);
const COMMAS = new Set(['、', '，', ',']);
const SPACE = /\s/;

/**
 * 文字ごとのタイミング(ElevenLabs の alignment)から字幕のまとまりを作る。
 * chars/starts/ends は同じ長さの配列。改行は必ず区切り、文末(。！？)でも区切る。
 * 1つの字幕は maxCharsPerLine × maxLines 文字まで。長い文は「、」で割る。
 */
export function buildCues({ chars, starts, ends }, { maxCharsPerLine = 28, maxLines = 2 } = {}) {
  const maxChars = maxCharsPerLine * maxLines;
  const sentences = [];
  let cur = [];
  const flush = () => {
    if (cur.some((i) => !SPACE.test(chars[i]))) sentences.push(cur);
    cur = [];
  };
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (c === '\n') {
      flush();
      continue;
    }
    cur.push(i);
    if (SENTENCE_END.has(c)) {
      // 「。」や「！？」の連続、閉じかっこまで同じ字幕に入れる
      while (i + 1 < chars.length && (SENTENCE_END.has(chars[i + 1]) || CLOSERS.has(chars[i + 1]))) cur.push(++i);
      flush();
    }
  }
  flush();

  const pieces = sentences.flatMap((s) => splitLong(trimSpace(s, chars), chars, maxChars));
  const cues = pieces.map((idx) => {
    const text = idx.map((i) => chars[i]).join('');
    return {
      start: round(starts[idx[0]]),
      end: round(ends[idx.at(-1)]),
      text: displayText(text),
    };
  });

  // 字幕のあいだの短いすき間は埋めて、ちらつかないようにする
  for (let k = 0; k < cues.length; k++) {
    const next = cues[k + 1];
    if (next && next.start - cues[k].end < 0.3) cues[k].end = next.start;
    else cues[k].end = round(cues[k].end + 0.3);
  }
  for (const cue of cues) cue.lines = wrapLines(cue.text, maxCharsPerLine, maxLines);
  return cues.filter((c) => c.text);
}

function trimSpace(idx, chars) {
  let a = 0;
  let b = idx.length;
  while (a < b && SPACE.test(chars[idx[a]])) a++;
  while (b > a && SPACE.test(chars[idx[b - 1]])) b--;
  return idx.slice(a, b);
}

/** 長すぎる文を、真ん中にいちばん近い「、」(なければ文節の切れ目)で割っていく */
function splitLong(idx, chars, maxChars) {
  if (idx.length <= maxChars) return [idx];
  const mid = idx.length / 2;
  let best = -1;
  for (let k = 1; k < idx.length - 1; k++) {
    if (COMMAS.has(chars[idx[k]]) && (best < 0 || Math.abs(k + 1 - mid) < Math.abs(best - mid))) best = k + 1;
  }
  if (best < 0) best = phraseBreakNear(idx.map((i) => chars[i]).join(''), mid);
  return [
    ...splitLong(trimSpace(idx.slice(0, best), chars), chars, maxChars),
    ...splitLong(trimSpace(idx.slice(best), chars), chars, maxChars),
  ];
}

function phraseBreakNear(text, target) {
  let pos = 0;
  let best = Math.round(target);
  for (const phrase of parser.parse(text).slice(0, -1)) {
    pos += phrase.length;
    if (Math.abs(pos - target) < Math.abs(best - target)) best = pos;
  }
  return Math.min(Math.max(best, 1), text.length - 1);
}

/** 画面に出す文字。改行と行末の「。」を落とす(！？は残す) */
export function displayText(text) {
  return text.replace(/\s*\n\s*/g, '').trim().replace(/[。、，,]+$/, '');
}

/** 1行に収まらない字幕を、なるべく同じ長さの行に文節で折る */
export function wrapLines(text, maxCharsPerLine, maxLines) {
  if (text.length <= maxCharsPerLine) return [text];
  const lines = Math.min(maxLines, Math.ceil(text.length / maxCharsPerLine));
  const phrases = parser.parse(text);
  const out = [];
  let rest = phrases;
  for (let n = lines; n > 1; n--) {
    const restText = rest.join('');
    const target = restText.length / n;
    let pos = 0;
    let cut = 1;
    let bestDiff = Infinity;
    for (let k = 1; k < rest.length; k++) {
      pos += rest[k - 1].length;
      const diff = Math.abs(pos - target);
      // 読点のすぐ後ろで折れるなら少しだけ優先する
      const bonus = /[、，,]$/.test(rest[k - 1]) ? 2 : 0;
      if (diff - bonus < bestDiff) {
        bestDiff = diff - bonus;
        cut = k;
      }
    }
    if (rest.length < 2) break;
    out.push(rest.slice(0, cut).join(''));
    rest = rest.slice(cut);
  }
  out.push(rest.join(''));
  return out.map((l) => l.trim()).filter(Boolean);
}

const round = (n) => Math.round(n * 1000) / 1000;
