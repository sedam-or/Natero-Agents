import React, { useCallback, useEffect, useRef, useState } from 'react';
import { File as FileIcon, FileText, Film, Image as ImageIcon, Loader2, Music, Paperclip, Send, X } from 'lucide-react';
import type { AttachedFile } from '../types';
import { deriveReadable } from '../files/derive';

interface Pending {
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

/** Write to an agent, with files: a button, drag and drop, or paste. */
export function MessageComposer({
  roomId,
  workspaceRoot,
  agent,
  placeholder,
  onNotify,
}: {
  roomId: string;
  workspaceRoot: string;
  agent: { id: string; name: string } | null;
  placeholder: string;
  onNotify: (msg: string) => void;
}) {
  const [text, setText] = useState('');
  const [items, setItems] = useState<Pending[]>([]);
  const [over, setOver] = useState(false);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState('');
  const picker = useRef<HTMLInputElement>(null);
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

  const waiting = items.some((i) => i.state === 'saving' || i.state === 'reading');
  const ready = items.filter((i) => i.state === 'ready' && i.file);
  const canSend = Boolean(agent) && !waiting && !sending && (text.trim() !== '' || ready.length > 0);

  const send = async () => {
    if (!canSend || !agent) return;
    setSending(true);
    setStatus(`Sending to ${agent.name}…`);
    const res = await window.nateroAPI.sendAgentMessage({ roomId, agentId: agent.id, text: text.trim(), fileIds: ready.map((i) => i.file!.id) });
    setSending(false);
    if (!res.ok) return setStatus(res.error || 'The message was not sent. Your text and files are still here.');
    setText('');
    setItems([]);
    setStatus(`Sent to ${agent.name}.`);
  };

  return (
    <form
      className={`msgbox ${over ? 'msgbox--over' : ''}`}
      aria-label={agent ? `Message to ${agent.name}` : 'Message'}
      onSubmit={(e) => (e.preventDefault(), void send())}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setOver(false);
        void attach([...e.dataTransfer.files]);
      }}
    >
      {over && <div className="msgbox__drop">Drop the files here</div>}
      {items.length > 0 && (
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
      )}
      <textarea
        value={text}
        rows={2}
        disabled={!agent}
        aria-label={agent ? `Message to ${agent.name}` : 'Message'}
        placeholder={agent ? placeholder : 'Add a lead agent first'}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          const files = [...e.clipboardData.files];
          if (files.length === 0) return;
          e.preventDefault();
          void attach(files);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void send();
          }
        }}
      />
      <div className="msgbox__bar">
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            void attach([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />
        <button type="button" className="btn btn-ghost" disabled={!agent} onClick={() => picker.current?.click()}>
          <Paperclip size={16} /> Attach files
        </button>
        <span className="msgbox__status" role="status">
          {status || (waiting ? 'You can send when the files are ready.' : 'You can also drop or paste files.')}
        </span>
        <button type="submit" className="btn btn-primary" disabled={!canSend}>
          <Send size={16} /> {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </form>
  );
}
