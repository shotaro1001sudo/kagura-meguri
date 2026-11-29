// ElevenLabs を呼ばずに確かめる。音声は ffmpeg で作った正弦波、タイミングは等間隔の偽物
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

const work = mkdtempSync(path.join(os.tmpdir(), 'video-test-'));
process.env.VIDEO_WORKDIR = work;
const { PATHS, ffmpeg, loadConfig } = await import('../scripts/lib.mjs');
const { buildNarration, splitScript } = await import('../scripts/tts.mjs');
const { buildCues, wrapLines } = await import('../scripts/subtitles.mjs');

test.after(() => rmSync(work, { recursive: true, force: true }));

export async function fakeRequest(text) {
  const sec = Math.max(1, text.length * 0.12);
  const file = path.join(work, `fake-${Date.now()}-${Math.random()}.mp3`);
  await ffmpeg(['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `sine=frequency=440:duration=${sec}`, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', file]);
  const chars = [...text];
  const step = sec / chars.length;
  return {
    audio_base64: readFileSync(file).toString('base64'),
    alignment: {
      characters: chars,
      character_start_times_seconds: chars.map((_, i) => +(i * step).toFixed(3)),
      character_end_times_seconds: chars.map((_, i) => +((i + 1) * step).toFixed(3)),
    },
  };
}

test('台本を段落に分け、# の行は読まない', () => {
  const chunks = splitScript('﻿# メモ\r\n一つ目の段落。\r\n二行目。\r\n\r\n\r\n二つ目の段落。\n');
  assert.deepEqual(chunks, ['一つ目の段落。\n二行目。', '二つ目の段落。']);
});

test('字幕は文末と改行で区切り、行末の「。」を落とす', () => {
  const text = '神楽は夜通し舞われます。「八岐大蛇」が人気です！\n次の行';
  const chars = [...text];
  const cues = buildCues({ chars, starts: chars.map((_, i) => i * 0.1), ends: chars.map((_, i) => i * 0.1 + 0.1) });
  assert.deepEqual(cues.map((c) => c.text), ['神楽は夜通し舞われます', '「八岐大蛇」が人気です！', '次の行']);
  assert.ok(cues.every((c, i) => c.end > c.start && (!cues[i + 1] || c.end <= cues[i + 1].start)));
});

test('長い文は「、」で割り、1行に入らなければ2行に折る', () => {
  const text = 'ことしの秋祭りでは、各地の社中が集まって夜遅くまで舞を奉納し、最後には大きな蛇が何匹も登場して会場を沸かせました。';
  const chars = [...text];
  const cues = buildCues({ chars, starts: chars.map((_, i) => i * 0.1), ends: chars.map((_, i) => i * 0.1 + 0.1) }, { maxCharsPerLine: 20, maxLines: 2 });
  assert.ok(cues.length >= 2);
  for (const c of cues) {
    assert.ok(c.lines.length <= 2, c.text);
    assert.equal(c.lines.join(''), c.text);
  }
  assert.deepEqual(wrapLines('短い字幕', 20, 2), ['短い字幕']);
});

test('生成済みの段落は API を呼ばず、変えた段落だけ生成する', async () => {
  const config = loadConfig();
  const calls = [];
  const request = async (text) => {
    calls.push(text);
    return fakeRequest(text);
  };
  writeFileSync(PATHS.script, '一つ目の段落です。\n\n二つ目の段落です。\n');
  const first = await buildNarration(config, { request });
  assert.equal(calls.length, 2);
  assert.equal(first.chunks.length, 2);
  // 2つ目の段落はすき間の分だけ後ろから始まる
  assert.ok(Math.abs(first.chunks[1].start - (first.chunks[0].duration + config.paragraphGapSeconds)) < 0.01);
  assert.ok(Math.abs(first.duration - (first.chunks[1].start + first.chunks[1].duration)) < 0.1);

  await buildNarration(config, { request });
  assert.equal(calls.length, 2, '2回目は呼ばない');

  writeFileSync(PATHS.script, '一つ目の段落です。\n\n二つ目を直しました。\n');
  await buildNarration(config, { request });
  assert.deepEqual(calls.slice(2), ['二つ目を直しました。']);

  const saved = JSON.parse(readFileSync(PATHS.narrationJson, 'utf8'));
  assert.equal(saved.alignment.characters.length, saved.alignment.character_start_times_seconds.length);
  assert.ok(saved.cues.length >= 2);
  assert.equal(readdirSync(PATHS.cache).filter((f) => f.endsWith('.mp3')).length, 3);
});
