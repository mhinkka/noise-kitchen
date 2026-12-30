// Dropping an audio file on something: what takes it is marked with data-drop while a file is over it.

/** The handlers that let an element take a file. onFile: gets the first one dropped. */
export function fileDrop(onFile: (file: File) => void) {
  const mark = (e: React.DragEvent, on: boolean) => { (e.currentTarget as HTMLElement).toggleAttribute('data-drop', on); };
  return {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); mark(e, true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) mark(e, false); },
    onDrop: (e: React.DragEvent) => {
      mark(e, false);
      const file = e.dataTransfer.files[0];
      if (!file) return;
      e.preventDefault();
      e.stopPropagation();
      onFile(file);
    },
  };
}
