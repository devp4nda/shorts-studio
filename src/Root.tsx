import React from 'react';
import { Composition, staticFile, type CalculateMetadataFunction } from 'remotion';
import { FPS, HEIGHT, WIDTH } from './constants/safeZones';
import { ExplainerShort } from './compositions/ExplainerShort';
import { FacelessShort } from './compositions/FacelessShort';
import {
  explainerPropsSchema,
  facelessPropsSchema,
  type CaptionItem,
  type ExplainerShortProps,
  type FacelessShortProps,
} from './types';

function makeCalculateShortMetadata<
  T extends { captionsSrc: string; durationSec: number; loadedCaptions?: CaptionItem[] },
>(): CalculateMetadataFunction<T> {
  return async ({ props }) => {
    let captions: CaptionItem[] = props.loadedCaptions ?? [];

    if (captions.length === 0 && props.captionsSrc) {
      try {
        const res = await fetch(staticFile(props.captionsSrc));
        if (res.ok) {
          const parsed = (await res.json()) as unknown;
          if (Array.isArray(parsed)) {
            captions = parsed as CaptionItem[];
          }
        }
      } catch {
        // Captions file may not be generated yet.
      }
    }

    const lastCaptionSec =
      captions.length > 0 ? captions[captions.length - 1].endMs / 1000 : 0;
    const baseDurationSec =
      props.durationSec > 0 ? props.durationSec : lastCaptionSec || 9.5;
    const durationInFrames = Math.max(90, Math.ceil((baseDurationSec + 0.5) * FPS));

    return {
      durationInFrames,
      props: {
        ...props,
        loadedCaptions: captions,
      },
    };
  };
}

const defaultExplainerProps: ExplainerShortProps = {
  category: 'PYTHON TIP',
  title: 'Stop Writing Nested Ifs',
  hook: 'Replace messy if/elif chains with a clean dictionary lookup',
  audioSrc: 'episodes/demo-explainer/voiceover.mp3',
  captionsSrc: 'episodes/demo-explainer/captions.json',
  durationSec: 11.003,
  accentColor: '#10B981',
  musicVolume: 0.08,
  showSafeZones: false,
  steps: [
    {
      id: 'step-1',
      badge: '01 / BEFORE',
      title: 'Deeply nested if/elif chains',
      startSec: 0,
      endSec: 3.2,
      codeLanguage: 'python',
      highlightLines: [2, 4, 6],
      code: 'def get_fee(tier):\n  if tier == "free":\n    return 0\n  elif tier == "pro":\n    return 19\n  elif tier == "team":\n    return 49',
    },
    {
      id: 'step-2',
      badge: '02 / AFTER',
      title: 'Use a dictionary lookup instead',
      startSec: 3.2,
      endSec: 6.1,
      codeLanguage: 'python',
      highlightLines: [1, 7],
      code: 'FEES = {\n  "free": 0,\n  "pro": 19,\n  "team": 49,\n}\n\nfee = FEES.get(tier, 0)',
    },
    {
      id: 'step-3',
      badge: '03 / WHY IT WINS',
      title: 'Faster, cleaner, scalable',
      startSec: 6.1,
      endSec: 11.003,
      bullets: [
        'Runs faster with O(1) hash lookup',
        'Reads cleaner with zero branch nesting',
        'Scales by adding 1 key-value entry',
      ],
    },
  ],
};

const defaultFacelessProps: FacelessShortProps = {
  title: 'Cleaner Python Patterns',
  hook: 'One shift makes your code 10x easier to read',
  audioSrc: 'episodes/demo-explainer/voiceover.mp3',
  captionsSrc: 'episodes/demo-explainer/captions.json',
  durationSec: 11.003,
  accentColor: '#F59E0B',
  musicVolume: 0.08,
  showSafeZones: false,
  scenes: [
    {
      id: 'scene-1',
      startSec: 0,
      endSec: 3.2,
      mediaType: 'card',
      label: 'THE PROBLEM',
      headline: 'Nested if statements hide your real intent',
      subtext: 'Every extra branch makes the next bug harder to spot.',
      kenBurns: 'zoom-in',
      bgGradient: ['#0F172A', '#1E293B'],
    },
    {
      id: 'scene-2',
      startSec: 3.2,
      endSec: 6.1,
      mediaType: 'card',
      label: 'THE PATTERN',
      headline: 'Turn branches into data with a dict',
      subtext: 'Map keys directly to values or handler functions.',
      kenBurns: 'pan-right',
      bgGradient: ['#111827', '#0F3B3E'],
    },
    {
      id: 'scene-3',
      startSec: 6.1,
      endSec: 11.003,
      mediaType: 'card',
      label: 'THE RESULT',
      headline: 'Faster, cleaner, scales in one line',
      subtext: 'Drop images or 9:16 B-roll clips here anytime via prep-clip.',
      kenBurns: 'zoom-out',
      bgGradient: ['#18181B', '#27272A'],
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="ExplainerShort"
        component={ExplainerShort}
        schema={explainerPropsSchema}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={300}
        defaultProps={defaultExplainerProps}
        calculateMetadata={makeCalculateShortMetadata<ExplainerShortProps>()}
      />
      <Composition
        id="FacelessShort"
        component={FacelessShort}
        schema={facelessPropsSchema}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        durationInFrames={300}
        defaultProps={defaultFacelessProps}
        calculateMetadata={makeCalculateShortMetadata<FacelessShortProps>()}
      />
    </>
  );
};
