import { loadFont } from '@remotion/google-fonts/NotoSansJP';
import {
  AbsoluteFill,
  Html5Audio,
  Img,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

// 日本語の字形は Google Fonts 側で 120 ほどに分かれて届くので、件数の警告は出さない
const { fontFamily } = loadFont('normal', {
  weights: ['700'],
  subsets: ['japanese', 'latin'],
  ignoreTooManyRequestsWarning: true,
});

export type Cue = { start: number; end: number; text: string; lines: string[] };
export type Narration = { audio: string; duration: number; cues: Cue[] };
export type MainProps = {
  background: string | null;
  leadInSeconds: number;
  tailSeconds: number;
  backgroundZoom: number;
  subtitle: { maxCharsPerLine: number; maxLines: number; fontSize: number; bottom: number };
  narration: Narration | null;
};

const FADE = 0.12; // 字幕の出入りのフェード(秒)

export const Main = ({ background, leadInSeconds, backgroundZoom, subtitle, narration }: MainProps) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const t = frame / fps - leadInSeconds; // ナレーション上の時刻
  const cue = narration?.cues.find((c) => t >= c.start && t < c.end);
  const opacity = cue
    ? Math.min(interpolate(t, [cue.start, cue.start + FADE], [0, 1], clamp), interpolate(t, [cue.end - FADE, cue.end], [1, 0], clamp))
    : 0;
  // 止まった絵に見えないよう、背景を全体の長さでごくゆっくり寄せる
  const scale = interpolate(frame, [0, durationInFrames], [1, backgroundZoom], clamp);

  return (
    <AbsoluteFill style={{ backgroundColor: '#1a1410' }}>
      {background ? (
        <Img
          src={staticFile(background)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})` }}
        />
      ) : (
        <AbsoluteFill style={{ background: 'radial-gradient(circle at 50% 35%, #5a2a1c 0%, #241510 60%, #120b08 100%)' }} />
      )}
      {/* 字幕を読みやすくするため、下のほうだけ少し暗くする */}
      <AbsoluteFill style={{ background: 'linear-gradient(to top, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 32%)' }} />

      {narration ? (
        <Sequence from={Math.round(leadInSeconds * fps)} layout="none">
          <Html5Audio src={staticFile(narration.audio)} />
        </Sequence>
      ) : null}

      {cue ? (
        <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center' }}>
          <div
            style={{
              marginBottom: subtitle.bottom,
              padding: '0 120px',
              opacity,
              fontFamily,
              fontWeight: 700,
              fontSize: subtitle.fontSize,
              lineHeight: 1.45,
              letterSpacing: '0.04em',
              color: '#fff',
              textAlign: 'center',
              WebkitTextStroke: `${Math.round(subtitle.fontSize / 7)}px rgba(0,0,0,0.85)`,
              paintOrder: 'stroke fill',
              textShadow: '0 4px 16px rgba(0,0,0,0.6)',
            }}
          >
            {cue.lines.map((line, i) => (
              <div key={i} style={{ whiteSpace: 'nowrap' }}>
                {line}
              </div>
            ))}
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
