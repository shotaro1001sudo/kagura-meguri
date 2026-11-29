import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PATHS, decodedDuration, ffmpeg } from './lib.mjs';
import { buildCues } from './subtitles.mjs';

const API = 'https://api.elevenlabs.io/v1';
// 1回のリクエストで送る上限。eleven_multilingual_v2 は 10,000 字まで受けるが、
// 長いと失敗したときの損が大きいので段落単位・最大 2,500 字に分ける
const MAX_CHUNK = 2500;

/**
 * 台本を段落(空行区切り)に分ける。# で始まる行はメモとして読まない。
 * 段落の中の改行はそのまま送る(字幕もそこで区切る)。
 */
export function splitScript(raw) {
  const text = raw
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => splitParagraph(p));
}

function splitParagraph(p) {
  if (p.length <= MAX_CHUNK) return [p];
  const sentences = p.match(/[^。！？!?\n]*(?:[。！？!?]+[」』）)]*|\n|$)/g).filter(Boolean);
  const out = [''];
  for (const s of sentences) {
    if (out.at(-1).length + s.length > MAX_CHUNK && out.at(-1)) out.push('');
    out[out.length - 1] += s;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** 同じ文・同じ声・同じ設定なら同じキー → キャッシュがあれば API を呼ばない */
export function chunkKey(text, config) {
  const payload = JSON.stringify({
    text,
    voiceId: config.voiceId,
    modelId: config.modelId,
    outputFormat: config.outputFormat,
    voiceSettings: config.voiceSettings,
  });
  return createHash('sha256').update(payload).digest('hex').slice(0, 20);
}

export function cachePaths(key) {
  return { mp3: path.join(PATHS.cache, `${key}.mp3`), json: path.join(PATHS.cache, `${key}.json`) };
}

export function isCached(key) {
  const p = cachePaths(key);
  return existsSync(p.mp3) && existsSync(p.json);
}

async function requestTts(text, { previousText, nextText }, config, apiKey) {
  const url = `${API}/text-to-speech/${encodeURIComponent(config.voiceId)}/with-timestamps?output_format=${config.outputFormat}`;
  const body = {
    text,
    model_id: config.modelId,
    voice_settings: config.voiceSettings,
    ...(previousText ? { previous_text: previousText } : {}),
    ...(nextText ? { next_text: nextText } : {}),
  };
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return res.json();
    const detail = await res.text();
    // 混雑(429)とサーバー側の失敗は少し待ってやり直す。失敗したリクエストはクレジットを使わない
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      const wait = 2000 * 2 ** (attempt - 1);
      console.warn(`  ElevenLabs ${res.status}、${wait / 1000}秒後にやり直します`);
      await new Promise((r) => setTimeout(r, wait));
      continue;
    }
    throw new Error(`ElevenLabs の音声生成に失敗しました (${res.status}): ${detail.slice(0, 500)}`);
  }
}

/** 残りの文字数を見る(この確認自体はクレジットを使わない)。取れなければ null */
async function remainingCharacters(apiKey) {
  try {
    const res = await fetch(`${API}/user/subscription`, { headers: { 'xi-api-key': apiKey } });
    if (!res.ok) return null;
    const s = await res.json();
    return s.character_limit - s.character_count;
  } catch {
    return null;
  }
}

/**
 * script.txt → public/narration.mp3 と public/narration.json。
 * 段落ごとに cache/tts/ に保存し、生成済みの段落は API を呼ばずに使い回す。
 * 台本の一部を直したときも、変わった段落の分しかクレジットを使わない。
 */
export async function buildNarration(config, { request = requestTts } = {}) {
  if (!existsSync(PATHS.script)) {
    throw new Error(`台本がありません: ${PATHS.script}\n  video/script.txt に日本語の台本を書いてください(段落は空行で区切る)`);
  }
  const chunks = splitScript(readFileSync(PATHS.script, 'utf8'));
  if (!chunks.length) throw new Error('script.txt が空です');
  mkdirSync(PATHS.cache, { recursive: true });
  mkdirSync(PATHS.public, { recursive: true });

  const keys = chunks.map((t) => chunkKey(t, config));
  const todo = chunks.map((t, i) => ({ text: t, i })).filter(({ i }) => !isCached(keys[i]));
  const todoChars = todo.reduce((n, c) => n + c.text.length, 0);

  if (!todo.length) {
    console.log(`音声: ${chunks.length}段落とも生成済み。ElevenLabs は呼びません`);
  } else {
    const usingApi = request === requestTts; // テストでは偽の request を渡す
    const apiKey = process.env.ELEVENLABS_API_KEY;
    if (usingApi && !apiKey) throw new Error('ELEVENLABS_API_KEY がありません。video/.env に書いてください(.env.example を参照)');
    console.log(`音声: ${chunks.length}段落のうち ${todo.length}段落(${todoChars}字)を生成します。生成済み ${chunks.length - todo.length}段落はスキップ`);
    const left = usingApi ? await remainingCharacters(apiKey) : null;
    if (left !== null) {
      console.log(`  ElevenLabs の残り: ${left}字`);
      if (left < todoChars) throw new Error(`クレジットが足りません(必要 ${todoChars}字、残り ${left}字)`);
    }
    for (const { text, i } of todo) {
      process.stdout.write(`  [${i + 1}/${chunks.length}] ${text.slice(0, 24).replace(/\n/g, ' ')}… `);
      const data = await request(text, { previousText: chunks[i - 1], nextText: chunks[i + 1] }, config, process.env.ELEVENLABS_API_KEY);
      const alignment = data.alignment;
      if (!data.audio_base64 || !alignment?.characters?.length) throw new Error('ElevenLabs の応答に音声かタイミングがありません');
      const p = cachePaths(keys[i]);
      // 音声を先に書き、タイミングの JSON を最後に書く(途中で止まっても半端なキャッシュを使わない)
      writeFileSync(p.mp3, Buffer.from(data.audio_base64, 'base64'));
      const duration = await decodedDuration(p.mp3);
      writeFileSync(p.json, JSON.stringify({ text, voiceId: config.voiceId, modelId: config.modelId, duration, alignment }, null, 2));
      console.log(`${duration.toFixed(1)}秒`);
    }
  }

  // 段落をつないで1本の mp3 と、全体の時刻に直したタイミングを作る(ここはクレジットを使わない)
  const gap = config.paragraphGapSeconds ?? 0.6;
  const parts = keys.map((key) => ({ key, ...JSON.parse(readFileSync(cachePaths(key).json, 'utf8')) }));
  const all = { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] };
  const chunkInfo = [];
  let offset = 0;
  parts.forEach((part, i) => {
    const a = part.alignment;
    if (i > 0) {
      // 段落の切れ目は字幕も必ず区切る
      all.characters.push('\n');
      all.character_start_times_seconds.push(round(offset));
      all.character_end_times_seconds.push(round(offset));
    }
    for (let k = 0; k < a.characters.length; k++) {
      all.characters.push(a.characters[k]);
      all.character_start_times_seconds.push(round(offset + a.character_start_times_seconds[k]));
      all.character_end_times_seconds.push(round(offset + a.character_end_times_seconds[k]));
    }
    chunkInfo.push({ key: part.key, start: round(offset), duration: part.duration, text: part.text });
    offset += part.duration + (i < parts.length - 1 ? gap : 0);
  });

  await concatAudio(parts.map((p) => cachePaths(p.key).mp3), gap, PATHS.narrationMp3);
  const duration = await decodedDuration(PATHS.narrationMp3);

  const cues = buildCues(
    { chars: all.characters, starts: all.character_start_times_seconds, ends: all.character_end_times_seconds },
    config.subtitle,
  );
  const narration = {
    version: 1,
    audio: 'narration.mp3',
    duration,
    voiceId: config.voiceId,
    modelId: config.modelId,
    paragraphGapSeconds: gap,
    chunks: chunkInfo,
    cues,
    alignment: all,
  };
  writeFileSync(PATHS.narrationJson, JSON.stringify(narration, null, 2));
  console.log(`  → public/narration.mp3 (${duration.toFixed(1)}秒)、public/narration.json (字幕 ${cues.length}件)`);
  return narration;
}

async function concatAudio(files, gap, out) {
  const inputs = files.flatMap((f) => ['-i', f]);
  const n = files.length;
  const pads = files.map((_, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=mono${i < n - 1 ? `,apad=pad_dur=${gap}` : ''}[a${i}]`);
  const filter = `${pads.join(';')};${files.map((_, i) => `[a${i}]`).join('')}concat=n=${n}:v=0:a=1[out]`;
  await ffmpeg(['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filter, '-map', '[out]', '-c:a', 'libmp3lame', '-b:a', '192k', out]);
}

const round = (n) => Math.round(n * 1000) / 1000;
