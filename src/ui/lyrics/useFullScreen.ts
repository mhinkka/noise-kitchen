// The lyrics over the whole screen. The page itself goes full screen, so that menus and messages still show, and the view lies over the rest
// of it (styles/37-lyrics.css). Where a browser refuses that, as on iPhones or inside another page, it fills the window.
import { useEffect, useState } from 'react';

/** Whether the view fills the screen, and what switches it. */
export function useFullScreen(): [boolean, (on: boolean) => void] {
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    // The browser leaves by itself with Esc, and says so only afterwards
    const changed = () => { if (!document.fullscreenElement) setFull(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement | null)?.closest?.('.modmenu,[role=dialog]')) setFull(false); };
    document.addEventListener('fullscreenchange', changed);
    addEventListener('keydown', key);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      removeEventListener('keydown', key);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [full]);
  const change = (on: boolean) => {
    setFull(on);
    if (on) void document.documentElement.requestFullscreen?.().catch(() => { /* it fills the window then */ });
  };
  return [full, change];
}
