import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { EpisodeTemplate } from '../api';

function useLightDismissFallback(dialogRef: React.RefObject<HTMLDialogElement | null>, enabled: boolean) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !enabled) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
    };

    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [dialogRef, enabled]);
}

interface NewEpisodeDialogProps {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: { slug: string; title: string; template: EpisodeTemplate }) => Promise<void>;
}

export const NewEpisodeDialog: React.FC<NewEpisodeDialogProps> = ({ open, onClose, onCreate }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [template, setTemplate] = useState<EpisodeTemplate>('explainer');
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useLightDismissFallback(dialogRef, true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setTitle('');
      setSlug('');
      setSlugTouched(false);
      setTemplate('explainer');
      setSubmitted(false);
      setErrorMsg('');
      setBusy(false);
      dialog.showModal();
      titleInputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const slugValid = /^[a-z0-9][a-z0-9-_]{0,63}$/i.test(slug.trim());

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!slugTouched) {
      setSlug(
        val
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setErrorMsg('');

    if (!title.trim() || !slugValid) {
      return;
    }

    setBusy(true);
    try {
      await onCreate({ slug: slug.trim().toLowerCase(), title: title.trim(), template });
      dialogRef.current?.close('create');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create episode.');
    } finally {
      setBusy(false);
    }
  };

  const showTitleErr = submitted && !title.trim();
  const showSlugErr = (submitted || slugTouched) && !slugValid;

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby="new-ep-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 16px',
          borderBottom: '1px solid var(--studio-border)',
        }}
      >
        <h1 id="new-ep-dialog-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
          New Short Episode
        </h1>
        <button
          type="button"
          className="btn btn-sm"
          aria-label="Close dialog"
          onClick={() => dialogRef.current?.close('cancel')}
        >
          <X size={14} />
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="studio-label">
          <span>Episode Title</span>
          <input
            ref={titleInputRef}
            type="text"
            className="studio-input"
            autoFocus
            required
            placeholder="e.g., Why Async Await Blocks"
            value={title}
            aria-invalid={showTitleErr || undefined}
            onChange={(e) => handleTitleChange(e.target.value)}
          />
          {showTitleErr ? (
            <span style={{ color: '#fca5a5', fontSize: 12 }}>Enter a title for this Short.</span>
          ) : null}
        </label>

        <label className="studio-label">
          <span>Folder Slug</span>
          <input
            type="text"
            className="studio-input font-mono"
            required
            placeholder="e.g., async-await-tip"
            value={slug}
            aria-invalid={showSlugErr || undefined}
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(e.target.value.toLowerCase());
            }}
          />
          {showSlugErr ? (
            <span style={{ color: '#fca5a5', fontSize: 12 }}>
              Use letters, numbers, hyphens, or underscores starting with a letter/digit.
            </span>
          ) : null}
        </label>

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 12, fontWeight: 500, color: 'var(--studio-muted)', marginBottom: 6 }}>
            Template
          </legend>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label
              style={{
                padding: 10,
                borderRadius: 8,
                border: `1px solid ${template === 'explainer' ? 'var(--studio-primary)' : 'var(--studio-border)'}`,
                background: 'var(--studio-bg)',
                cursor: 'pointer',
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start',
              }}
            >
              <input
                type="radio"
                name="ep-template"
                checked={template === 'explainer'}
                onChange={() => setTemplate('explainer')}
                style={{ marginTop: 3, accentColor: 'var(--studio-primary)' }}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>ExplainerShort</div>
                <div style={{ fontSize: 12, color: 'var(--studio-muted)' }}>Code, bullets, tutorials</div>
              </div>
            </label>

            <label
              style={{
                padding: 10,
                borderRadius: 8,
                border: `1px solid ${template === 'faceless' ? 'var(--studio-primary)' : 'var(--studio-border)'}`,
                background: 'var(--studio-bg)',
                cursor: 'pointer',
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start',
              }}
            >
              <input
                type="radio"
                name="ep-template"
                checked={template === 'faceless'}
                onChange={() => setTemplate('faceless')}
                style={{ marginTop: 3, accentColor: 'var(--studio-primary)' }}
              />
              <div>
                <div style={{ fontWeight: 700, fontSize: 13 }}>FacelessShort</div>
                <div style={{ fontSize: 12, color: 'var(--studio-muted)' }}>B-roll, Ken Burns, cards</div>
              </div>
            </label>
          </div>
        </fieldset>

        {errorMsg ? (
          <div style={{ color: '#fca5a5', fontSize: 12 }} role="alert">
            {errorMsg}
          </div>
        ) : null}

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            paddingTop: 10,
            borderTop: '1px solid var(--studio-border-soft)',
          }}
        >
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => dialogRef.current?.close('cancel')}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Creating...' : 'Create Episode'}
          </button>
        </div>
      </form>
    </dialog>
  );
};

interface DeleteEpisodeDialogProps {
  slug: string | null;
  title: string;
  onCancel: () => void;
  onConfirm: (slug: string) => Promise<void>;
}

export const DeleteEpisodeDialog: React.FC<DeleteEpisodeDialogProps> = ({
  slug,
  title,
  onCancel,
  onConfirm,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (slug && !dialog.open) {
      setBusy(false);
      dialog.showModal();
      cancelBtnRef.current?.focus();
    } else if (!slug && dialog.open) {
      dialog.close();
    }
  }, [slug]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onCancel();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onCancel]);

  const handleDelete = async () => {
    if (!slug) return;
    setBusy(true);
    try {
      await onConfirm(slug);
      dialogRef.current?.close('delete');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby="delete-ep-title"
    >
      <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 id="delete-ep-title" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
          Delete &ldquo;{title || slug}&rdquo;?
        </h1>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--studio-muted)' }}>
          This permanently removes <code className="font-mono">public/episodes/{slug}/</code> and any rendered{' '}
          <code className="font-mono">out/{slug}.mp4</code> file. This cannot be undone.
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 8 }}>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={handleDelete}
          >
            {busy ? 'Deleting...' : 'Delete Episode'}
          </button>
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn"
            autoFocus
            disabled={busy}
            onClick={() => dialogRef.current?.close('cancel')}
          >
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
};
