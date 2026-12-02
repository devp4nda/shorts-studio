import { z } from 'zod';

export const captionSchema = z.object({
  text: z.string(),
  startMs: z.number(),
  endMs: z.number(),
  timestampMs: z.number().nullable(),
  confidence: z.number().nullable(),
});

export const explainerStepSchema = z.object({
  id: z.string(),
  badge: z.string(),
  title: z.string(),
  startSec: z.number(),
  endSec: z.number(),
  code: z.string().optional(),
  codeLanguage: z.string().optional(),
  highlightLines: z.array(z.number()).optional(),
  bullets: z.array(z.string()).optional(),
  mediaSrc: z.string().optional(),
  mediaType: z.enum(['video', 'image']).optional(),
});

export const explainerPropsSchema = z.object({
  category: z.string(),
  title: z.string(),
  hook: z.string(),
  audioSrc: z.string(),
  captionsSrc: z.string(),
  durationSec: z.number(),
  accentColor: z.string().optional(),
  musicSrc: z.string().optional(),
  musicVolume: z.number().optional(),
  showSafeZones: z.boolean().optional(),
  loadedCaptions: z.array(captionSchema).optional(),
  steps: z.array(explainerStepSchema),
});

export const facelessSceneSchema = z.object({
  id: z.string(),
  startSec: z.number(),
  endSec: z.number(),
  mediaType: z.enum(['image', 'video', 'card']),
  mediaSrc: z.string().optional(),
  label: z.string().optional(),
  headline: z.string().optional(),
  subtext: z.string().optional(),
  kenBurns: z.enum(['zoom-in', 'zoom-out', 'pan-left', 'pan-right']).optional(),
  bgGradient: z.tuple([z.string(), z.string()]).optional(),
});

export const facelessPropsSchema = z.object({
  title: z.string(),
  hook: z.string(),
  audioSrc: z.string(),
  captionsSrc: z.string(),
  durationSec: z.number(),
  accentColor: z.string().optional(),
  musicSrc: z.string().optional(),
  musicVolume: z.number().optional(),
  showSafeZones: z.boolean().optional(),
  loadedCaptions: z.array(captionSchema).optional(),
  scenes: z.array(facelessSceneSchema),
});

export type CaptionItem = z.infer<typeof captionSchema>;
export type ExplainerStep = z.infer<typeof explainerStepSchema>;
export type ExplainerShortProps = z.input<typeof explainerPropsSchema>;
export type FacelessScene = z.infer<typeof facelessSceneSchema>;
export type FacelessShortProps = z.input<typeof facelessPropsSchema>;
