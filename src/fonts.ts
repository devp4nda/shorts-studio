import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadJetBrainsMono } from '@remotion/google-fonts/JetBrainsMono';

const inter = loadInter('normal', {
  weights: ['500', '700', '800'],
  subsets: ['latin'],
});

const jetBrainsMono = loadJetBrainsMono('normal', {
  weights: ['500', '700'],
  subsets: ['latin'],
});

export const FONT_SANS = `${inter.fontFamily}, "Segoe UI", system-ui, sans-serif`;
export const FONT_MONO = `${jetBrainsMono.fontFamily}, "Cascadia Code", Consolas, monospace`;
