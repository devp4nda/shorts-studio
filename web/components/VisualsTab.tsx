import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from 'lucide-react';
import type { ExplainerShortProps, ExplainerStep, FacelessScene, FacelessShortProps } from '../../src/types';
import { api, type EpisodeTemplate } from '../api';
import { THEME_PRESETS } from '../presets';

interface VisualsTabProps {
  slug: string;
  template: EpisodeTemplate;
  episode: ExplainerShortProps | FacelessShortProps;
  themePreset: string;
  playheadSec: number;
  onChangeEpisode: (next: ExplainerShortProps | FacelessShortProps) => void;
  onChangeThemePreset: (presetId: string) => void;
  onSeekToSec: (sec: number) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const VisualsTab: React.FC<VisualsTabProps> = ({
  slug,
  template,
  episode,
  themePreset,
  playheadSec,
  onChangeEpisode,
  onChangeThemePreset,
  onSeekToSec,
  onNotify,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  useEffect(() => {
    setSelectedIdx(0);
  }, [slug]);

  const applyPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChangeThemePreset(preset.id);

    if (template === 'faceless') {
      const f = episode as FacelessShortProps;
      onChangeEpisode({
        ...f,
        accentColor: preset.accentColor,
        scenes: f.scenes.map((sc, idx) => ({
          ...sc,
          bgGradient: preset.facelessGradients[idx % preset.facelessGradients.length],
        })),
      });
    } else {
      onChangeEpisode({ ...episode, accentColor: preset.accentColor });
    }
  };

  if (template === 'explainer') {
    const ep = episode as ExplainerShortProps;
    const steps = ep.steps || [];
    const safeIdx = Math.min(selectedIdx, Math.max(0, steps.length - 1));
    const activeStep = steps[safeIdx];

    const updateStep = (patch: Partial<ExplainerStep>) => {
      const nextSteps = steps.map((st, idx) => (idx === safeIdx ? { ...st, ...patch } : st));
      onChangeEpisode({ ...ep, steps: nextSteps });
    };

    const addStep = () => {
      const lastEnd = steps.length > 0 ? steps[steps.length - 1].endSec : 0;
      const newEnd = Number((lastEnd + 3).toFixed(2));
      const nextStep: ExplainerStep = {
        id: `step-${Date.now()}`,
        badge: `0${steps.length + 1} / STEP`,
        title: 'New explainer step',
        startSec: lastEnd,
        endSec: newEnd,
        codeLanguage: 'python',
        highlightLines: [1],
        code: '# Add snippet or clear for bullets\nprint("Hello")',
      };
      const nextSteps = [...steps, nextStep];
      onChangeEpisode({ ...ep, steps: nextSteps });
      setSelectedIdx(nextSteps.length - 1);
    };

    const moveStep = (dir: -1 | 1) => {
      const target = safeIdx + dir;
      if (target < 0 || target >= steps.length) return;
      const copy = [...steps];
      [copy[safeIdx], copy[target]] = [copy[target], copy[safeIdx]];
      onChangeEpisode({ ...ep, steps: copy });
      setSelectedIdx(target);
    };

    const removeStep = () => {
      if (steps.length <= 1) return;
      const copy = steps.filter((_, i) => i !== safeIdx);
      onChangeEpisode({ ...ep, steps: copy });
      setSelectedIdx(Math.max(0, safeIdx - 1));
    };

    const handleStepMediaUpload = async (
      e: React.ChangeEvent<HTMLInputElement>,
      kind: 'image' | 'video'
    ) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setUploadingMedia(true);
      try {
        const res = await api.uploadMedia(slug, file, kind, 'square');
        updateStep({ mediaType: kind, mediaSrc: res.src });
        onNotify(`Attached ${kind} asset to step.`, 'success');
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Media upload failed.', 'error');
      } finally {
        setUploadingMedia(false);
      }
    };

    return (
      <div className="panel-inner">
        {/* Header & Theme Presets */}
        <section className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Header &amp; Theme Presets</h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(ep.showSafeZones)}
                onChange={(e) => onChangeEpisode({ ...ep, showSafeZones: e.target.checked })}
                style={{ accentColor: 'var(--studio-primary)' }}
              />
              Show Safe Zones
            </label>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {THEME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="btn btn-sm"
                style={{
                  borderColor: themePreset === preset.id ? preset.accentColor : undefined,
                }}
                onClick={() => applyPreset(preset.id)}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: preset.accentColor,
                  }}
                />
                {preset.name}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
            <label className="studio-label">
              <span>Category Pill</span>
              <input
                type="text"
                className="studio-input"
                value={ep.category}
                onChange={(e) => onChangeEpisode({ ...ep, category: e.target.value })}
              />
            </label>
            <label className="studio-label">
              <span>Accent Hex</span>
              <input
                type="color"
                className="studio-input"
                style={{ padding: 2, height: 35, cursor: 'pointer' }}
                value={ep.accentColor || '#10B981'}
                onChange={(e) => onChangeEpisode({ ...ep, accentColor: e.target.value })}
              />
            </label>
          </div>

          <label className="studio-label">
            <span>Short Title</span>
            <input
              type="text"
              className="studio-input"
              value={ep.title}
              onChange={(e) => onChangeEpisode({ ...ep, title: e.target.value })}
            />
          </label>

          <label className="studio-label">
            <span>Opening Hook Subtitle</span>
            <input
              type="text"
              className="studio-input"
              value={ep.hook}
              onChange={(e) => onChangeEpisode({ ...ep, hook: e.target.value })}
            />
          </label>
        </section>

        {/* Explainer Step Editor */}
        <section className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Explainer Steps</h2>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-sm" onClick={() => moveStep(-1)} disabled={safeIdx === 0} aria-label="Move step up">
                <ArrowUp size={13} />
              </button>
              <button type="button" className="btn btn-sm" onClick={() => moveStep(1)} disabled={safeIdx === steps.length - 1} aria-label="Move step down">
                <ArrowDown size={13} />
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={removeStep} disabled={steps.length <= 1} aria-label="Delete step">
                <Trash2 size={13} />
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={addStep}>
                <Plus size={13} />
                Add Step
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {steps.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                className={`btn btn-sm ${idx === safeIdx ? 'btn-primary' : ''}`}
                onClick={() => {
                  setSelectedIdx(idx);
                  onSeekToSec(st.startSec);
                }}
              >
                Step {idx + 1} ({st.startSec.toFixed(1)}s)
              </button>
            ))}
          </div>

          {activeStep ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label className="studio-label">
                  <span>Step Badge</span>
                  <input
                    type="text"
                    className="studio-input font-mono"
                    value={activeStep.badge}
                    onChange={(e) => updateStep({ badge: e.target.value })}
                  />
                </label>
                <label className="studio-label">
                  <span>Step Heading</span>
                  <input
                    type="text"
                    className="studio-input"
                    value={activeStep.title}
                    onChange={(e) => updateStep({ title: e.target.value })}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="studio-label">
                  <span>Start (sec)</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="number"
                      step={0.1}
                      className="studio-input font-mono"
                      value={activeStep.startSec}
                      onChange={(e) => updateStep({ startSec: Number(e.target.value) || 0 })}
                    />
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => updateStep({ startSec: Number(playheadSec.toFixed(2)) })}
                    >
                      Playhead
                    </button>
                  </div>
                </div>
                <div className="studio-label">
                  <span>End (sec)</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="number"
                      step={0.1}
                      className="studio-input font-mono"
                      value={activeStep.endSec}
                      onChange={(e) => updateStep({ endSec: Number(e.target.value) || 0 })}
                    />
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => updateStep({ endSec: Number(playheadSec.toFixed(2)) })}
                    >
                      Playhead
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 10 }}>
                <label className="studio-label">
                  <span>Language</span>
                  <input
                    type="text"
                    className="studio-input font-mono"
                    value={activeStep.codeLanguage || ''}
                    placeholder="python"
                    onChange={(e) => updateStep({ codeLanguage: e.target.value })}
                  />
                </label>
                <label className="studio-label">
                  <span>Highlight Lines (comma-separated)</span>
                  <input
                    type="text"
                    className="studio-input font-mono"
                    value={(activeStep.highlightLines || []).join(', ')}
                    placeholder="1, 3"
                    onChange={(e) =>
                      updateStep({
                        highlightLines: e.target.value
                          .split(',')
                          .map((s) => Number.parseInt(s.trim(), 10))
                          .filter((n) => !Number.isNaN(n)),
                      })
                    }
                  />
                </label>
              </div>

              <label className="studio-label">
                <span>Code Snippet</span>
                <textarea
                  className="studio-textarea font-mono"
                  rows={5}
                  value={activeStep.code || ''}
                  onChange={(e) => updateStep({ code: e.target.value || undefined })}
                />
              </label>

              <label className="studio-label">
                <span>Takeaway Bullets (one per line)</span>
                <textarea
                  className="studio-textarea"
                  rows={3}
                  value={(activeStep.bullets || []).join('\n')}
                  onChange={(e) => {
                    const list = e.target.value
                      .split('\n')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    updateStep({ bullets: list.length > 0 ? list : undefined });
                  }}
                />
              </label>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <label className="btn btn-sm" style={{ cursor: uploadingMedia ? 'not-allowed' : 'pointer' }}>
                  <Upload size={13} />
                  {uploadingMedia ? 'Uploading...' : 'Attach Image'}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingMedia}
                    onChange={(e) => handleStepMediaUpload(e, 'image')}
                    className="sr-only"
                  />
                </label>
                <label className="btn btn-sm" style={{ cursor: uploadingMedia ? 'not-allowed' : 'pointer' }}>
                  <Upload size={13} />
                  Attach Video Clip
                  <input
                    type="file"
                    accept="video/*"
                    disabled={uploadingMedia}
                    onChange={(e) => handleStepMediaUpload(e, 'video')}
                    className="sr-only"
                  />
                </label>
                {activeStep.mediaSrc ? (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => updateStep({ mediaSrc: undefined, mediaType: undefined })}
                  >
                    Clear Media
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    );
  }

  // FacelessShort editor
  const fEp = episode as FacelessShortProps;
  const scenes = fEp.scenes || [];
  const safeIdx = Math.min(selectedIdx, Math.max(0, scenes.length - 1));
  const activeScene = scenes[safeIdx];

  const updateScene = (patch: Partial<FacelessScene>) => {
    const nextScenes = scenes.map((sc, idx) => (idx === safeIdx ? { ...sc, ...patch } : sc));
    onChangeEpisode({ ...fEp, scenes: nextScenes });
  };

  const addScene = () => {
    const lastEnd = scenes.length > 0 ? scenes[scenes.length - 1].endSec : 0;
    const newEnd = Number((lastEnd + 3).toFixed(2));
    const nextScene: FacelessScene = {
      id: `scene-${Date.now()}`,
      startSec: lastEnd,
      endSec: newEnd,
      mediaType: 'card',
      label: `SCENE 0${scenes.length + 1}`,
      headline: 'New scene headline',
      subtext: 'Upload an image or 9:16 B-roll clip.',
      kenBurns: 'zoom-in',
      bgGradient: ['#0F172A', '#1E293B'],
    };
    const nextScenes = [...scenes, nextScene];
    onChangeEpisode({ ...fEp, scenes: nextScenes });
    setSelectedIdx(nextScenes.length - 1);
  };

  const moveScene = (dir: -1 | 1) => {
    const target = safeIdx + dir;
    if (target < 0 || target >= scenes.length) return;
    const copy = [...scenes];
    [copy[safeIdx], copy[target]] = [copy[target], copy[safeIdx]];
    onChangeEpisode({ ...fEp, scenes: copy });
    setSelectedIdx(target);
  };

  const removeScene = () => {
    if (scenes.length <= 1) return;
    const copy = scenes.filter((_, i) => i !== safeIdx);
    onChangeEpisode({ ...fEp, scenes: copy });
    setSelectedIdx(Math.max(0, safeIdx - 1));
  };

  const handleSceneMediaUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'video'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMedia(true);
    try {
      const res = await api.uploadMedia(slug, file, kind, 'vertical');
      updateScene({ mediaType: kind, mediaSrc: res.src });
      onNotify(`Prepared 9:16 ${kind} for scene.`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Media upload failed.', 'error');
    } finally {
      setUploadingMedia(false);
    }
  };

  return (
    <div className="panel-inner">
      <section className="studio-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Faceless Theme &amp; Header</h2>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(fEp.showSafeZones)}
              onChange={(e) => onChangeEpisode({ ...fEp, showSafeZones: e.target.checked })}
              style={{ accentColor: 'var(--studio-primary)' }}
            />
            Show Safe Zones
          </label>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="btn btn-sm"
              style={{ borderColor: themePreset === preset.id ? preset.accentColor : undefined }}
              onClick={() => applyPreset(preset.id)}
            >
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: preset.accentColor }} />
              {preset.name}
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
          <label className="studio-label">
            <span>Short Title</span>
            <input
              type="text"
              className="studio-input"
              value={fEp.title}
              onChange={(e) => onChangeEpisode({ ...fEp, title: e.target.value })}
            />
          </label>
          <label className="studio-label">
            <span>Accent Hex</span>
            <input
              type="color"
              className="studio-input"
              style={{ padding: 2, height: 35, cursor: 'pointer' }}
              value={fEp.accentColor || '#F59E0B'}
              onChange={(e) => onChangeEpisode({ ...fEp, accentColor: e.target.value })}
            />
          </label>
        </div>

        <label className="studio-label">
          <span>Opening 2.4s Hook Banner</span>
          <input
            type="text"
            className="studio-input"
            value={fEp.hook}
            onChange={(e) => onChangeEpisode({ ...fEp, hook: e.target.value })}
          />
        </label>
      </section>

      <section className="studio-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Scenes</h2>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-sm" onClick={() => moveScene(-1)} disabled={safeIdx === 0} aria-label="Move scene up">
              <ArrowUp size={13} />
            </button>
            <button type="button" className="btn btn-sm" onClick={() => moveScene(1)} disabled={safeIdx === scenes.length - 1} aria-label="Move scene down">
              <ArrowDown size={13} />
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={removeScene} disabled={scenes.length <= 1} aria-label="Delete scene">
              <Trash2 size={13} />
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={addScene}>
              <Plus size={13} />
              Add Scene
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {scenes.map((sc, idx) => (
            <button
              key={sc.id}
              type="button"
              className={`btn btn-sm ${idx === safeIdx ? 'btn-primary' : ''}`}
              onClick={() => {
                setSelectedIdx(idx);
                onSeekToSec(sc.startSec);
              }}
            >
              Scene {idx + 1} ({sc.startSec.toFixed(1)}s)
            </button>
          ))}
        </div>

        {activeScene ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <label className="studio-label">
                <span>Media Mode</span>
                <select
                  className="studio-select"
                  value={activeScene.mediaType}
                  onChange={(e) =>
                    updateScene({ mediaType: e.target.value as 'card' | 'image' | 'video' })
                  }
                >
                  <option value="card">Editorial Card</option>
                  <option value="image">Image + Ken Burns</option>
                  <option value="video">9:16 Video B-Roll</option>
                </select>
              </label>

              <label className="studio-label">
                <span>Ken Burns Motion</span>
                <select
                  className="studio-select"
                  value={activeScene.kenBurns || 'zoom-in'}
                  onChange={(e) =>
                    updateScene({
                      kenBurns: e.target.value as 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right',
                    })
                  }
                >
                  <option value="zoom-in">Zoom In</option>
                  <option value="zoom-out">Zoom Out</option>
                  <option value="pan-left">Pan Left</option>
                  <option value="pan-right">Pan Right</option>
                </select>
              </label>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="studio-label">
                <span>Start (sec)</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="number"
                    step={0.1}
                    className="studio-input font-mono"
                    value={activeScene.startSec}
                    onChange={(e) => updateScene({ startSec: Number(e.target.value) || 0 })}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => updateScene({ startSec: Number(playheadSec.toFixed(2)) })}
                  >
                    Playhead
                  </button>
                </div>
              </div>

              <div className="studio-label">
                <span>End (sec)</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="number"
                    step={0.1}
                    className="studio-input font-mono"
                    value={activeScene.endSec}
                    onChange={(e) => updateScene({ endSec: Number(e.target.value) || 0 })}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => updateScene({ endSec: Number(playheadSec.toFixed(2)) })}
                  >
                    Playhead
                  </button>
                </div>
              </div>
            </div>

            <label className="studio-label">
              <span>Scene Label Pill</span>
              <input
                type="text"
                className="studio-input font-mono"
                value={activeScene.label || ''}
                onChange={(e) => updateScene({ label: e.target.value })}
              />
            </label>

            <label className="studio-label">
              <span>Scene Headline</span>
              <input
                type="text"
                className="studio-input"
                value={activeScene.headline || ''}
                onChange={(e) => updateScene({ headline: e.target.value })}
              />
            </label>

            <label className="studio-label">
              <span>Subtext</span>
              <textarea
                className="studio-textarea"
                rows={2}
                value={activeScene.subtext || ''}
                onChange={(e) => updateScene({ subtext: e.target.value })}
              />
            </label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <label className="btn btn-sm" style={{ cursor: uploadingMedia ? 'not-allowed' : 'pointer' }}>
                <Upload size={13} />
                {uploadingMedia ? 'Uploading...' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploadingMedia}
                  onChange={(e) => handleSceneMediaUpload(e, 'image')}
                  className="sr-only"
                />
              </label>
              <label className="btn btn-sm" style={{ cursor: uploadingMedia ? 'not-allowed' : 'pointer' }}>
                <Upload size={13} />
                Upload &amp; Crop 9:16 Video
                <input
                  type="file"
                  accept="video/*"
                  disabled={uploadingMedia}
                  onChange={(e) => handleSceneMediaUpload(e, 'video')}
                  className="sr-only"
                />
              </label>
              {activeScene.mediaSrc ? (
                <span className="font-mono" style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
                  {activeScene.mediaSrc}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
};
