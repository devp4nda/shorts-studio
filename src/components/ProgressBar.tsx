import React from 'react';
import { interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { SAFE_ZONE } from '../constants/safeZones';

interface ProgressBarProps {
  accentColor?: string;
}

/**
 * Minimal top-edge progress bar positioned safely above platform header overlays.
 */
export const ProgressBar: React.FC<ProgressBarProps> = ({ accentColor = '#10B981' }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const progressPct = interpolate(
    frame,
    [0, Math.max(1, durationInFrames - 1)],
    [0, 100],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  return (
    <div
      style={{
        position: 'absolute',
        top: 132,
        left: SAFE_ZONE.left,
        right: 64,
        height: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
        overflow: 'hidden',
        zIndex: 20,
      }}
    >
      <div
        style={{
          width: `${progressPct}%`,
          height: '100%',
          backgroundColor: accentColor,
          borderRadius: 999,
        }}
      />
    </div>
  );
};
