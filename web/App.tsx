import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clapperboard, Film, Save } from 'lucide-react';
import type { CaptionItem, ExplainerShortProps, FacelessShortProps } from '../src/types';
import {
  api,
  type EpisodeBundle,
  type EpisodeSummary,
  type EpisodeTemplate,
  type RenderOutputInfo,
  type SocialCopy,
} from './api';
import { DeleteEpisodeDialog, NewEpisodeDialog } from './components/Dialogs';
import { EpisodeSidebar } from './components/EpisodeSidebar';
import { PreviewPane, type PreviewHandle } from './components/PreviewPane';
import { RenderSocialTab } from './components/RenderSocialTab';
import { ToastRegion, type ToastItem } from './components/ToastRegion';
import { VisualsTab } from './components/VisualsTab';
import { VoiceoverTab } from './components/VoiceoverTab';

type TabIndex = 0 | 1 | 2;
type MobilePane = 'episodes' | 'editor' | 'preview';

const TABS = [
  { id: 'tab-voiceover', panelId: 'panel-voiceover', label: '1. Voiceover & Captions' },
  { id: 'tab-visuals', panelId: 'panel-visuals', label: '2. Visuals & Sync' },
  { id: 'tab-render', panelId: 'panel-render', label: '3. Render & Social Copy' },
] as const;

export const App: React.FC = () => {
  const [episodes, setEpisodes] = useState<EpisodeSummary[]>([]);
  const [activeSlug, setActiveSlug] = useState<string>('');
  const [bundle, setBundle] = useState<EpisodeBundle | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingEpisode, setLoadingEpisode] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isBusyJob, setIsBusyJob] = useState(false);
  const [activeTab, setActiveTab] = useState<TabIndex>(0);
  const [mobilePane, setMobilePane] = useState<MobilePane>('editor');
  const [playheadSec, setPlayheadSec] = useState(0);
  const [audioCacheBust, setAudioCacheBust] = useState(0);
  const [renderTrigger, setRenderTrigger] = useState(0);

  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EpisodeSummary | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const previewRef = useRef<PreviewHandle>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshEpisodes = useCallback(async (preferredSlug?: string) => {
    const { episodes: list } = await api.listEpisodes();
    setEpisodes(list);
    if (preferredSlug && list.some((e) => e.slug === preferredSlug)) {
      setActiveSlug(preferredSlug);
    } else if (list.length > 0) {
      setActiveSlug((prev) => (prev && list.some((e) => e.slug === prev) ? prev : list[0].slug));
    } else {
      setActiveSlug('');
      setBundle(null);
    }
    return list;
  }, []);

  useEffect(() => {
    setLoadingList(true);
    refreshEpisodes('demo-explainer')
      .catch((err) => setLoadError(err instanceof Error ? err.message : 'Failed to load episodes.'))
      .finally(() => setLoadingList(false));
  }, [refreshEpisodes]);

  const loadBundle = useCallback(async (slug: string) => {
    if (!slug) return;
    setLoadingEpisode(true);
    setLoadError('');
    try {
      const data = await api.getEpisode(slug);
      setBundle(data);
      setDirty(false);
      setPlayheadSec(0);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : `Could not load "${slug}".`);
    } finally {
      setLoadingEpisode(false);
    }
  }, []);

  useEffect(() => {
    if (activeSlug) {
      loadBundle(activeSlug);
    }
  }, [activeSlug, loadBundle]);

  const handleSave = useCallback(async () => {
    if (!bundle || saving) return;
    setSaving(true);
    try {
      const res = await api.saveEpisode(bundle.slug, {
        episode: bundle.episode,
        studio: bundle.studio,
      });
      setDirty(false);
      setEpisodes((prev) =>
        prev.map((item) => (item.slug === bundle.slug ? res.summary : item))
      );
      notify(`Saved "${bundle.episode.title}".`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save episode.', 'error');
    } finally {
      setSaving(false);
    }
  }, [bundle, saving, notify]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSave]);

  // Accessible tab selection + beforematch support for hidden="until-found"
  const selectTab = useCallback((idx: TabIndex, moveFocus = false) => {
    setActiveTab(idx);
    const tab = tabRefs.current[idx];
    if (tab) {
      tab.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        container: 'nearest',
      } as ScrollIntoViewOptions);
      if (moveFocus) tab.focus();
    }
  }, []);

  useEffect(() => {
    const cleanups: (() => void)[] = [];
    panelRefs.current.forEach((panel, idx) => {
      if (!panel) return;
      const handler = () => selectTab(idx as TabIndex, false);
      panel.addEventListener('beforematch', handler);
      cleanups.push(() => panel.removeEventListener('beforematch', handler));
    });
    return () => cleanups.forEach((fn) => fn());
  }, [bundle?.slug, selectTab]);

  const handleTabKeyDown = (idx: TabIndex, e: React.KeyboardEvent) => {
    let next: TabIndex = idx;
    if (e.key === 'ArrowRight') next = ((idx + 1) % TABS.length) as TabIndex;
    else if (e.key === 'ArrowLeft') next = ((idx - 1 + TABS.length) % TABS.length) as TabIndex;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = (TABS.length - 1) as TabIndex;
    else return;

    e.preventDefault();
    selectTab(next, true);
  };

  const handleCreateEpisode = async (payload: {
    slug: string;
    title: string;
    template: EpisodeTemplate;
  }) => {
    await api.createEpisode(payload);
    await refreshEpisodes(payload.slug);
    selectTab(0, false);
    setMobilePane('editor');
    notify(`Created "${payload.title}".`, 'success');
  };

  const handleDuplicateEpisode = async (ep: EpisodeSummary) => {
    const newSlug = `${ep.slug}-copy-${Date.now().toString().slice(-4)}`;
    try {
      await api.createEpisode({
        slug: newSlug,
        title: `${ep.title} (Copy)`,
        duplicateFromSlug: ep.slug,
      });
      await refreshEpisodes(newSlug);
      notify(`Duplicated "${ep.title}".`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to duplicate episode.', 'error');
    }
  };

  const handleConfirmDelete = async (slugToDelete: string) => {
    try {
      await api.deleteEpisode(slugToDelete);
      const remaining = await refreshEpisodes();
      if (remaining.length === 0) {
        setBundle(null);
      }
      notify(`Deleted "${slugToDelete}".`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete episode.', 'error');
      throw err;
    }
  };

  const updateEpisodeProps = (nextEp: ExplainerShortProps | FacelessShortProps) => {
    setBundle((prev) => (prev ? { ...prev, episode: nextEp } : prev));
    setDirty(true);
  };

  const updateStudio = (patch: Partial<EpisodeBundle['studio']>) => {
    setBundle((prev) => (prev ? { ...prev, studio: { ...prev.studio, ...patch } } : prev));
    setDirty(true);
  };

  const handleQuickRender = () => {
    selectTab(2, false);
    setMobilePane('editor');
    setRenderTrigger((n) => n + 1);
  };

  return (
    <div className="studio-shell">
      {/* Top Bar */}
      <header className="studio-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'var(--studio-primary)',
              color: 'var(--studio-primary-ink)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            aria-hidden="true"
          >
            <Clapperboard size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Shorts Studio</h1>
              {bundle ? (
                <span className="pill font-mono">{bundle.slug}</span>
              ) : null}
              {dirty ? (
                <span className="pill" style={{ color: 'var(--studio-amber)', borderColor: 'rgba(245, 158, 11, 0.5)' }}>
                  Unsaved changes
                </span>
              ) : null}
            </div>
            <div style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              FFmpeg + faster-whisper + Remotion 9:16 creator studio
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            disabled={!bundle || saving}
            onClick={handleSave}
          >
            <Save size={14} />
            {saving ? 'Saving...' : dirty ? 'Save *' : 'Save'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!bundle || isBusyJob}
            onClick={handleQuickRender}
          >
            <Film size={14} />
            Render MP4
          </button>
        </div>

        {/* Narrow-viewport pane switcher */}
        <div className="mobile-pane-bar" style={{ width: '100%' }} role="group" aria-label="Switch studio pane">
          {(['episodes', 'editor', 'preview'] as MobilePane[]).map((pane) => (
            <button
              key={pane}
              type="button"
              className={`btn btn-sm ${mobilePane === pane ? 'btn-primary' : ''}`}
              style={{ flex: 1 }}
              onClick={() => setMobilePane(pane)}
            >
              {pane === 'episodes' ? 'Episodes' : pane === 'editor' ? 'Workspace' : '9:16 Preview'}
            </button>
          ))}
        </div>
      </header>

      {loadError ? (
        <div className="studio-card" role="alert" style={{ borderColor: 'rgba(239, 68, 68, 0.5)', color: '#fca5a5' }}>
          {loadError}
        </div>
      ) : null}

      {/* Main 3-Pane Workspace */}
      <div className="studio-grid">
        <aside className={`studio-pane ${mobilePane !== 'episodes' ? 'pane-hidden-mobile' : ''}`}>
          {loadingList ? (
            <div style={{ padding: 16, fontSize: 13, color: 'var(--studio-muted)' }}>Loading episodes...</div>
          ) : (
            <EpisodeSidebar
              episodes={episodes}
              activeSlug={activeSlug}
              onSelect={(slug) => {
                setActiveSlug(slug);
                setMobilePane('editor');
              }}
              onNew={() => setNewDialogOpen(true)}
              onDuplicate={handleDuplicateEpisode}
              onRequestDelete={(ep) => setDeleteTarget(ep)}
            />
          )}
        </aside>

        <main className={`studio-pane ${mobilePane !== 'editor' ? 'pane-hidden-mobile' : ''}`}>
          <div
            className="studio-tablist"
            role="tablist"
            aria-label="Episode editor sections"
            {...({ focusgroup: 'tablist nomemory' } as Record<string, string>)}
          >
            {TABS.map((t, idx) => {
              const selected = activeTab === idx;
              return (
                <button
                  key={t.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={t.id}
                  className="studio-tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  {...(selected ? { focusgroupstart: '' } : {})}
                  onClick={() => selectTab(idx as TabIndex, false)}
                  onKeyDown={(e) => handleTabKeyDown(idx as TabIndex, e)}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {!bundle || loadingEpisode ? (
            <div style={{ padding: 24, fontSize: 13, color: 'var(--studio-muted)' }}>
              {loadingEpisode ? 'Loading episode...' : 'Select or create an episode to begin.'}
            </div>
          ) : (
            <>
              <div
                ref={(el) => {
                  panelRefs.current[0] = el;
                }}
                id={TABS[0].panelId}
                role="tabpanel"
                aria-labelledby={TABS[0].id}
                hidden={activeTab === 0 ? undefined : ('until-found' as unknown as boolean)}
                tabIndex={activeTab === 0 ? 0 : undefined}
              >
                <VoiceoverTab
                  slug={bundle.slug}
                  bundle={bundle}
                  playheadSec={playheadSec}
                  isBusyJob={isBusyJob}
                  onScriptChange={(script) => updateStudio({ script })}
                  onMusicVolumeChange={(musicVolume) =>
                    updateEpisodeProps({ ...bundle.episode, musicVolume })
                  }
                  onMusicUploaded={(musicSrc, cacheBust) => {
                    updateEpisodeProps({ ...bundle.episode, musicSrc });
                    setAudioCacheBust(cacheBust);
                  }}
                  onAudioUpdated={(meta, updatedEp, cacheBust) => {
                    setBundle((prev) =>
                      prev ? { ...prev, meta, episode: updatedEp } : prev
                    );
                    setAudioCacheBust(cacheBust);
                    refreshEpisodes(bundle.slug);
                  }}
                  onTranscribed={(captions: CaptionItem[], captionsSrt: string) => {
                    setBundle((prev) =>
                      prev ? { ...prev, captions, captionsSrt } : prev
                    );
                    refreshEpisodes(bundle.slug);
                  }}
                  onCaptionsChange={(captions: CaptionItem[], captionsSrt: string) => {
                    setBundle((prev) =>
                      prev ? { ...prev, captions, captionsSrt } : prev
                    );
                  }}
                  onSeekToSec={(sec) => previewRef.current?.seekToSec(sec)}
                  onJobLockChange={setIsBusyJob}
                  onNotify={notify}
                />
              </div>

              <div
                ref={(el) => {
                  panelRefs.current[1] = el;
                }}
                id={TABS[1].panelId}
                role="tabpanel"
                aria-labelledby={TABS[1].id}
                hidden={activeTab === 1 ? undefined : ('until-found' as unknown as boolean)}
                tabIndex={activeTab === 1 ? 0 : undefined}
              >
                <VisualsTab
                  slug={bundle.slug}
                  template={bundle.template}
                  episode={bundle.episode}
                  themePreset={bundle.studio.themePreset}
                  playheadSec={playheadSec}
                  onChangeEpisode={updateEpisodeProps}
                  onChangeThemePreset={(themePreset) => updateStudio({ themePreset })}
                  onSeekToSec={(sec) => previewRef.current?.seekToSec(sec)}
                  onNotify={notify}
                />
              </div>

              <div
                ref={(el) => {
                  panelRefs.current[2] = el;
                }}
                id={TABS[2].panelId}
                role="tabpanel"
                aria-labelledby={TABS[2].id}
                hidden={activeTab === 2 ? undefined : ('until-found' as unknown as boolean)}
                tabIndex={activeTab === 2 ? 0 : undefined}
              >
                <RenderSocialTab
                  slug={bundle.slug}
                  template={bundle.template}
                  bundle={bundle}
                  isBusyJob={isBusyJob}
                  externalRenderTrigger={renderTrigger}
                  onJobLockChange={setIsBusyJob}
                  onRenderFinished={(output: RenderOutputInfo) => {
                    setBundle((prev) => (prev ? { ...prev, renderOutput: output } : prev));
                    setDirty(false);
                    refreshEpisodes(bundle.slug);
                  }}
                  onSocialChange={(social: SocialCopy) => updateStudio({ social })}
                  onNotify={notify}
                />
              </div>
            </>
          )}
        </main>

        <aside className={`studio-pane ${mobilePane !== 'preview' ? 'pane-hidden-mobile' : ''}`}>
          {bundle ? (
            <PreviewPane
              ref={previewRef}
              slug={bundle.slug}
              template={bundle.template}
              episode={bundle.episode}
              captions={bundle.captions}
              audioCacheBust={audioCacheBust}
              playheadSec={playheadSec}
              onPlayheadChange={setPlayheadSec}
              onToggleSafeZones={(showSafeZones) =>
                updateEpisodeProps({ ...bundle.episode, showSafeZones })
              }
            />
          ) : (
            <div style={{ padding: 24, fontSize: 13, color: 'var(--studio-muted)' }}>
              Preview unavailable until an episode is selected.
            </div>
          )}
        </aside>
      </div>

      <NewEpisodeDialog
        open={newDialogOpen}
        onClose={() => setNewDialogOpen(false)}
        onCreate={handleCreateEpisode}
      />

      <DeleteEpisodeDialog
        slug={deleteTarget?.slug ?? null}
        title={deleteTarget?.title ?? ''}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
};
