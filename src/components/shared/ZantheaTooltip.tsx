import { useState, useRef, useEffect, useCallback, useId } from "react";
import { createPortal } from "react-dom";

interface ZantheaTooltipProps {
  content: string | undefined;
  children: React.ReactNode;
}

const PORTAL_CONTAINER_ID = "zanthea-tooltip-portal-root";
const TOOLTIP_OPEN_DELAY_MS = 300;

function getOrCreatePortalContainer(): HTMLElement {
  let el = document.getElementById(PORTAL_CONTAINER_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = PORTAL_CONTAINER_ID;
    el.style.pointerEvents = "none";
    document.body.appendChild(el);
  }
  return el;
}

export function ZantheaTooltip({ content, children }: ZantheaTooltipProps) {
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const openTimerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearOpenTimer = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const showImmediate = useCallback(() => {
    if (!content) return;
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setPosition({
      top: rect.top - 8,
      left: rect.left + rect.width / 2,
    });
    setVisible(true);
  }, [content]);

  const showDelayed = useCallback(() => {
    if (!content) return;
    clearOpenTimer();
    openTimerRef.current = window.setTimeout(() => {
      showImmediate();
    }, TOOLTIP_OPEN_DELAY_MS);
  }, [content, clearOpenTimer, showImmediate]);

  const hide = useCallback(() => {
    clearOpenTimer();
    setVisible(false);
  }, [clearOpenTimer]);

  useEffect(() => {
    return () => {
      clearOpenTimer();
    };
  }, [clearOpenTimer]);

  useEffect(() => {
    if (!visible) return;
    const el = triggerRef.current;
    if (!el) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [visible, hide]);

  return (
    <div
      ref={triggerRef}
      className="relative inline-flex"
      onMouseEnter={showDelayed}
      onMouseLeave={hide}
      onFocus={showImmediate}
      onBlur={hide}
      aria-describedby={visible ? tooltipId : undefined}
    >
      {children}
      {visible && position && createPortal(
        <div
          id={tooltipId}
          role="tooltip"
          className="zanthea-tooltip-enter fixed z-[1000] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-zinc-800/60 bg-[#0b0d0c]/95 px-2.5 py-1.5 font-ui text-[11px] font-medium tracking-wide text-zinc-300 shadow-xl"
          style={{
            top: position.top,
            left: position.left,
          }}
        >
          {content}
        </div>,
        getOrCreatePortalContainer()
      )}
    </div>
  );
}
