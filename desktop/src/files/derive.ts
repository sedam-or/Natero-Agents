import type { AttachedFile } from '../types';

const MAX_TEXT_PAGES = 300;
const MAX_PICTURE_PAGES = 12;
const VIDEO_FRAMES = 8;

type Picture = { bytes: Uint8Array; label: string };

async function toPicture(canvas: HTMLCanvasElement, label: string): Promise<Picture> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob) throw new Error('No picture could be made.');
  return { bytes: new Uint8Array(await blob.arrayBuffer()), label };
}

async function fromPdf(url: string) {
  const { openPdf, pageText } = await import('./pdf');
  const doc = await openPdf(url);
  try {
    const parts: string[] = [];
    const images: Picture[] = [];
    let found = 0;
    for (let n = 1; n <= Math.min(doc.numPages, MAX_TEXT_PAGES); n += 1) {
      const text = await pageText(doc, n);
      found += text.length;
      parts.push(`## Page ${n}\n\n${text || '[No text on this page]'}`);
      if (n > MAX_PICTURE_PAGES) continue;
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2, 1400 / Math.max(base.width, base.height)) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      images.push(await toPicture(canvas, `Page ${n}`));
    }
    const notes = [
      found === 0 ? 'This PDF is a scan without text. Read the page pictures.' : '',
      doc.numPages > MAX_PICTURE_PAGES ? `Pictures cover the first ${MAX_PICTURE_PAGES} of ${doc.numPages} pages.` : '',
      doc.numPages > MAX_TEXT_PAGES ? `Text covers the first ${MAX_TEXT_PAGES} pages.` : '',
    ];
    return { text: found ? parts.join('\n\n') : '', images, note: notes.filter(Boolean).join(' ') };
  } finally {
    await doc.loadingTask.destroy();
  }
}

const once = (el: HTMLElement, name: string) =>
  new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('The video did not load in time.')), 20_000);
    el.addEventListener(name, () => (window.clearTimeout(timer), resolve()), { once: true });
    el.addEventListener('error', () => (window.clearTimeout(timer), reject(new Error('This video format cannot be read here.'))), { once: true });
  });

async function fromVideo(url: string) {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  video.crossOrigin = 'anonymous';
  const ready = once(video, 'loadeddata');
  video.src = url;
  await ready;
  const images: Picture[] = [];
  const scale = Math.min(1, 1100 / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  for (let i = 0; i < VIDEO_FRAMES; i += 1) {
    const at = (video.duration * (i + 0.5)) / VIDEO_FRAMES;
    const seeked = once(video, 'seeked');
    video.currentTime = at;
    await seeked;
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
    images.push(await toPicture(canvas, `${at.toFixed(1)} s`));
  }
  const text = `Video, ${video.duration.toFixed(1)} seconds, ${video.videoWidth} x ${video.videoHeight} pixels.\nFrames at: ${images.map((i) => i.label).join(', ')}.\nThe sound was not transcribed.`;
  video.removeAttribute('src');
  video.load();
  return { text, images, note: 'Frames only. The sound was not transcribed.' };
}

/** Makes a version agents can read. If that fails the original still goes along, with the reason. */
export async function deriveReadable(roomId: string, workspaceRoot: string, file: AttachedFile): Promise<AttachedFile> {
  if (file.kind !== 'pdf' && file.kind !== 'video') return file;
  const api = window.nateroAPI.files;
  const opened = await api.open({ workspaceRoot, relPath: file.relPath });
  if (!opened.ok || !opened.url) return file;
  let made: { text: string; images: Picture[]; note: string };
  try {
    made = file.kind === 'pdf' ? await fromPdf(opened.url) : await fromVideo(opened.url);
  } catch (err) {
    made = { text: '', images: [], note: file.kind === 'pdf' ? (await import('./pdf')).pdfError(err) : (err as Error).message };
  }
  const saved = await api.saveDerived({ roomId, id: file.id, ...made });
  return saved.file ?? file;
}
