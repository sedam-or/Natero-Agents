import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Maximize2, MessageSquarePlus, PanelLeft, Search, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { openPdf, pageText, pdfError, TextLayer, type PDFDocumentProxy } from '../files/pdf';

export interface PageComment {
  page: number;
  quote: string;
  note: string;
}

const GAP = 24;

/** One page: drawn when it comes near the screen, with real text on top for selecting and searching. */
function Page({ doc, number, width, ratio, query, near, onHeight }: { doc: PDFDocumentProxy; number: number; width: number; ratio: number; query: string; near: boolean; onHeight: (n: number, ratio: number) => void }) {
  const holder = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [drawn, setDrawn] = useState(0);

  useEffect(() => {
    if (!near || !holder.current || !layer.current) return;
    let stopped = false;
    let cancel = () => {};
    void (async () => {
      const page = await doc.getPage(number);
      if (stopped) return;
      const base = page.getViewport({ scale: 1 });
      onHeight(number, base.height / base.width);
      const viewport = page.getViewport({ scale: width / base.width });
      const density = Math.min(window.devicePixelRatio || 1, 2) * (width < 900 ? 1.5 : 1);
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * density);
      canvas.height = Math.floor(viewport.height * density);
      const task = page.render({ canvas, viewport, transform: [density, 0, 0, density, 0, 0] });
      cancel = () => task.cancel();
      await task.promise;
      if (stopped || !holder.current || !layer.current) return;
      holder.current.replaceChildren(canvas);
      layer.current.replaceChildren();
      layer.current.style.setProperty('--total-scale-factor', String(viewport.scale));
      const text = new TextLayer({ textContentSource: page.streamTextContent(), container: layer.current, viewport });
      await text.render();
      if (!stopped) setDrawn((n) => n + 1);
    })().catch((err) => {
      if (!stopped && (err as Error).name !== 'RenderingCancelledException') console.warn(`[Natero] Page ${number}: ${(err as Error).message}`);
    });
    return () => {
      stopped = true;
      cancel();
    };
  }, [doc, number, width, near, onHeight]);

  useEffect(() => {
    const spans = layer.current?.querySelectorAll<HTMLElement>('span[role="presentation"]') ?? [];
    const q = query.toLowerCase();
    spans.forEach((s) => s.classList.toggle('pdf-hit', q.length > 1 && (s.textContent ?? '').toLowerCase().includes(q)));
  }, [query, drawn]);

  return (
    <div className="pdf-page" data-page={number} style={{ width, height: width * ratio }} role="region" aria-label={`Page ${number}`}>
      <div ref={holder} className="pdf-page__canvas" aria-hidden />
      <div ref={layer} className="textLayer" />
    </div>
  );
}

function Thumb({ doc, number, active, onOpen }: { doc: PDFDocumentProxy; number: number; active: boolean; onOpen: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = button.current!;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      void doc.getPage(number).then((page) => {
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 220 / base.width });
        if (!canvas.current) return;
        canvas.current.width = viewport.width;
        canvas.current.height = viewport.height;
        return page.render({ canvas: canvas.current, viewport }).promise;
      }).catch(() => {});
    }, { rootMargin: '300px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [doc, number]);
  useEffect(() => {
    if (active) button.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  return (
    <button ref={button} type="button" className={`pdf-thumb ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} onClick={onOpen}>
      <canvas ref={canvas} aria-hidden />
      <span>Page {number}</span>
    </button>
  );
}

export function PdfReader({ url, name, onSend }: { url: string; name: string; onSend?: (comments: PageComment[]) => Promise<{ ok: boolean; error?: string }> }) {
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [room, setRoom] = useState(800);
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const [firstRatio, setFirstRatio] = useState(1.414);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<number[]>([]);
  const [hitAt, setHitAt] = useState(0);
  const [showPages, setShowPages] = useState(true);
  const [showNotes, setShowNotes] = useState(false);
  const [notes, setNotes] = useState<PageComment[]>([]);
  const [draft, setDraft] = useState('');
  const [quote, setQuote] = useState('');
  const [sent, setSent] = useState('');
  const texts = useRef(new Map<number, string>());

  useEffect(() => {
    let current: PDFDocumentProxy | null = null;
    let stopped = false;
    setDoc(null);
    setError('');
    setPage(1);
    setRatios({});
    setNotes([]);
    texts.current.clear();
    openPdf(url).then(
      async (d) => {
        if (stopped) return void d.loadingTask.destroy();
        current = d;
        const v = (await d.getPage(1)).getViewport({ scale: 1 });
        setFirstRatio(v.height / v.width);
        setDoc(d);
      },
      (err) => !stopped && setError(pdfError(err))
    );
    return () => {
      stopped = true;
      void current?.loadingTask.destroy();
    };
  }, [url]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setRoom(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, [doc, showPages, showNotes]);

  const width = Math.max(160, Math.min(room - 48, 980) * zoom);
  const heightOf = useCallback((n: number) => width * (ratios[n] ?? firstRatio), [width, ratios, firstRatio]);
  const onHeight = useCallback((n: number, ratio: number) => setRatios((prev) => (prev[n] === ratio ? prev : { ...prev, [n]: ratio })), []);

  const go = useCallback(
    (n: number) => {
      const target = Math.max(1, Math.min(doc?.numPages ?? 1, n));
      let top = 0;
      for (let i = 1; i < target; i += 1) top += heightOf(i) + GAP;
      scroller.current?.scrollTo({ top, behavior: 'auto' });
      setPage(target);
    },
    [doc, heightOf]
  );

  const onScroll = () => {
    const el = scroller.current;
    if (!el || !doc) return;
    let top = 0;
    for (let n = 1; n <= doc.numPages; n += 1) {
      top += heightOf(n) + GAP;
      if (top > el.scrollTop + el.clientHeight * 0.4) return setPage(n);
    }
  };

  // Search every page, also those that were not drawn yet.
  useEffect(() => {
    const q = query.trim().toLowerCase();
    if (!doc || q.length < 2) return setHits([]);
    let stopped = false;
    const timer = window.setTimeout(async () => {
      const found: number[] = [];
      for (let n = 1; n <= doc.numPages && !stopped; n += 1) {
        if (!texts.current.has(n)) texts.current.set(n, (await pageText(doc, n)).toLowerCase());
        if (texts.current.get(n)!.includes(q)) found.push(n);
      }
      if (stopped) return;
      setHits(found);
      setHitAt(0);
      if (found.length) go(found[0]);
    }, 250);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
    // A new width must not restart the search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, doc]);

  const step = (by: number) => {
    if (!hits.length) return;
    const next = (hitAt + by + hits.length) % hits.length;
    setHitAt(next);
    go(hits[next]);
  };

  const comment = () => {
    const picked = window.getSelection()?.toString().replace(/\s+/g, ' ').trim() ?? '';
    setQuote(picked.slice(0, 300));
    // Room for the page comes first in a small window.
    if ((root.current?.clientWidth ?? 0) < 1000) setShowPages(false);
    setShowNotes(true);
  };

  const pages = useMemo(() => (doc ? Array.from({ length: doc.numPages }, (_, i) => i + 1) : []), [doc]);
  if (error) return <div className="preview-error-card" role="alert">{error}</div>;

  return (
    <div
      ref={root}
      className="pdf"
      tabIndex={-1}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).matches('input, textarea')) return;
        if (e.key === 'PageDown' || e.key === 'ArrowRight') (e.preventDefault(), go(page + 1));
        else if (e.key === 'PageUp' || e.key === 'ArrowLeft') (e.preventDefault(), go(page - 1));
        else if (e.key === 'Home') (e.preventDefault(), go(1));
        else if (e.key === 'End') (e.preventDefault(), go(pages.length));
        else if ((e.ctrlKey || e.metaKey) && e.key === 'f') (e.preventDefault(), root.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus());
      }}
    >
      <div className="pdf__bar" role="toolbar" aria-label="PDF tools">
        <button type="button" className={`icon-btn ${showPages ? 'active' : ''}`} aria-pressed={showPages} aria-label="Page list" onClick={() => setShowPages((v) => !v)}>
          <PanelLeft size={18} />
        </button>
        <label className="pdf__page">
          <span>Page</span>
          <input className="input" inputMode="numeric" value={page} aria-label={`Page, of ${pages.length}`} onChange={(e) => Number(e.target.value) > 0 && go(Number(e.target.value))} />
          <span>of {pages.length || '…'}</span>
        </label>
        <button type="button" className="icon-btn" aria-label="Smaller" onClick={() => setZoom((z) => Math.max(0.5, z / 1.2))}><ZoomOut size={18} /></button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setZoom(1)}>{Math.abs(zoom - 1) < 0.01 ? 'Fits the width' : `${Math.round(zoom * 100)}%`}</button>
        <button type="button" className="icon-btn" aria-label="Larger" onClick={() => setZoom((z) => Math.min(4, z * 1.2))}><ZoomIn size={18} /></button>
        <div className="pdf__search">
          <Search size={16} aria-hidden />
          <input type="search" className="input" placeholder="Find in this PDF" aria-label="Find in this PDF" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && step(e.shiftKey ? -1 : 1)} />
          {query.trim().length > 1 && <span role="status">{hits.length ? `${hitAt + 1} of ${hits.length} pages` : 'Not found'}</span>}
          <button type="button" className="icon-btn" aria-label="Previous page with this text" disabled={!hits.length} onClick={() => step(-1)}><ChevronUp size={16} /></button>
          <button type="button" className="icon-btn" aria-label="Next page with this text" disabled={!hits.length} onClick={() => step(1)}><ChevronDown size={16} /></button>
        </div>
        {onSend && (
          <button type="button" className="btn btn-secondary btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={comment}>
            <MessageSquarePlus size={16} /> Comment{notes.length ? ` (${notes.length})` : ''}
          </button>
        )}
        <button type="button" className="icon-btn" aria-label="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen())}><Maximize2 size={18} /></button>
      </div>
      <div className="pdf__body">
        {showPages && doc && (
          <nav className="pdf__thumbs" aria-label="Pages">
            {pages.map((n) => <Thumb key={n} doc={doc} number={n} active={n === page} onOpen={() => go(n)} />)}
          </nav>
        )}
        <div ref={scroller} className="pdf__pages" tabIndex={0} aria-label={name} onScroll={onScroll} style={{ rowGap: GAP }}>
          {!doc && <p className="pdf__loading" role="status">Opening {name}…</p>}
          {doc && pages.map((n) => <Page key={n} doc={doc} number={n} width={width} ratio={ratios[n] ?? firstRatio} query={query.trim()} near={Math.abs(n - page) <= 2} onHeight={onHeight} />)}
        </div>
        {showNotes && onSend && (
          <aside className="pdf__notes" aria-label="Comments">
            <h3>Comments</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                setNotes((prev) => [...prev, { page, quote, note: draft.trim() }].sort((a, b) => a.page - b.page));
                setDraft('');
                setQuote('');
                setSent('');
              }}
            >
              {quote && <blockquote>{quote}</blockquote>}
              <label>
                <span>About page {page}</span>
                <textarea className="textarea" autoFocus rows={3} placeholder="What should change here?" value={draft} onChange={(e) => setDraft(e.target.value)} />
              </label>
              <button type="submit" className="btn btn-secondary btn-sm" disabled={!draft.trim()}>Add comment</button>
            </form>
            <ul>
              {notes.map((n, i) => (
                <li key={i}>
                  <button type="button" className="pdf__goto" onClick={() => go(n.page)}>Page {n.page}</button>
                  {n.quote && <blockquote>{n.quote}</blockquote>}
                  <p>{n.note}</p>
                  <button type="button" className="icon-btn" aria-label={`Delete the comment on page ${n.page}`} onClick={() => setNotes((prev) => prev.filter((x) => x !== n))}><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
            {notes.length > 0 && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  const res = await onSend(notes);
                  if (res.ok) setNotes([]);
                  setSent(res.ok ? 'Sent as a revision request.' : res.error || 'Not sent. Your comments are still here.');
                }}
              >
                Send {notes.length === 1 ? 'this comment' : `all ${notes.length} comments`}
              </button>
            )}
            <p role="status">{sent}</p>
          </aside>
        )}
      </div>
    </div>
  );
}
