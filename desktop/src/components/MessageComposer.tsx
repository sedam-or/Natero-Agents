import { useRef, useState } from 'react';
import { Paperclip, Send, X } from 'lucide-react';
import { en } from '../text/en';
import { AttachmentList, useAttachments } from '../files/attachments';

/** Unsent text per project, so it is still there after a visit elsewhere. */
const drafts = new Map<string, string>();

/** Write to an agent, with files: a button, drag and drop, or paste. */
export function MessageComposer({
  roomId,
  workspaceRoot,
  agent,
  placeholder,
  onNotify,
  about,
  onClearAbout,
}: {
  roomId: string;
  workspaceRoot: string;
  agent: { id: string; name: string } | null;
  placeholder: string;
  onNotify: (msg: string) => void;
  /** A ticket or page the message is about. It goes along with the text until removed. */
  about?: string | null;
  onClearAbout?: () => void;
}) {
  const [text, setDraft] = useState(() => drafts.get(roomId) ?? '');
  const setText = (value: string) => {
    drafts.set(roomId, value);
    setDraft(value);
  };
  const { items, attach, remove, clear, waiting, ready } = useAttachments(roomId, workspaceRoot, onNotify);
  const [over, setOver] = useState(false);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState('');
  const picker = useRef<HTMLInputElement>(null);

  const canSend = Boolean(agent) && !waiting && !sending && (text.trim() !== '' || ready.length > 0);

  const send = async () => {
    if (!canSend || !agent) return;
    setSending(true);
    setStatus(`Sending to ${agent.name}…`);
    const res = await window.nateroAPI.sendAgentMessage({ roomId, agentId: agent.id, text: about && text.trim() ? `About ${about}: ${text.trim()}` : text.trim(), fileIds: ready.map((i) => i.file!.id) });
    setSending(false);
    if (!res.ok) return setStatus(res.error || 'The message was not sent. Your text and files are still here.');
    setText('');
    clear();
    onClearAbout?.();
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
      {about && (
        <div className="msgbox__about">
          {en.ticket.aboutChip(about)}
          <button type="button" className="icon-btn" aria-label={en.ticket.removeAbout} onClick={onClearAbout}>
            <X size={13} aria-hidden={true} />
          </button>
        </div>
      )}
      <AttachmentList items={items} remove={remove} />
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
