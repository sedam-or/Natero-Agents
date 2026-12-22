import React, { useEffect, useRef, useState } from 'react';

interface ActiveTooltip {
  title: string;
  desc: string;
  shortcut: string;
  x: number;
  y: number;
  placement: 'bottom' | 'top';
}

const TOOLTIP_DELAY_MS = 500;

function parseTip(el: HTMLElement): { title: string; desc: string; shortcut: string } | null {
  const raw = el.getAttribute('data-tip') || el.getAttribute('data-orig-title') || el.getAttribute('title');
  if (!raw || !raw.trim()) return null;
  if (el.hasAttribute('title')) {
    el.setAttribute('data-orig-title', raw);
    el.removeAttribute('title');
  }
  const parts = raw.split('|').map((p) => p.trim());
  if (parts.length === 1) {
    return { title: parts[0], desc: '', shortcut: '' };
  }
  return {
    title: parts[0] || '',
    desc: parts[1] || '',
    shortcut: parts[2] || '',
  };
}

function findTipTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof HTMLElement)) return null;
  return node.closest<HTMLElement>('[data-tip], [data-orig-title], [title]');
}

/**
 * Global 500 ms Hover / Keyboard Focus Tooltip Engine (WCAG 1.4.13 compliant).
 * Automatically upgrades any element with `data-tip="Title|Description|Shortcut"` or `title`.
 */
export const TooltipProvider: React.FC = () => {
  const [tip, setTip] = useState<ActiveTooltip | null>(null);
  const timerRef = useRef<number | null>(null);
  const targetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const clearPending = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const showFor = (el: HTMLElement) => {
      const parsed = parseTip(el);
      if (!parsed || (!parsed.title && !parsed.desc)) return;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const centerX = Math.max(130, Math.min(vw - 130, rect.left + rect.width / 2));
      const spaceBelow = vh - rect.bottom;
      const placement: 'bottom' | 'top' = spaceBelow < 92 && rect.top > 92 ? 'top' : 'bottom';
      const y = placement === 'bottom' ? rect.bottom + 8 : rect.top - 8;

      setTip({
        ...parsed,
        x: centerX,
        y,
        placement,
      });
    };

    const scheduleShow = (el: HTMLElement) => {
      clearPending();
      targetRef.current = el;
      // Strip native browser title immediately so native tooltip never races our 500ms tooltip
      if (el.hasAttribute('title')) {
        const t = el.getAttribute('title') || '';
        el.setAttribute('data-orig-title', t);
        el.removeAttribute('title');
      }
      timerRef.current = window.setTimeout(() => {
        if (targetRef.current === el && document.contains(el)) {
          showFor(el);
        }
      }, TOOLTIP_DELAY_MS);
    };

    const hide = () => {
      clearPending();
      targetRef.current = null;
      setTip(null);
    };

    const onPointerOver = (ev: PointerEvent) => {
      const el = findTipTarget(ev.target);
      if (!el) return;
      if (el === targetRef.current) return;
      scheduleShow(el);
    };

    const onPointerOut = (ev: PointerEvent) => {
      if (!targetRef.current) return;
      const next = ev.relatedTarget instanceof Node ? ev.relatedTarget : null;
      if (next && targetRef.current.contains(next)) return;
      hide();
    };

    const onFocusIn = (ev: FocusEvent) => {
      const el = findTipTarget(ev.target);
      if (!el) return;
      scheduleShow(el);
    };

    const onFocusOut = () => hide();

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') hide();
    };

    const onScrollOrClick = () => hide();

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('mousedown', onScrollOrClick, true);
    window.addEventListener('scroll', onScrollOrClick, true);

    return () => {
      clearPending();
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('mousedown', onScrollOrClick, true);
      window.removeEventListener('scroll', onScrollOrClick, true);
    };
  }, []);

  if (!tip) return null;

  return (
    <div
      className={`natero-tooltip ${tip.placement}`}
      role="tooltip"
      style={{
        left: `${tip.x}px`,
        top: `${tip.y}px`,
      }}
    >
      <div className="natero-tooltip-head">
        <strong>{tip.title}</strong>
        {tip.shortcut && <span className="natero-tooltip-kbd">{tip.shortcut}</span>}
      </div>
      {tip.desc && <div className="natero-tooltip-desc">{tip.desc}</div>}
    </div>
  );
};
