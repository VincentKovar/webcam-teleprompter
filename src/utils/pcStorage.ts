export interface PcSaveHandle {
  kind: 'file' | 'directory';
  handle: FileSystemFileHandle | FileSystemDirectoryHandle;
  label: string;
}

interface PickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle>;
  showDirectoryPicker?: (options?: {
    mode?: 'read' | 'readwrite';
  }) => Promise<FileSystemDirectoryHandle>;
}

export async function pickPcSaveTarget(suggestedName: string): Promise<{
  target: PcSaveHandle | null;
  fallbackNotice?: string;
}> {
  const win = window as PickerWindow;

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description: 'Video recording',
            accept: { 'video/webm': ['.webm'], 'video/mp4': ['.mp4'] },
          },
        ],
      });
      return {
        target: { kind: 'file', handle, label: handle.name },
      };
    } catch (err) {
      const error = err as DOMException;
      if (error?.name === 'AbortError') {
        return { target: null };
      }
      // SecurityError in cross-origin iframes falls through to directory picker or download fallback
    }
  }

  if (typeof win.showDirectoryPicker === 'function') {
    try {
      const dirHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
      return {
        target: { kind: 'directory', handle: dirHandle, label: `Folder: ${dirHandle.name}` },
      };
    } catch (err) {
      const error = err as DOMException;
      if (error?.name === 'AbortError') {
        return { target: null };
      }
    }
  }

  return {
    target: null,
    fallbackNotice:
      'Direct folder picker is restricted in this browser frame; finished recordings will download automatically to your PC Downloads folder.',
  };
}

export async function saveRecordingToPc(
  blob: Blob,
  fileName: string,
  target: PcSaveHandle | null
): Promise<{ savedName: string; downloadUrl?: string }> {
  if (target) {
    try {
      let fileHandle: FileSystemFileHandle;
      if (target.kind === 'file') {
        fileHandle = target.handle as FileSystemFileHandle;
      } else {
        const dirHandle = target.handle as FileSystemDirectoryHandle;
        fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
      }
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      return { savedName: fileHandle.name };
    } catch {
      // Fall back to standard download if handle permission expired
    }
  }

  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return { savedName: fileName, downloadUrl };
}
