import React from 'react';
import { Audio, staticFile } from 'remotion';

interface AudioTracksProps {
  audioSrc?: string;
  musicSrc?: string;
  musicVolume?: number;
}

/**
 * Mounts the primary voiceover track and optional ducked looping background music.
 */
export const AudioTracks: React.FC<AudioTracksProps> = ({
  audioSrc,
  musicSrc,
  musicVolume = 0.08,
}) => {
  return (
    <>
      {audioSrc ? <Audio src={staticFile(audioSrc)} /> : null}
      {musicSrc ? <Audio src={staticFile(musicSrc)} volume={musicVolume} loop /> : null}
    </>
  );
};
