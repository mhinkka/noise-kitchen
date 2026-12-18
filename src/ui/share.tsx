// The Share dialog: makes a link that opens the current rack, copies it, and shows it to copy by hand.
import { useEffect, useRef, useState } from 'react';
import { isBuiltin } from '../audio/samples';
import { shareUrl } from '../core/shareLink';
import type { Patch } from '../core/types';

/** The Share link dialog for the rack `patch` named `name`. */
export function ShareDialog({ name, patch, onClose }: { name: string; patch: Patch; onClose(): void }) {
  const [url, setUrl] = useState('');
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const box = useRef<HTMLInputElement>(null);
  // Uploaded samples are too big for a link: the person opening it gets the SAMPLER without its sound
  const ownSamples = patch.modules.some(m => m.sample && !isBuiltin(m.sample));
  // Inside an iframe (such as a hosted preview) the page's own address may not open for anyone else
  const framed = window.self !== window.top;

  useEffect(() => {
    let live = true;
    shareUrl(patch, name).then(async u => {
      if (!live) return;
      setUrl(u);
      requestAnimationFrame(() => box.current?.select());
      try { await navigator.clipboard.writeText(u); if (live) setNote({ t: 'Link copied to the clipboard.' }); }
      catch { if (live) setNote({ t: 'Copying was blocked: select the link and copy it yourself.', bad: true }); }
    });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => { live = false; removeEventListener('keydown', esc); };
  }, [patch, name, onClose]);

  const copy = async () => {
    box.current?.select();
    try { await navigator.clipboard.writeText(url); setNote({ t: 'Link copied to the clipboard.' }); }
    catch { setNote({ t: 'Copying was blocked: select the link and copy it yourself.', bad: true }); }
  };

  return (
    <div className="overlay" onPointerDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lib small" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <header>
          <h2 id="share-title">Share “{name}”</h2>
          <button className="close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <section className="lib-one">
          <p className="empty">Anyone who opens this link gets this rack, with its modules, cables and knob settings. The rack travels inside the link itself, so nothing is uploaded anywhere. The built-in samples come along, but samples you loaded into SAMPLER yourself do not: they are too big for a link.</p>
          <div className="sharerow">
            <input ref={box} readOnly value={url || 'Making the link…'} aria-label="Share link" onFocus={e => e.currentTarget.select()} />
            <button className="primary" disabled={!url} onClick={copy}>Copy</button>
          </div>
          {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
          {url && <p className="empty">{url.length.toLocaleString()} characters.</p>}
          {framed && <p className="note">This page is shown inside another site, so the link points at the page itself, which other people may not be able to open. Links made from the standalone page (such as the GitHub Pages copy) always work.</p>}
          {ownSamples && <p className="note bad">Samples you loaded yourself are not in the link, so SAMPLER modules that use one will be silent for others. To share those, use Export file under Save as, import, export.</p>}
        </section>
      </div>
    </div>
  );
}
