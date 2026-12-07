import React, { useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { FPS, HEIGHT, WIDTH } from '../../src/constants/safeZones';
import { ExplainerShort } from '../../src/compositions/ExplainerShort';
import { FacelessShort } from '../../src/compositions/FacelessShort';
import {
  explainerPropsSchema,
  facelessPropsSchema,
  type CaptionItem,
  type ExplainerShortProps,
  type FacelessShortProps,
} from '../../src/types';
import type { EpisodeTemplate } from '../api';

export interface PreviewHandle {
  seekToSec: (sec: number) => void;
}

interface PreviewPaneProps {
  slug: string;
  template: EpisodeTemplate;
  episode: ExplainerShortProps | FacelessShortProps;
  captions: CaptionItem[];
  audioCacheBust: number;
  playheadSec: number;
  onPlayheadChange: (sec: number) => void;
  onToggleSafeZones: (visible: boolean) => void;
}

export const PreviewPane = React.forwardRef<PreviewHandle, PreviewPaneProps>(
  (
    {
      slug,
      template,
      episode,
      captions,
      audioCacheBust,
      playheadSec,
      onPlayheadChange,
      onToggleSafeZones,
    },
    ref
  ) => {
    const playerRef = useRef<PlayerRef>(null);

    const lastCaptionSec = captions.length > 0 ? captions[captions.length - 1].endMs / 1000 : 0;
    const baseDurationSec = episode.durationSec > 0 ? episode.durationSec : lastCaptionSec || 9;
    const durationInFrames = Math.max(90, Math.ceil((baseDurationSec + 0.5) * FPS));
    const totalSec = durationInFrames / FPS;

    const seekToSec = (sec: number) => {
      const targetFrame = Math.max(0, Math.min(durationInFrames - 1, Math.round(sec * FPS)));
      playerRef.current?.seekTo(targetFrame);
      onPlayheadChange(targetFrame / FPS);
    };

    useImperativeHandle(ref, () => ({ seekToSec }), [durationInFrames]);

    useEffect(() => {
      const player = playerRef.current;
      if (!player) return;

      const onFrame = (e: { detail: { frame: number } }) => {
        onPlayheadChange(e.detail.frame / FPS);
      };

      player.addEventListener('frameupdate', onFrame);
      return () => player.removeEventListener('frameupdate', onFrame);
    }, [slug, audioCacheBust, template, onPlayheadChange]);

    const explainerInputProps = useMemo<ExplainerShortProps>(
      () => ({
        ...(episode as ExplainerShortProps),
        loadedCaptions: captions,
      }),
      [episode, captions]
    );

    const facelessInputProps = useMemo<FacelessShortProps>(
      () => ({
        ...(episode as FacelessShortProps),
        loadedCaptions: captions,
      }),
      [episode, captions]
    );

    const timedItems =
      template === 'faceless'
        ? (episode as FacelessShortProps).scenes || []
        : (episode as ExplainerShortProps).steps || [];

    return (
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Live 9:16 Preview</h2>
            <span className="font-mono" style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              {template === 'faceless' ? 'FacelessShort' : 'ExplainerShort'}
            </span>
          </div>
          <span className="pill font-mono">
            {playheadSec.toFixed(2)}s / {totalSec.toFixed(2)}s
          </span>
        </div>

        <div style={{ width: '100%', maxWidth: 310 }}>
          {template === 'faceless' ? (
            <Player<typeof facelessPropsSchema, FacelessShortProps>
              key={`faceless-${slug}-${audioCacheBust}`}
              ref={playerRef}
              component={FacelessShort}
              schema={facelessPropsSchema}
              inputProps={facelessInputProps}
              durationInFrames={durationInFrames}
              compositionWidth={WIDTH}
              compositionHeight={HEIGHT}
              fps={FPS}
              controls
              acknowledgeRemotionLicense
              style={{
                width: '100%',
                aspectRatio: '9 / 16',
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid var(--studio-border)',
              }}
            />
          ) : (
            <Player<typeof explainerPropsSchema, ExplainerShortProps>
              key={`explainer-${slug}-${audioCacheBust}`}
              ref={playerRef}
              component={ExplainerShort}
              schema={explainerPropsSchema}
              inputProps={explainerInputProps}
              durationInFrames={durationInFrames}
              compositionWidth={WIDTH}
              compositionHeight={HEIGHT}
              fps={FPS}
              controls
              acknowledgeRemotionLicense
              style={{
                width: '100%',
                aspectRatio: '9 / 16',
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid var(--studio-border)',
              }}
            />
          )}
        </div>

        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(episode.showSafeZones)}
              onChange={(e) => onToggleSafeZones(e.target.checked)}
              style={{ accentColor: 'var(--studio-primary)' }}
            />
            Show Safe Zones
          </label>
          <span style={{ fontSize: 12, color: 'var(--studio-muted)' }}>1080×1920 @ 30fps</span>
        </div>

        <div style={{ width: '100%', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {timedItems.map((item, idx) => (
            <button
              key={item.id || idx}
              type="button"
              className="btn btn-sm"
              onClick={() => seekToSec(item.startSec)}
            >
              {template === 'faceless' ? 'Scene' : 'Step'} {idx + 1} ({item.startSec.toFixed(1)}s)
            </button>
          ))}
        </div>
      </div>
    );
  }
);

PreviewPane.displayName = 'PreviewPane';
