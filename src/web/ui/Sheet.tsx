import { type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

type SheetProps = {
  title: string;
  /** Hide the title visually but keep it for screen readers. */
  hideTitle?: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
};

/**
 * The drop-up used for everything that opens over the map. It slides up from the bottom on
 * phones and sits bottom-centre on wider screens. Escape, a tap outside, or dragging the
 * handle down closes it.
 */
const CLOSE_DISTANCE = 90;
const CLOSE_SPEED = 0.6; // px per ms, a quick flick
const LEAVE_MS = 200;
export function Sheet({ title, hideTitle = false, onClose, children, className }: SheetProps) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const drag = useRef<{ id: number; startY: number; lastY: number; lastT: number; speed: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [phase, setPhase] = useState<"idle" | "dragging" | "leaving">("idle");
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const first = panel.current?.querySelector<HTMLElement>("button, a[href], textarea, input, [tabindex='0']");
    (first ?? panel.current)?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, []);

  const onGrabStart = (event: PointerEvent<HTMLDivElement>) => {
    if (phase === "leaving" || (event.pointerType === "mouse" && event.button !== 0)) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Without capture the drag still works while the finger stays on the handle.
    }
    drag.current = { id: event.pointerId, startY: event.clientY, lastY: event.clientY, lastT: event.timeStamp, speed: 0 };
    setPhase("dragging");
  };

  const onGrabMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dt = Math.max(1, event.timeStamp - d.lastT);
    d.speed = (event.clientY - d.lastY) / dt;
    d.lastY = event.clientY;
    d.lastT = event.timeStamp;
    const dy = event.clientY - d.startY;
    // Dragging up only stretches a little, like a rubber band.
    setOffset(dy > 0 ? dy : dy / 6);
  };

  const onGrabEnd = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    drag.current = null;
    const dy = event.clientY - d.startY;
    if (dy > CLOSE_DISTANCE || (dy > 20 && d.speed > CLOSE_SPEED)) {
      setPhase("leaving");
      setOffset(panel.current?.offsetHeight ?? 600);
      setTimeout(() => closeRef.current(), LEAVE_MS);
    } else {
      setPhase("idle");
      setOffset(0);
    }
  };

  const height = panel.current?.offsetHeight ?? 600;
  const fade = phase === "idle" ? undefined : Math.max(0, 1 - offset / height);

  return (
    <div className="sheet-layer">
      <div className="sheet-scrim" onClick={onClose} aria-hidden="true" style={fade === undefined ? undefined : { opacity: fade }} />
      <div
        ref={panel}
        className={`sheet${phase === "dragging" ? " sheet--dragging" : ""}${className ? ` ${className}` : ""}`}
        style={offset ? { transform: `translateY(${offset}px)` } : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div
          className="sheet-grab"
          onPointerDown={onGrabStart}
          onPointerMove={onGrabMove}
          onPointerUp={onGrabEnd}
          onPointerCancel={onGrabEnd}
          aria-hidden="true"
        >
          <div className="sheet-handle" />
        </div>
        <h2 id={titleId} className={hideTitle ? "visually-hidden" : "sheet-title"}>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
