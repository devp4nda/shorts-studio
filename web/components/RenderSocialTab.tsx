import React, { useEffect, useState } from 'react';
import { Copy, Download, Film, Sparkles } from 'lucide-react';
import type { ExplainerShortProps, FacelessShortProps } from '../../src/types';
import { api, type EpisodeBundle, type EpisodeTemplate, type RenderOutputInfo, type SocialCopy } from '../api';

interface RenderSocialTabProps {
  slug: string;
  template: EpisodeTemplate;
  bundle: EpisodeBundle;
  isBusyJob: boolean;
  externalRenderTrigger: number;
  onJobLockChange: (busy: boolean) => void;
  onRenderFinished: (output: RenderOutputInfo) => void;
  onSocialChange: (social: SocialCopy) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export const RenderSocialTab: React.FC<RenderSocialTabProps> = ({
  slug,
  template,
  bundle,
  isBusyJob,
  externalRenderTrigger,
  onJobLockChange,
  onRenderFinished,
  onSocialChange,
  onNotify,
}) => {
  const [rendering, setRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [renderDetail, setRenderDetail] = useState('Idle — ready to render 1080×1920 MP4');
  const [renderLogs, setRenderLogs] = useState<string[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const lastTriggerRef = React.useRef(externalRenderTrigger);

  useEffect(() => {
    setRenderPct(0);
    setRenderDetail(
      bundle.renderOutput
        ? `Ready · ${bundle.renderOutput.localPath}`
        : 'Idle — ready to render 1080×1920 MP4'
    );
    setRenderLogs([]);
  }, [slug, bundle.renderOutput]);

  const startRender = async () => {
    if (rendering || isBusyJob) return;
    setRendering(true);
    onJobLockChange(true);
    setRenderPct(2);
    setRenderDetail('Starting Remotion render...');
    setRenderLogs([]);

    try {
      const done = await api.renderMp4(
        slug,
        { episode: bundle.episode, studio: bundle.studio },
        (evt) => {
          if (evt.type === 'progress') {
            setRenderPct(evt.pct);
            setRenderDetail(evt.detail);
          } else if (evt.type === 'log') {
            setRenderLogs((prev) => [...prev.slice(-60), evt.message]);
          }
        }
      );

      if (done.type === 'done' && done.output) {
        setRenderPct(100);
        setRenderDetail(`Complete · ${done.output.localPath} (${done.output.durationSec}s)`);
        onRenderFinished(done.output);
        onNotify(`Rendered ${done.output.localPath} successfully.`, 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Render failed.';
      setRenderDetail(`Failed: ${msg}`);
      setShowLogs(true);
      onNotify(msg, 'error');
    } finally {
      setRendering(false);
      onJobLockChange(false);
    }
  };

  useEffect(() => {
    if (externalRenderTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = externalRenderTrigger;
      startRender();
    }
  });

  const handleDraftSocial = () => {
    const title = bundle.episode.title || slug;
    const hook = bundle.episode.hook || '';
    const category =
      template === 'explainer'
        ? (bundle.episode as ExplainerShortProps).category || 'coding'
        : 'programming';
    const tagSlug = category.toLowerCase().replace(/[^a-z0-9]+/g, '');
    const spokenSnippet =
      bundle.studio.script.trim() ||
      bundle.captions.map((c) => c.text).join('').trim() ||
      hook;

    const ytTitle = title.length <= 60 ? title : `${title.slice(0, 57)}...`;
    onSocialChange({
      youtubeTitle: ytTitle,
      youtubeDescription: `${hook}\n\n${spokenSnippet}\n\n#${tagSlug || 'coding'} #programming #shorts`,
      facebookCaption: `${title} — ${hook}\n\nWould you use this pattern in your projects?`,
      tiktokCaption: `${title}: ${hook} #${tagSlug || 'coding'} #devtips #programming #learntocode`,
      linkedinPost: `${title}\n\n${spokenSnippet}\n\nSmall structural improvements compound across codebases. How do you handle this in your stack?`,
    });
    onNotify('Drafted platform captions from episode content.', 'success');
  };

  const copyField = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied ${label}.`, 'success');
    } catch {
      onNotify(`Could not copy ${label} automatically.`, 'error');
    }
  };

  const social = bundle.studio.social;
  const srtDownloadUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(bundle.captionsSrt || '')}`;

  return (
    <div className="panel-inner">
      {/* Render Card */}
      <section className="studio-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Render 1080×1920 MP4</h2>
            <span className="font-mono" style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              {template === 'faceless' ? 'FacelessShort' : 'ExplainerShort'} → out/{slug}.mp4
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-sm" onClick={() => setShowLogs((v) => !v)}>
              {showLogs ? 'Hide Logs' : 'Show Logs'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={rendering || isBusyJob}
              onClick={startRender}
            >
              <Film size={15} />
              {rendering ? `Rendering ${renderPct}%` : 'Render MP4'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
            <span role="status" aria-live="polite" style={{ color: 'var(--studio-muted)' }}>
              {renderDetail}
            </span>
            <span className="font-mono">{renderPct}%</span>
          </div>
          <progress
            className="studio-progress"
            max={100}
            value={renderPct}
            aria-label="MP4 render progress"
          />
        </div>

        {showLogs && renderLogs.length > 0 ? (
          <pre
            className="font-mono"
            style={{
              margin: 0,
              padding: 10,
              borderRadius: 8,
              background: 'var(--studio-bg)',
              border: '1px solid var(--studio-border)',
              fontSize: 12,
              maxHeight: 160,
              overflowY: 'auto',
              color: 'var(--studio-muted)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {renderLogs.join('\n')}
          </pre>
        ) : null}
      </section>

      {/* Exports Card */}
      {bundle.renderOutput ? (
        <section className="studio-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Rendered Export</h2>
              <span className="font-mono" style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
                {bundle.renderOutput.localPath} ({(bundle.renderOutput.sizeBytes / (1024 * 1024)).toFixed(2)} MB)
              </span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <a
                className="btn btn-primary btn-sm"
                href={bundle.renderOutput.url}
                download={`${slug}.mp4`}
                style={{ textDecoration: 'none' }}
              >
                <Download size={13} />
                Download MP4
              </a>
              {bundle.captionsSrt ? (
                <a
                  className="btn btn-sm"
                  href={srtDownloadUrl}
                  download={`${slug}.srt`}
                  style={{ textDecoration: 'none' }}
                >
                  <Download size={13} />
                  SRT
                </a>
              ) : null}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => copyField('output path', bundle.renderOutput?.localPath || '')}
              >
                <Copy size={13} />
                Path
              </button>
            </div>
          </div>

          <video
            key={bundle.renderOutput.url + String(bundle.renderOutput.sizeBytes)}
            src={bundle.renderOutput.url}
            controls
            style={{
              width: '100%',
              maxHeight: 340,
              borderRadius: 10,
              background: '#000',
              border: '1px solid var(--studio-border)',
            }}
          />
        </section>
      ) : null}

      {/* Social Copy Repurposer */}
      <section className="studio-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Social Copy Repurposer</h2>
            <span style={{ fontSize: 12, color: 'var(--studio-muted)' }}>
              Ready-to-paste captions saved inside studio.json
            </span>
          </div>
          <button type="button" className="btn btn-sm" onClick={handleDraftSocial}>
            <Sparkles size={13} />
            Draft from Title &amp; Script
          </button>
        </div>

        <div className="studio-label">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>YouTube Shorts Title ({social.youtubeTitle.length}/60)</span>
            <button type="button" className="btn btn-sm" onClick={() => copyField('YouTube title', social.youtubeTitle)}>
              <Copy size={12} /> Copy
            </button>
          </div>
          <input
            type="text"
            className="studio-input"
            value={social.youtubeTitle}
            onChange={(e) => onSocialChange({ ...social, youtubeTitle: e.target.value })}
          />
        </div>

        <div className="studio-label">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>YouTube Description</span>
            <button type="button" className="btn btn-sm" onClick={() => copyField('YouTube description', social.youtubeDescription)}>
              <Copy size={12} /> Copy
            </button>
          </div>
          <textarea
            className="studio-textarea"
            rows={3}
            value={social.youtubeDescription}
            onChange={(e) => onSocialChange({ ...social, youtubeDescription: e.target.value })}
          />
        </div>

        <div className="studio-label">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Facebook Reels Caption</span>
            <button type="button" className="btn btn-sm" onClick={() => copyField('Facebook caption', social.facebookCaption)}>
              <Copy size={12} /> Copy
            </button>
          </div>
          <textarea
            className="studio-textarea"
            rows={2}
            value={social.facebookCaption}
            onChange={(e) => onSocialChange({ ...social, facebookCaption: e.target.value })}
          />
        </div>

        <div className="studio-label">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>TikTok Caption &amp; Hashtags</span>
            <button type="button" className="btn btn-sm" onClick={() => copyField('TikTok caption', social.tiktokCaption)}>
              <Copy size={12} /> Copy
            </button>
          </div>
          <textarea
            className="studio-textarea"
            rows={2}
            value={social.tiktokCaption}
            onChange={(e) => onSocialChange({ ...social, tiktokCaption: e.target.value })}
          />
        </div>

        <div className="studio-label">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>LinkedIn / X Post</span>
            <button type="button" className="btn btn-sm" onClick={() => copyField('LinkedIn post', social.linkedinPost)}>
              <Copy size={12} /> Copy
            </button>
          </div>
          <textarea
            className="studio-textarea"
            rows={3}
            value={social.linkedinPost}
            onChange={(e) => onSocialChange({ ...social, linkedinPost: e.target.value })}
          />
        </div>
      </section>
    </div>
  );
};
