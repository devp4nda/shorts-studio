import React from 'react';
import { Copy, Film, Plus, Trash2 } from 'lucide-react';
import type { EpisodeSummary } from '../api';

interface EpisodeSidebarProps {
  episodes: EpisodeSummary[];
  activeSlug: string;
  onSelect: (slug: string) => void;
  onNew: () => void;
  onDuplicate: (ep: EpisodeSummary) => void;
  onRequestDelete: (ep: EpisodeSummary) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const EpisodeSidebar: React.FC<EpisodeSidebarProps> = ({
  episodes,
  activeSlug,
  onSelect,
  onNew,
  onDuplicate,
  onRequestDelete,
}) => {
  return (
    <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Episodes</h2>
          <span style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
            {episodes.length} {episodes.length === 1 ? 'project' : 'projects'}
          </span>
        </div>
        <button type="button" className="btn btn-primary btn-sm" onClick={onNew}>
          <Plus size={14} />
          New
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {episodes.length === 0 ? (
          <div className="studio-card" style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
            No episodes yet. Create one to start recording.
          </div>
        ) : null}

        {episodes.map((ep) => {
          const isActive = ep.slug === activeSlug;
          return (
            <div
              key={ep.slug}
              style={{
                borderRadius: 10,
                border: `1px solid ${isActive ? 'var(--studio-primary)' : 'var(--studio-border-soft)'}`,
                background: isActive ? 'var(--studio-card)' : 'var(--studio-bg)',
                padding: 10,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <button
                type="button"
                onClick={() => onSelect(ep.slug)}
                style={{
                  background: 'transparent',
                  border: 0,
                  padding: 0,
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  width: '100%',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--studio-text)' }}>
                    {ep.title}
                  </span>
                  <span className="font-mono" style={{ fontSize: 12, color: 'var(--studio-muted)', flexShrink: 0 }}>
                    {ep.durationSec.toFixed(1)}s
                  </span>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span className="pill">
                    {ep.template === 'faceless' ? 'FacelessShort' : 'ExplainerShort'}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
                    {ep.wordCount} words
                  </span>
                  {ep.hasRenderedMp4 ? (
                    <span
                      style={{
                        marginLeft: 'auto',
                        fontSize: 12,
                        color: 'var(--studio-primary)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontWeight: 600,
                      }}
                    >
                      <Film size={12} />
                      {formatBytes(ep.mp4SizeBytes)}
                    </span>
                  ) : null}
                </div>
              </button>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 6,
                  paddingTop: 6,
                  borderTop: '1px solid var(--studio-border-soft)',
                }}
              >
                <button
                  type="button"
                  className="btn btn-sm"
                  title="Duplicate episode"
                  aria-label={`Duplicate ${ep.title}`}
                  onClick={() => onDuplicate(ep)}
                >
                  <Copy size={12} />
                  Copy
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  title="Delete episode"
                  aria-label={`Delete ${ep.title}`}
                  onClick={() => onRequestDelete(ep)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
