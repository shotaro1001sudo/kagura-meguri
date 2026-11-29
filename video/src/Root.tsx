import { Composition, staticFile } from 'remotion';
import { Main, type MainProps, type Narration } from './Main';

const FPS = 30;

const defaultProps: MainProps = {
  background: null,
  leadInSeconds: 0.5,
  tailSeconds: 1.5,
  backgroundZoom: 1.06,
  subtitle: { maxCharsPerLine: 28, maxLines: 2, fontSize: 60, bottom: 70 },
  narration: null,
};

export const RemotionRoot = () => (
  <Composition
    id="Main"
    component={Main}
    width={1920}
    height={1080}
    fps={FPS}
    durationInFrames={FPS * 10}
    defaultProps={defaultProps}
    // 長さはナレーションに合わせる(public/narration.json は npm run tts で作る)
    calculateMetadata={async ({ props }) => {
      const res = await fetch(staticFile('narration.json'));
      if (!res.ok) throw new Error('public/narration.json がありません。先に npm run tts を');
      const narration = (await res.json()) as Narration;
      const seconds = props.leadInSeconds + narration.duration + props.tailSeconds;
      return { durationInFrames: Math.ceil(seconds * FPS), props: { ...props, narration } };
    }}
  />
);
