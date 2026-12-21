// The Share dialogs: make a link that opens the current rack, or the whole song, copy it, and show it to copy by hand.
import { useCallback, useEffect, useRef, useState } from 'react';
import { LONG_LINK, shareUrl, songUrl } from '../core/shareLink';
import type { Song } from '../core/song';
import { songName } from '../core/songShare';
import type { Patch } from '../core/types';
import { songTakes } from '../core/audioClips';
import { loadedSamples } from './fileSamples';

/** The Share link dialog for the rack `patch` named `name`. */
export function ShareDialog({ name, patch, onClose }: { name: string; patch: Patch; onClose(): void }) {
  const makeUrl = useCallback(() => shareUrl(patch, name), [patch, name]);
  return <LinkDialog name={name} makeUrl={makeUrl} ownSamples={loadedSamples([patch]).length > 0} exportIn="Instrument properties" onClose={onClose}
    about="Anyone who opens this link gets this rack, with its modules, cables and knob settings. The rack" />;
}

/** The Share link dialog for a song. */
export function ShareSongDialog({ song, onClose }: { song: Song; onClose(): void }) {
  const makeUrl = useCallback(() => songUrl(song), [song]);
  return <LinkDialog name={songName(song)} makeUrl={makeUrl} ownSamples={loadedSamples(song.tracks.map(t => t.instrument)).length > 0} takes={songTakes(song).length > 0} exportIn="Song properties" onClose={onClose}
    about="Anyone who opens this link gets this song, with its tracks, instruments and notes. The song" />;
}

/**
 * What both dialogs show. about: the first sentences, up to the one that says where the data travels; ownSamples:
 * the link leaves out samples the person loaded; exportIn: the dialog that makes a file instead.
 */
function LinkDialog({ name, makeUrl, about, ownSamples, takes = false, exportIn, onClose }: {
  name: string; makeUrl(): Promise<string>; about: string; ownSamples: boolean; exportIn: string; onClose(): void;
  /** Whether the song has recordings, which a link cannot hold. */
  takes?: boolean;
}) {
  const [url, setUrl] = useState('');
  const [note, setNote] = useState<{ t: string; bad?: boolean } | null>(null);
  const box = useRef<HTMLInputElement>(null);
  // Inside an iframe (such as a hosted preview) the page's own address may not open for anyone else
  const framed = window.self !== window.top;

  useEffect(() => {
    let live = true;
    makeUrl().then(async u => {
      if (!live) return;
      setUrl(u);
      requestAnimationFrame(() => box.current?.select());
      try { await navigator.clipboard.writeText(u); if (live) setNote({ t: 'Link copied to the clipboard.' }); }
      catch { if (live) setNote({ t: 'Copying was blocked: select the link and copy it yourself.', bad: true }); }
    });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', esc);
    return () => { live = false; removeEventListener('keydown', esc); };
  }, [makeUrl, onClose]);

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
          <p className="empty">{about} travels inside the link itself, so nothing is uploaded anywhere. The built-in samples come along, but samples you loaded into SAMPLER yourself do not: they are too big for a link.</p>
          <div className="sharerow">
            <input ref={box} readOnly value={url || 'Making the link…'} aria-label="Share link" onFocus={e => e.currentTarget.select()} />
            <button className="primary" disabled={!url} onClick={copy}>Copy</button>
          </div>
          {note && <p className={'note' + (note.bad ? ' bad' : '')} role="status">{note.t}</p>}
          {url && <p className="empty">{url.length.toLocaleString()} characters.</p>}
          {url.length > LONG_LINK && <p className="note bad">This is a long link, and some chat and mail programs cut long links short. If it does not open, use Export file in {exportIn} and send the file.</p>}
          {framed && <p className="note">This page is shown inside another site, so the link points at the page itself, which other people may not be able to open. Links made from the standalone page (such as the GitHub Pages copy) always work.</p>}
          {takes && <p className="note bad">Recordings on tracks are not in the link, so those clips will be silent for others. To share them, use Export file in {exportIn}.</p>}
          {ownSamples && <p className="note bad">Samples you loaded yourself are not in the link, so SAMPLER modules that use one will be silent for others. To share those, use Export file in {exportIn}.</p>}
        </section>
      </div>
    </div>
  );
}
