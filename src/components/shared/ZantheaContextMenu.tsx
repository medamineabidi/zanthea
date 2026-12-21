import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";

interface ZantheaContextMenuProps {
  trigger: React.ReactElement;
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  dropdownClassName?: string;
  align?: "left" | "right";
  width?: string;
  portal?: boolean;
}

const PORTAL_CONTAINER_ID = "zanthea-context-menu-portal-root";
const EXIT_ANIMATION_MS = 180;

function getOrCreatePortalContainer(): HTMLElement {
  let el = document.getElementById(PORTAL_CONTAINER_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = PORTAL_CONTAINER_ID;
    document.body.appendChild(el);
  }
  return el;
}

export function ZantheaContextMenu({
  trigger,
  children,
  open: controlledOpen,
  onOpenChange,
  dropdownClassName,
  align = "right",
  width = "w-40",
  portal = false,
}: ZantheaContextMenuProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; right: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"entering" | "exiting" | null>(null);
  const exitTimerRef = useRef<number | null>(null);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const setOpen = useCallback(
    (value: boolean) => {
      if (!isControlled) {
        setInternalOpen(value);
      }
      onOpenChange?.(value);
    },
    [isControlled, onOpenChange]
  );

  useEffect(() => {
    if (open) {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      setMounted(true);
      setPhase("entering");
    } else if (mounted) {
      setPhase("exiting");
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        setMounted(false);
        setPhase(null);
        setPosition(null);
        exitTimerRef.current = null;
      }, EXIT_ANIMATION_MS);
    }
    return () => {
      if (exitTimerRef.current !== null && !open) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [open, mounted]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open || !portal) {
      setPosition(null);
      return;
    }
    const updatePosition = () => {
      const triggerEl = containerRef.current;
      if (!triggerEl) return;
      const rect = triggerEl.getBoundingClientRect();
      setPosition({
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right,
      });
    };
    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [open, portal, mounted]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current && containerRef.current.contains(target)) return;
      if (portal) {
        const portalEl = document.getElementById(PORTAL_CONTAINER_ID);
        if (portalEl && portalEl.contains(target)) return;
      }
      setOpen(false);
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, setOpen, portal]);

  const alignmentClass = align === "left" ? "left-0" : "right-0";
  const animationClass =
    phase === "exiting"
      ? "zanthea-context-dropdown-exit"
      : "zanthea-context-dropdown-enter";

  const dropdown = (
    <div
      className={
        portal
          ? `fixed z-[1000] ${width} overflow-hidden rounded-xl border border-zinc-800/60 bg-[#0b0d0c]/95 p-1 shadow-2xl ${animationClass} ${dropdownClassName || ""}`
          : `absolute ${alignmentClass} top-full z-50 mt-2 ${width} overflow-hidden rounded-xl border border-zinc-800/60 bg-[#0b0d0c]/95 p-1 shadow-2xl ${animationClass} ${dropdownClassName || ""}`
      }
      style={portal && position ? { top: position.top, right: position.right } : undefined}
    >
      {children}
    </div>
  );

  return (
    <div className="relative inline-flex" ref={containerRef}>
      {trigger}
      {mounted && (portal && typeof document !== "undefined"
        ? createPortal(dropdown, getOrCreatePortalContainer())
        : dropdown)}
    </div>
  );
}
