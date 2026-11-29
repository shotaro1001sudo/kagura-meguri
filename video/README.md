# YouTube 動画(横 1920x1080・30fps)

台本からナレーション付きの動画を作る。サイトの `npm run build` とは別物なので、このフォルダで動かす。

```
cd video
npm run build
```

できるもの: `out/video.mp4`(音量は -14 LUFS / ピーク -1 dBTP)

## 用意するもの

| ファイル | 中身 |
| --- | --- |
| `.env` | `ELEVENLABS_API_KEY=...`(`.env.example` をコピー。コミットしない) |
| `script.txt` | 台本。段落は空行で区切る。`#` で始まる行はメモとして読まない |
| `public/background.jpg` | 背景(png・webp も可)。なければ仮の背景になる |

## 流れ

1. **ナレーション** — 段落ごとに ElevenLabs の `with-timestamps` を呼び、`cache/tts/` に mp3 と文字ごとのタイミングを保存する。
   同じ文・同じ声・同じ設定の段落は **API を呼ばずに使い回す**(クレジットを使わない)。台本を一部直したら、直した段落の分だけ生成する。
   生成の前に残りの文字数を確かめ、足りなければ止まる。
   段落をつないで `public/narration.mp3` と `public/narration.json`(全体の時刻に直したタイミングと字幕)を作る。
2. **書き出し** — Remotion で背景・ナレーション・画面下の字幕を合わせて `out/render.mp4` に。
3. **音量** — `npx remotion ffmpeg` の loudnorm を2回(測る→そろえる)かけて `out/video.mp4` に。

## ほかのコマンド

| コマンド | すること |
| --- | --- |
| `npm run tts` | 1 だけ(音声と字幕のタイミング) |
| `npm run render` | 2 と 3 だけ(音声は作らない) |
| `npm run dev` | Remotion Studio で見ながら調整 |
| `npm run voices` | 使える声の一覧(クレジットは使わない) |
| `npm test` | ElevenLabs を呼ばずに字幕とスキップを確かめる |

## 設定(`video.config.json`)

- `voiceId` / `modelId` / `voiceSettings` — 声。変えると全段落を作り直す(クレジットを使う)。`.env` の `ELEVENLABS_VOICE_ID` が優先
- `paragraphGapSeconds` — 段落のあいだの間
- `leadInSeconds` / `tailSeconds` — 声が始まるまでと、終わってからの長さ
- `subtitle` — 1行の文字数・行数・文字の大きさ・下からの位置。変えても音声は作り直さない
- `backgroundZoom` — 背景をゆっくり寄せる倍率(1 で止める)
- `loudness` — 音量の目標

`cache/` を消すと次の build で全部作り直しになる(クレジットを使う)。
