import React from 'react';
import { AbsoluteFill } from 'remotion';

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;

/**
 * Margins kept clear of YouTube Shorts, Facebook Reels, and TikTok UI chrome
 * (top search/status bar, right engagement column, bottom title/description).
 */
export const SAFE_ZONE = {
  top: 180,
  bottom: 380,
  left: 64,
  right: 140,
} as const;

const guideLabelStyle: React.CSSProperties = {
  fontFamily: 'monospace',
  fontSize: 18,
  fontWeight: 700,
  letterSpacing: 1.5,
  color: 'rgba(255, 255, 255, 0.9)',
  backgroundColor: 'rgba(220, 38, 38, 0.72)',
  padding: '4px 10px',
  borderRadius: 6,
};

/**
 * Renders translucent boundary overlays when showSafeZones is enabled in Studio.
 */
export const SafeZoneOverlay: React.FC<{ visible?: boolean }> = ({ visible }) => {
  if (!visible) return null;

  return (
    <AbsoluteFill style={{ pointerEvents: 'none', zIndex: 50 }}>
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: SAFE_ZONE.top,
          backgroundColor: 'rgba(239, 68, 68, 0.18)',
          borderBottom: '2px dashed rgba(248, 113, 113, 0.8)',
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'center',
          paddingBottom: 12,
        }}
      >
        <span style={guideLabelStyle}>TOP UI UNSAFE ZONE ({SAFE_ZONE.top}px)</span>
      </div>

      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: SAFE_ZONE.bottom,
          backgroundColor: 'rgba(239, 68, 68, 0.18)',
          borderTop: '2px dashed rgba(248, 113, 113, 0.8)',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
          paddingTop: 14,
        }}
      >
        <span style={guideLabelStyle}>BOTTOM CAPTION / UI UNSAFE ZONE ({SAFE_ZONE.bottom}px)</span>
      </div>

      <div
        style={{
          position: 'absolute',
          top: SAFE_ZONE.top,
          bottom: SAFE_ZONE.bottom,
          right: 0,
          width: SAFE_ZONE.right,
          backgroundColor: 'rgba(245, 158, 11, 0.14)',
          borderLeft: '2px dashed rgba(251, 191, 36, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span style={{ ...guideLabelStyle, writingMode: 'vertical-rl' }}>
          RIGHT ICONS ({SAFE_ZONE.right}px)
        </span>
      </div>

      <div
        style={{
          position: 'absolute',
          top: SAFE_ZONE.top,
          bottom: SAFE_ZONE.bottom,
          left: 0,
          width: SAFE_ZONE.left,
          backgroundColor: 'rgba(245, 158, 11, 0.1)',
          borderRight: '2px dashed rgba(251, 191, 36, 0.55)',
        }}
      />
    </AbsoluteFill>
  );
};
