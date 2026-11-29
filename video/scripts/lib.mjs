import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// テストでは VIDEO_WORKDIR に一時フォルダを渡し、本物の台本・キャッシュに触れない
const WORK = process.env.VIDEO_WORKDIR ? path.resolve(process.env.VIDEO_WORKDIR) : ROOT;
export const PATHS = {
  script: path.join(WORK, 'script.txt'),
  config: path.join(ROOT, 'video.config.json'),
  cache: path.join(WORK, 'cache', 'tts'),
  public: path.join(WORK, 'public'),
  narrationMp3: path.join(WORK, 'public', 'narration.mp3'),
  narrationJson: path.join(WORK, 'public', 'narration.json'),
  out: path.join(WORK, 'out'),
  render: path.join(WORK, 'out', 'render.mp4'),
  props: path.join(WORK, 'out', 'props.json'),
  video: path.join(WORK, 'out', 'video.mp4'),
  entry: path.join(ROOT, 'src', 'index.ts'),
};

export const FPS = 30;

/** video/.env → リポジトリ直下の .env の順に読む(すでにある環境変数は上書きしない) */
export function loadEnv() {
  for (const file of [path.join(ROOT, '.env'), path.join(ROOT, '..', '.env')]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

export function loadConfig() {
  const config = JSON.parse(readFileSync(PATHS.config, 'utf8'));
  if (process.env.ELEVENLABS_VOICE_ID) config.voiceId = process.env.ELEVENLABS_VOICE_ID;
  return config;
}

const require = createRequire(import.meta.url);
const cliPackage = require.resolve('@remotion/cli/package.json');
const CLI = path.join(path.dirname(cliPackage), 'remotion-cli.js');

/**
 * `npx remotion <args>` と同じもの。npx.cmd を経由すると Windows で引数の
 * クォートが崩れるので、CLI の本体を node で直接起動する。
 * capture: true なら stdout/stderr を文字列で返す(画面にも出さない)。
 */
export function remotion(args, { capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], {
      cwd: ROOT,
      stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    });
    let stdout = '';
    let stderr = '';
    if (capture) {
      child.stdout.on('data', (d) => (stdout += d));
      child.stderr.on('data', (d) => (stderr += d));
    }
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve({ stdout, stderr });
      else {
        const tail = (stderr || stdout).trim().split('\n').slice(-15).join('\n');
        reject(new Error(`remotion ${args[0]} が失敗しました (exit ${code})${tail ? `\n${tail}` : ''}`));
      }
    });
  });
}

export function ffmpeg(args, opts) {
  return remotion(['ffmpeg', '-hide_banner', ...args], opts);
}

/** デコード後の正確な長さ(秒)。ffprobe のヘッダー値は mp3 だと数十ms ずれるので、実際に数える */
export async function decodedDuration(file) {
  const { stderr } = await ffmpeg(['-i', file, '-f', 'null', '-'], { capture: true });
  const times = [...stderr.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
  if (!times.length) throw new Error(`長さを読めませんでした: ${file}`);
  const [, h, m, s] = times.at(-1);
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}
