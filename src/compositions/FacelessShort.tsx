import React from 'react';
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { AudioTracks } from '../components/AudioTracks';
import { ProgressBar } from '../components/ProgressBar';
import { WordCaptions } from '../components/WordCaptions';
import { SAFE_ZONE, SafeZoneOverlay } from '../constants/safeZones';
import { FONT_MONO, FONT_SANS } from '../fonts';
import type { FacelessScene, FacelessShortProps } from '../types';
import { findActiveTimedItem, hexWithAlpha } from '../utils/timing';

interface SceneBackdropProps {
  scene: FacelessScene;
  sceneLocalFrame: number;
  sceneDurationFrames: number;
  sceneStartFrame: number;
  accentColor: string;
}

const SceneBackdrop: React.FC<SceneBackdropProps> = ({
  scene,
  sceneLocalFrame,
  sceneDurationFrames,
  sceneStartFrame,
  accentColor,
}) => {
  const [gradStart, gradEnd] = scene.bgGradient ?? ['#0F172A', '#1E293B'];

  const progress = interpolate(
    sceneLocalFrame,
    [0, Math.max(1, sceneDurationFrames)],
    [0, 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const kenBurnsStyle = (): React.CSSProperties => {
    switch (scene.kenBurns) {
      case 'zoom-out': {
        const scale = interpolate(progress, [0, 1], [1.14, 1.0]);
        return { transform: `scale(${scale})` };
      }
      case 'pan-left': {
        const tx = interpolate(progress, [0, 1], [3, -3]);
        return { transform: `scale(1.12) translateX(${tx}%)` };
      }
      case 'pan-right': {
        const tx = interpolate(progress, [0, 1], [-3, 3]);
        return { transform: `scale(1.12) translateX(${tx}%)` };
      }
      case 'zoom-in':
      default: {
        const scale = interpolate(progress, [0, 1], [1.0, 1.14]);
        return { transform: `scale(${scale})` };
      }
    }
  };

  if (scene.mediaType === 'image' && scene.mediaSrc) {
    return (
      <AbsoluteFill style={{ overflow: 'hidden' }}>
        <Img
          src={staticFile(scene.mediaSrc)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            ...kenBurnsStyle(),
          }}
        />
      </AbsoluteFill>
    );
  }

  if (scene.mediaType === 'video' && scene.mediaSrc) {
    return (
      <AbsoluteFill style={{ overflow: 'hidden' }}>
        <Sequence from={sceneStartFrame} durationInFrames={sceneDurationFrames} layout="none">
          <OffthreadVideo
            muted
            src={staticFile(scene.mediaSrc)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </Sequence>
      </AbsoluteFill>
    );
  }

  const cardPop = spring({
    frame: sceneLocalFrame,
    fps: 30,
    config: { damping: 18, stiffness: 140 },
  });
  const cardScale = interpolate(cardPop, [0, 1], [0.96, 1]);
  const cardOpacity = interpolate(cardPop, [0, 1], [0, 1]);

  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(155deg, ${gradStart} 0%, ${gradEnd} 100%)`,
      }}
    >
      {/* Subtle ambient geometry */}
      <div
        style={{
          position: 'absolute',
          top: 260,
          right: -120,
          width: 620,
          height: 620,
          borderRadius: '50%',
          border: `2px solid ${hexWithAlpha(accentColor, 0.22)}`,
          background: `radial-gradient(circle, ${hexWithAlpha(accentColor, 0.14)} 0%, transparent 68%)`,
        }}
      />

      {/* Editorial visual card */}
      <div
        style={{
          position: 'absolute',
          top: SAFE_ZONE.top + 160,
          left: SAFE_ZONE.left,
          right: SAFE_ZONE.right,
          bottom: SAFE_ZONE.bottom + 240,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            width: '100%',
            backgroundColor: 'rgba(8, 12, 22, 0.72)',
            border: `1px solid ${hexWithAlpha(accentColor, 0.35)}`,
            borderRadius: 30,
            padding: '44px 38px',
            boxShadow: '0 28px 70px rgba(0, 0, 0, 0.45)',
            transform: `scale(${cardScale})`,
            opacity: cardOpacity,
          }}
        >
          {scene.label ? (
            <div
              style={{
                fontFamily: FONT_MONO,
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: 1.6,
                color: accentColor,
                textTransform: 'uppercase',
                marginBottom: 16,
              }}
            >
              {scene.label}
            </div>
          ) : null}

          {scene.headline ? (
            <h2
              style={{
                margin: 0,
                fontFamily: FONT_SANS,
                fontSize: 56,
                fontWeight: 800,
                lineHeight: 1.12,
                letterSpacing: -1,
                color: '#F8FAFC',
              }}
            >
              {scene.headline}
            </h2>
          ) : null}

          {scene.subtext ? (
            <p
              style={{
                margin: '20px 0 0',
                fontFamily: FONT_SANS,
                fontSize: 32,
                fontWeight: 500,
                lineHeight: 1.4,
                color: '#CBD5E1',
              }}
            >
              {scene.subtext}
            </p>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const FacelessShort: React.FC<FacelessShortProps> = ({
  title,
  hook,
  audioSrc,
  musicSrc,
  musicVolume,
  accentColor = '#F59E0B',
  showSafeZones = false,
  loadedCaptions,
  scenes,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;

  const activeScene = findActiveTimedItem(scenes, timeSec);
  const sceneStartFrame = activeScene ? Math.round(activeScene.startSec * fps) : 0;
  const sceneEndFrame = activeScene ? Math.round(activeScene.endSec * fps) : Math.round(3 * fps);
  const sceneDurationFrames = Math.max(1, sceneEndFrame - sceneStartFrame);
  const sceneLocalFrame = Math.max(0, frame - sceneStartFrame);

  const hookEndFrame = Math.round(2.4 * fps);
  const hookOpacity =
    frame < hookEndFrame
      ? interpolate(frame, [0, 8, hookEndFrame - 10, hookEndFrame], [0, 1, 1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: '#090D16', fontFamily: FONT_SANS }}>
      {activeScene ? (
        <SceneBackdrop
          scene={activeScene}
          sceneLocalFrame={sceneLocalFrame}
          sceneDurationFrames={sceneDurationFrames}
          sceneStartFrame={sceneStartFrame}
          accentColor={accentColor}
        />
      ) : null}

      {/* Top and bottom dark vignettes for contrast over B-roll */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 360,
          background: 'linear-gradient(to bottom, rgba(6, 10, 19, 0.85), transparent)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: 680,
          background: 'linear-gradient(to top, rgba(6, 10, 19, 0.92), transparent)',
          pointerEvents: 'none',
        }}
      />

      <ProgressBar accentColor={accentColor} />

      {/* Top scene badge + compact title */}
      <div
        style={{
          position: 'absolute',
          top: SAFE_ZONE.top,
          left: SAFE_ZONE.left,
          right: SAFE_ZONE.right,
          zIndex: 20,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 18px',
            borderRadius: 999,
            backgroundColor: 'rgba(15, 23, 42, 0.82)',
            border: `1px solid ${hexWithAlpha(accentColor, 0.5)}`,
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              backgroundColor: accentColor,
            }}
          />
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: 1.4,
              color: accentColor,
              textTransform: 'uppercase',
            }}
          >
            {activeScene?.label || title}
          </span>
        </div>

        {hookOpacity > 0 && hook ? (
          <div
            style={{
              marginTop: 18,
              opacity: hookOpacity,
              backgroundColor: 'rgba(15, 23, 42, 0.86)',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              borderRadius: 18,
              padding: '14px 22px',
              display: 'inline-block',
            }}
          >
            <span
              style={{
                fontSize: 32,
                fontWeight: 700,
                color: '#F8FAFC',
              }}
            >
              {hook}
            </span>
          </div>
        ) : null}
      </div>

      <WordCaptions captions={loadedCaptions} accentColor={accentColor} />
      <SafeZoneOverlay visible={showSafeZones} />
      <AudioTracks audioSrc={audioSrc} musicSrc={musicSrc} musicVolume={musicVolume} />
    </AbsoluteFill>
  );
};
