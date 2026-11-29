// npm run build: 台本 → ナレーション(ElevenLabs) → Remotion で書き出し → -14 LUFS にそろえる
//   --only=tts     音声と字幕のタイミングだけ作る
//   --only=render  音声は作らず(public/narration.* を使う)、書き出しと音量だけ
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { FPS, PATHS, ffmpeg, loadConfig, loadEnv, remotion } from './lib.mjs';
import { buildNarration } from './tts.mjs';

const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);

loadEnv();
const config = loadConfig();
const t0 = Date.now();

try {
  if (only !== 'render') {
    console.log('\n■ 1/3 ナレーション');
    await buildNarration(config);
  }
  if (only !== 'tts') {
    if (!existsSync(PATHS.narrationJson) || !existsSync(PATHS.narrationMp3)) {
      throw new Error('public/narration.mp3 と narration.json がありません。先に npm run tts か npm run build を');
    }
    console.log('\n■ 2/3 Remotion で書き出し (1920x1080, 30fps)');
    await render();
    console.log('\n■ 3/3 音量を -14 LUFS にそろえる');
    await normalize();
    rmSync(PATHS.render, { force: true });
    console.log(`\n完成: ${PATHS.video} (${((Date.now() - t0) / 1000).toFixed(0)}秒)`);
  }
} catch (err) {
  console.error(`\n止まりました: ${err.message}`);
  process.exit(1);
}

function findBackground() {
  if (!existsSync(PATHS.public)) return null;
  const names = readdirSync(PATHS.public);
  for (const ext of ['jpg', 'jpeg', 'png', 'webp']) {
    const hit = names.find((n) => n.toLowerCase() === `background.${ext}`);
    if (hit) return hit;
  }
  return null;
}

async function render() {
  mkdirSync(PATHS.out, { recursive: true });
  const background = findBackground();
  if (!background) console.warn('  背景画像がありません(public/background.jpg など)。仮の背景で書き出します');
  const props = {
    background,
    leadInSeconds: config.leadInSeconds,
    tailSeconds: config.tailSeconds,
    backgroundZoom: config.backgroundZoom,
    subtitle: config.subtitle,
  };
  writeFileSync(PATHS.props, JSON.stringify(props, null, 2));
  await remotion([
    'render',
    PATHS.entry,
    'Main',
    PATHS.render,
    `--props=${PATHS.props}`,
    `--public-dir=${PATHS.public}`,
    '--codec=h264',
    '--crf=18',
    '--pixel-format=yuv420p',
    '--audio-codec=aac',
    '--audio-bitrate=320k',
    `--fps=${FPS}`,
  ]);
}

// loudnorm を2回かける: 1回目で今の音量を測り、2回目でその値を渡して正確にそろえる
async function normalize() {
  const { integrated: I, truePeak: TP, lra: LRA } = config.loudness;
  const base = `loudnorm=I=${I}:TP=${TP}:LRA=${LRA}`;
  const measured = parseLoudnorm(
    (await ffmpeg(['-i', PATHS.render, '-vn', '-af', `${base}:print_format=json`, '-f', 'null', '-'], { capture: true })).stderr,
  );
  console.log(`  元の音量: ${measured.input_i} LUFS / ピーク ${measured.input_tp} dBTP`);
  const second = [
    base,
    `measured_I=${measured.input_i}`,
    `measured_TP=${measured.input_tp}`,
    `measured_LRA=${measured.input_lra}`,
    `measured_thresh=${measured.input_thresh}`,
    `offset=${measured.target_offset}`,
    'linear=true',
    'print_format=json',
  ].join(':');
  const result = parseLoudnorm(
    (
      await ffmpeg(
        ['-y', '-i', PATHS.render, '-map', '0:v', '-map', '0:a', '-c:v', 'copy', '-af', second, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', PATHS.video],
        { capture: true },
      )
    ).stderr,
  );
  console.log(`  そろえた後: ${result.output_i} LUFS / ピーク ${result.output_tp} dBTP (${result.normalization_type})`);
}

function parseLoudnorm(stderr) {
  const m = stderr.match(/\{[^{}]*"input_i"[^{}]*\}/s);
  if (!m) throw new Error(`loudnorm の測定結果を読めませんでした\n${stderr.slice(-800)}`);
  return JSON.parse(m[0]);
}
