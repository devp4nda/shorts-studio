import type { CaptionItem, ExplainerShortProps, FacelessShortProps } from '../src/types';

export type EpisodeTemplate = 'explainer' | 'faceless';

export interface SocialCopy {
  youtubeTitle: string;
  youtubeDescription: string;
  facebookCaption: string;
  tiktokCaption: string;
  linkedinPost: string;
}

export interface StudioData {
  template: EpisodeTemplate;
  themePreset: string;
  script: string;
  social: SocialCopy;
}

export interface EpisodeSummary {
  slug: string;
  template: EpisodeTemplate;
  title: string;
  durationSec: number;
  hasAudio: boolean;
  wordCount: number;
  hasRenderedMp4: boolean;
  mp4SizeBytes: number;
  updatedAt: string;
}

export interface RenderOutputInfo {
  url: string;
  localPath: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
}

export interface EpisodeBundle {
  slug: string;
  template: EpisodeTemplate;
  episode: ExplainerShortProps | FacelessShortProps;
  captions: CaptionItem[];
  captionsSrt: string;
  meta: {
    slug: string;
    durationSec: number;
    sourceFile: string;
    createdAt: string;
    audioSrc: string;
    captionsSrc: string;
  } | null;
  studio: StudioData;
  renderOutput: RenderOutputInfo | null;
}

export type StreamEvent =
  | { type: 'log'; message: string }
  | { type: 'progress'; phase: string; pct: number; detail: string }
  | {
      type: 'done';
      captions?: CaptionItem[];
      captionsSrt?: string;
      wordCount?: number;
      durationSec?: number | null;
      output?: RenderOutputInfo;
    }
  | { type: 'error'; message: string };

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || `Request failed with status ${res.status}`);
  }
  return body as T;
}

async function streamNdjson(
  url: string,
  body: Record<string, unknown>,
  onEvent: (event: StreamEvent) => void
): Promise<StreamEvent> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed with status ${res.status}`);
  }
  if (!res.body) {
    throw new Error('Streaming response body unavailable.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalEvent: StreamEvent | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const evt = JSON.parse(trimmed) as StreamEvent;
      onEvent(evt);
      if (evt.type === 'error') {
        throw new Error(evt.message);
      }
      if (evt.type === 'done') {
        finalEvent = evt;
      }
    }
  }

  if (buffer.trim()) {
    const evt = JSON.parse(buffer.trim()) as StreamEvent;
    onEvent(evt);
    if (evt.type === 'error') throw new Error(evt.message);
    if (evt.type === 'done') finalEvent = evt;
  }

  if (!finalEvent) {
    throw new Error('Job stream closed before completion.');
  }
  return finalEvent;
}

export const api = {
  listEpisodes: () => requestJson<{ episodes: EpisodeSummary[] }>('/api/episodes'),
  getEpisode: (slug: string) => requestJson<EpisodeBundle>(`/api/episodes/${encodeURIComponent(slug)}`),
  createEpisode: (payload: {
    slug: string;
    title: string;
    template?: EpisodeTemplate;
    duplicateFromSlug?: string;
  }) =>
    requestJson<{ summary: EpisodeSummary }>('/api/episodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  saveEpisode: (
    slug: string,
    payload: { episode: ExplainerShortProps | FacelessShortProps; studio: StudioData }
  ) =>
    requestJson<{ ok: boolean; summary: EpisodeSummary }>(
      `/api/episodes/${encodeURIComponent(slug)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    ),
  deleteEpisode: (slug: string) =>
    requestJson<{ ok: boolean }>(`/api/episodes/${encodeURIComponent(slug)}`, {
      method: 'DELETE',
    }),
  saveCaptions: (slug: string, captions: CaptionItem[]) =>
    requestJson<{ ok: boolean; captions: CaptionItem[]; captionsSrt: string }>(
      `/api/episodes/${encodeURIComponent(slug)}/captions`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ captions }),
      }
    ),
  uploadAudio: async (slug: string, file: File | Blob, filename: string, trimSilence = false) => {
    const form = new FormData();
    form.append('file', file, filename);
    form.append('trimSilence', String(trimSilence));
    return requestJson<{
      ok: boolean;
      meta: EpisodeBundle['meta'];
      episode: EpisodeBundle['episode'];
      cacheBust: number;
    }>(`/api/episodes/${encodeURIComponent(slug)}/audio`, {
      method: 'POST',
      body: form,
    });
  },
  uploadMedia: async (
    slug: string,
    file: File,
    kind: 'music' | 'image' | 'video',
    mode: 'vertical' | 'square' = 'vertical'
  ) => {
    const form = new FormData();
    form.append('file', file);
    form.append('kind', kind);
    form.append('mode', mode);
    return requestJson<{ src: string; cacheBust?: number }>(
      `/api/episodes/${encodeURIComponent(slug)}/media`,
      {
        method: 'POST',
        body: form,
      }
    );
  },
  transcribe: (
    slug: string,
    opts: { model: 'base.en' | 'small.en'; trimSilence: boolean },
    onEvent: (evt: StreamEvent) => void
  ) => streamNdjson(`/api/episodes/${encodeURIComponent(slug)}/transcribe`, opts, onEvent),
  renderMp4: (
    slug: string,
    payload: { episode: ExplainerShortProps | FacelessShortProps; studio: StudioData },
    onEvent: (evt: StreamEvent) => void
  ) => streamNdjson(`/api/episodes/${encodeURIComponent(slug)}/render`, payload, onEvent),
};
