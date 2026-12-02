import React, { useMemo } from 'react';
import { createTikTokStyleCaptions } from '@remotion/captions';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { SAFE_ZONE } from '../constants/safeZones';
import { FONT_SANS } from '../fonts';
import type { CaptionItem } from '../types';
import { hexWithAlpha } from '../utils/timing';

interface WordCaptionsProps {
  captions?: CaptionItem[];
  accentColor?: string;
}

const SWITCH_CAPTIONS_EVERY_MS = 1000;

/**
 * Renders punchy 2-4 word active-highlighted captions inside the 9:16 safe zone.
 */
export const WordCaptions: React.FC<WordCaptionsProps> = ({
  captions,
  accentColor = '#F59E0B',
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pages = useMemo(() => {
    if (!captions || captions.length === 0) return [];
    return createTikTokStyleCaptions({
      captions,
      combineTokensWithinMilliseconds: SWITCH_CAPTIONS_EVERY_MS,
    }).pages;
  }, [captions]);

  if (pages.length === 0) return null;

  const currentMs = (frame / fps) * 1000;
  const activePage = pages.find(
    (page) => currentMs >= page.startMs && currentMs < page.startMs + page.durationMs
  );

  if (!activePage) return null;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: SAFE_ZONE.bottom + 24,
        left: SAFE_ZONE.left,
        right: SAFE_ZONE.right,
        display: 'flex',
        justifyContent: 'center',
        zIndex: 30,
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          backgroundColor: 'rgba(8, 12, 22, 0.88)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          borderRadius: 24,
          padding: '18px 28px',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.45)',
          textAlign: 'center',
          maxWidth: '100%',
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: FONT_SANS,
            fontSize: 50,
            fontWeight: 800,
            lineHeight: 1.24,
            letterSpacing: -0.4,
            whiteSpace: 'pre-wrap',
          }}
        >
          {activePage.tokens.map((token, idx) => {
            const isActive = currentMs >= token.fromMs && currentMs < token.toMs;
            const isSpoken = currentMs >= token.toMs;

            return (
              <span
                key={`${token.fromMs}-${idx}`}
                style={{
                  color: isActive ? accentColor : isSpoken ? '#FFFFFF' : '#CBD5E1',
                  textShadow: isActive ? `0 0 22px ${hexWithAlpha(accentColor, 0.45)}` : 'none',
                }}
              >
                {token.text}
              </span>
            );
          })}
        </p>
      </div>
    </div>
  );
};
