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
import type { ExplainerShortProps, ExplainerStep } from '../types';
import { findActiveTimedItem, hexWithAlpha } from '../utils/timing';

interface StepCodeWindowProps {
  code: string;
  language?: string;
  highlightLines?: number[];
  accentColor: string;
}

const StepCodeWindow: React.FC<StepCodeWindowProps> = ({
  code,
  language = 'code',
  highlightLines = [],
  accentColor,
}) => {
  const lines = code.split('\n');
  const highlighted = new Set(highlightLines);

  return (
    <div
      style={{
        backgroundColor: '#060A13',
        border: '1px solid rgba(148, 163, 184, 0.22)',
        borderRadius: 20,
        overflow: 'hidden',
        marginTop: 22,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 20px',
          backgroundColor: 'rgba(15, 23, 42, 0.9)',
          borderBottom: '1px solid rgba(148, 163, 184, 0.14)',
        }}
      >
        <div style={{ display: 'flex', gap: 10 }}>
          <span style={{ width: 13, height: 13, borderRadius: '50%', backgroundColor: '#EF4444' }} />
          <span style={{ width: 13, height: 13, borderRadius: '50%', backgroundColor: '#F59E0B' }} />
          <span style={{ width: 13, height: 13, borderRadius: '50%', backgroundColor: '#10B981' }} />
        </div>
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 20,
            fontWeight: 700,
            color: '#94A3B8',
            textTransform: 'uppercase',
            letterSpacing: 1.2,
          }}
        >
          {language}
        </span>
      </div>

      <div style={{ padding: '20px 18px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {lines.map((line, index) => {
          const lineNumber = index + 1;
          const isHighlighted = highlighted.has(lineNumber);
          return (
            <div
              key={lineNumber}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 16,
                padding: '6px 12px',
                borderRadius: 8,
                backgroundColor: isHighlighted ? hexWithAlpha(accentColor, 0.16) : 'transparent',
                borderLeft: isHighlighted ? `4px solid ${accentColor}` : '4px solid transparent',
              }}
            >
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 23,
                  color: isHighlighted ? accentColor : '#475569',
                  minWidth: 30,
                  userSelect: 'none',
                }}
              >
                {lineNumber}
              </span>
              <pre
                style={{
                  margin: 0,
                  fontFamily: FONT_MONO,
                  fontSize: 25,
                  fontWeight: 500,
                  lineHeight: 1.45,
                  color: isHighlighted ? '#F8FAFC' : '#CBD5E1',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  flex: 1,
                }}
              >
                {line || ' '}
              </pre>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface StepBulletsProps {
  bullets: string[];
  accentColor: string;
}

const StepBullets: React.FC<StepBulletsProps> = ({ bullets, accentColor }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 22 }}>
    {bullets.map((bullet, idx) => (
      <div
        key={idx}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          backgroundColor: 'rgba(255, 255, 255, 0.04)',
          border: '1px solid rgba(148, 163, 184, 0.18)',
          borderRadius: 16,
          padding: '18px 22px',
        }}
      >
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            backgroundColor: hexWithAlpha(accentColor, 0.18),
            border: `1.5px solid ${accentColor}`,
            color: accentColor,
            fontFamily: FONT_MONO,
            fontSize: 20,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {idx + 1}
        </div>
        <span
          style={{
            fontFamily: FONT_SANS,
            fontSize: 30,
            fontWeight: 600,
            lineHeight: 1.32,
            color: '#E2E8F0',
          }}
        >
          {bullet}
        </span>
      </div>
    ))}
  </div>
);

interface StepMediaProps {
  step: ExplainerStep;
  fps: number;
}

const StepMedia: React.FC<StepMediaProps> = ({ step, fps }) => {
  if (!step.mediaSrc || !step.mediaType) return null;
  const startFrame = Math.max(0, Math.round(step.startSec * fps));
  const durationFrames = Math.max(1, Math.round((step.endSec - step.startSec) * fps));

  return (
    <div
      style={{
        marginTop: 22,
        borderRadius: 18,
        overflow: 'hidden',
        border: '1px solid rgba(148, 163, 184, 0.22)',
        backgroundColor: '#020617',
        maxHeight: 500,
      }}
    >
      {step.mediaType === 'video' ? (
        <Sequence from={startFrame} durationInFrames={durationFrames} layout="none">
          <OffthreadVideo
            muted
            src={staticFile(step.mediaSrc)}
            style={{ width: '100%', height: 460, objectFit: 'cover' }}
          />
        </Sequence>
      ) : (
        <Img
          src={staticFile(step.mediaSrc)}
          style={{ width: '100%', height: 460, objectFit: 'cover' }}
        />
      )}
    </div>
  );
};

export const ExplainerShort: React.FC<ExplainerShortProps> = ({
  category,
  title,
  hook,
  audioSrc,
  musicSrc,
  musicVolume,
  accentColor = '#10B981',
  showSafeZones = false,
  loadedCaptions,
  steps,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / fps;

  const activeStep = findActiveTimedItem(steps, timeSec);
  const stepStartFrame = activeStep ? Math.round(activeStep.startSec * fps) : 0;
  const stepLocalFrame = Math.max(0, frame - stepStartFrame);

  const cardReveal = spring({
    frame: stepLocalFrame,
    fps,
    config: { damping: 18, stiffness: 150, mass: 0.85 },
  });
  const cardTranslateY = interpolate(cardReveal, [0, 1], [28, 0]);
  const cardOpacity = interpolate(cardReveal, [0, 1], [0, 1]);

  return (
    <AbsoluteFill
      style={{
        background: 'linear-gradient(165deg, #090E1A 0%, #0F172A 55%, #111827 100%)',
        color: '#F8FAFC',
        fontFamily: FONT_SANS,
      }}
    >
      {/* Subtle technical dot grid */}
      <AbsoluteFill
        style={{
          backgroundImage:
            'radial-gradient(rgba(148, 163, 184, 0.16) 1.5px, transparent 1.5px)',
          backgroundSize: '28px 28px',
          opacity: 0.65,
        }}
      />

      {/* Soft accent glow */}
      <div
        style={{
          position: 'absolute',
          top: -120,
          left: -80,
          width: 680,
          height: 680,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${hexWithAlpha(accentColor, 0.22)} 0%, transparent 70%)`,
          pointerEvents: 'none',
        }}
      />

      <ProgressBar accentColor={accentColor} />

      {/* Main safe-zone layout */}
      <div
        style={{
          position: 'absolute',
          top: SAFE_ZONE.top,
          left: SAFE_ZONE.left,
          right: SAFE_ZONE.right,
          bottom: SAFE_ZONE.bottom + 210,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* Top hook header */}
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 18px',
              borderRadius: 999,
              backgroundColor: hexWithAlpha(accentColor, 0.14),
              border: `1px solid ${hexWithAlpha(accentColor, 0.45)}`,
              marginBottom: 18,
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
                letterSpacing: 1.5,
                color: accentColor,
                textTransform: 'uppercase',
              }}
            >
              {category}
            </span>
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: 60,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: -1.2,
              color: '#F8FAFC',
            }}
          >
            {title}
          </h1>

          <p
            style={{
              margin: '14px 0 0',
              fontSize: 30,
              fontWeight: 500,
              lineHeight: 1.35,
              color: '#94A3B8',
            }}
          >
            {hook}
          </p>
        </div>

        {/* Center timed step card */}
        {activeStep ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              paddingTop: 24,
              paddingBottom: 12,
            }}
          >
            <div
              style={{
                width: '100%',
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                border: '1px solid rgba(148, 163, 184, 0.22)',
                borderRadius: 28,
                padding: 32,
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
                transform: `translateY(${cardTranslateY}px)`,
                opacity: cardOpacity,
              }}
            >
              <div
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 22,
                  fontWeight: 700,
                  letterSpacing: 1.4,
                  color: accentColor,
                  textTransform: 'uppercase',
                  marginBottom: 8,
                }}
              >
                {activeStep.badge}
              </div>

              <h2
                style={{
                  margin: 0,
                  fontSize: 40,
                  fontWeight: 700,
                  lineHeight: 1.18,
                  color: '#F8FAFC',
                }}
              >
                {activeStep.title}
              </h2>

              {activeStep.code ? (
                <StepCodeWindow
                  code={activeStep.code}
                  language={activeStep.codeLanguage}
                  highlightLines={activeStep.highlightLines}
                  accentColor={accentColor}
                />
              ) : null}

              {activeStep.bullets && activeStep.bullets.length > 0 ? (
                <StepBullets bullets={activeStep.bullets} accentColor={accentColor} />
              ) : null}

              <StepMedia step={activeStep} fps={fps} />
            </div>
          </div>
        ) : null}
      </div>

      <WordCaptions captions={loadedCaptions} accentColor="#F59E0B" />
      <SafeZoneOverlay visible={showSafeZones} />
      <AudioTracks audioSrc={audioSrc} musicSrc={musicSrc} musicVolume={musicVolume} />
    </AbsoluteFill>
  );
};
