import React, { useCallback, useEffect, useRef, useState } from 'react';
import { File as FileIcon, FileText, Film, Image as ImageIcon, Loader2, Music, X } from 'lucide-react';
import type { AttachedFile } from '../types';
import { deriveReadable } from './derive';

export interface Pending {
  key: string;
  name: string;
  state: 'saving' | 'reading' | 'ready' | 'failed';
  file?: AttachedFile;
  error?: string;
  thumb?: string;
}

const ICONS: Record<string, typeof FileIcon> = { image: ImageIcon, video: Film, audio: Music, pdf: FileText, document: FileText, text: FileText };
const MAX_FILES = 12;

function bytes(n: number): string {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Files on their way to agents: copied into the project, then made readable. */
export function useAttachments(roomId: string, workspaceRoot: string, onNotify: (msg: string) => void) {
  const [items, setItems] = useState<Pending[]>([]);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const patch = (key: string, value: Partial<Pending>) => setItems((prev) => prev.map((p) => (p.key === key ? { ...p, ...value } : p)));

  const attach = useCallback(
    async (list: File[]) => {
      const room = MAX_FILES - items.length;
      if (list.length > room) onNotify(`At most ${MAX_FILES} files per message. The first ${Math.max(0, room)} were added.`);
      await Promise.all(
        list.slice(0, Math.max(0, room)).map(async (file) => {
          const key = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
          let thumb: string | undefined;
          if (file.type.startsWith('image/')) {
            thumb = URL.createObjectURL(file);
            urls.current.push(thumb);
          }
          setItems((prev) => [...prev, { key, name: file.name || 'Pasted picture', state: 'saving', thumb }]);
          try {
            const res = await window.nateroAPI.files.add(roomId, file);
            if (!res.ok || !res.file) return patch(key, { state: 'failed', error: res.error || 'This file could not be added.' });
            patch(key, { state: 'reading', file: res.file, name: res.file.name });
            patch(key, { state: 'ready', file: await deriveReadable(roomId, workspaceRoot, res.file) });
          } catch (err) {
            patch(key, { state: 'failed', error: (err as Error).message });
          }
        })
      );
    },
    [items.length, roomId, workspaceRoot, onNotify]
  );

  const remove = (item: Pending) => {
    setItems((prev) => prev.filter((p) => p.key !== item.key));
    if (item.file) void window.nateroAPI.files.remove({ roomId, id: item.file.id });
  };

  /** Shows files that were attached earlier. */
  const restore = (files: AttachedFile[]) =>
    setItems((prev) => [...files.filter((f) => !prev.some((p) => p.file?.id === f.id)).map((file) => ({ key: file.id, name: file.name, state: 'ready' as const, file })), ...prev]);

  return {
    items,
    attach,
    remove,
    restore,
    clear: () => setItems([]),
    waiting: items.some((i) => i.state === 'saving' || i.state === 'reading'),
    ready: items.filter((i) => i.state === 'ready' && i.file),
  };
}

export function AttachmentList({ items, remove }: { items: Pending[]; remove: (item: Pending) => void }) {
  if (items.length === 0) return null;
  return (
    <ul className="msgbox__files" aria-label="Attached files">
      {items.map((item) => {
        const Icon = ICONS[item.file?.kind ?? ''] ?? FileIcon;
        return (
          <li key={item.key} className={item.state === 'failed' ? 'failed' : ''}>
            {item.thumb ? <img src={item.thumb} alt="" /> : <Icon size={20} aria-hidden />}
            <div>
              <strong title={item.name}>{item.name}</strong>
              <span role="status">
                {item.state === 'saving' && 'Copying…'}
                {item.state === 'reading' && 'Making it readable for agents…'}
                {item.state === 'failed' && item.error}
                {item.state === 'ready' && item.file && (item.file.note || `${bytes(item.file.sizeBytes)}${item.file.pageImages.length ? ` · ${item.file.pageImages.length} pictures` : ''}`)}
              </span>
            </div>
            {(item.state === 'saving' || item.state === 'reading') && <Loader2 size={16} className="spin" aria-hidden />}
            <button type="button" className="icon-btn" aria-label={`Remove ${item.name}`} onClick={() => remove(item)}>
              <X size={16} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
