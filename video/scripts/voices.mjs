// npm run voices: 使える声の一覧(この確認はクレジットを使わない)
import { loadConfig, loadEnv } from './lib.mjs';

loadEnv();
const apiKey = process.env.ELEVENLABS_API_KEY;
if (!apiKey) {
  console.error('ELEVENLABS_API_KEY がありません。video/.env に書いてください');
  process.exit(1);
}
const res = await fetch('https://api.elevenlabs.io/v1/voices', { headers: { 'xi-api-key': apiKey } });
if (!res.ok) {
  console.error(`取得できませんでした (${res.status}): ${(await res.text()).slice(0, 300)}`);
  process.exit(1);
}
const { voices } = await res.json();
const current = loadConfig().voiceId;
for (const v of voices) {
  const labels = Object.values(v.labels ?? {}).join(', ');
  console.log(`${v.voice_id === current ? '*' : ' '} ${v.voice_id}  ${v.name}${labels ? `  (${labels})` : ''}`);
}
console.log('\n* が今の声。変えるときは video/.env の ELEVENLABS_VOICE_ID か video.config.json の voiceId に');
