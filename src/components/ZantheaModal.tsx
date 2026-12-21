import { useEffect, useImperativeHandle, useState, forwardRef } from "react";
import { createPortal } from "react-dom";

interface ZantheaModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  closeDisabled?: boolean;
  style?: React.CSSProperties;
}

export interface ZantheaModalRef {
  close: () => void;
}

export const ZantheaModal = forwardRef<ZantheaModalRef, ZantheaModalProps>(function ZantheaModal({ isOpen, onClose, children, className, closeDisabled, style }: ZantheaModalProps, ref) {
  const [isClosing, setIsClosing] = useState(false);

  useImperativeHandle(ref, () => ({
    close: () => {
      if (closeDisabled) return;
      setIsClosing(true);
      setTimeout(() => {
        setIsClosing(false);
        onClose();
      }, 300);
    }
  }));

  const requestClose = () => {
    if (closeDisabled) return;
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 300);
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        requestClose();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose, closeDisabled]);

  if (!isOpen && !isClosing) return null;

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-300 ${isClosing ? "opacity-0 pointer-events-none" : "opacity-100"}`}
    >
      <div
        className={`zanthea-backdrop absolute inset-0 transition-opacity duration-150 animate-backdropIn ${isClosing ? "opacity-0" : "opacity-100"}`}
        onClick={requestClose}
      />
      <div
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={`zanthea-modal-surface relative pointer-events-auto transform overflow-hidden rounded-2xl border border-zinc-700/50 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.5)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] animate-modalIn ${isClosing ? "scale-98 translate-y-2 opacity-0" : "translate-y-0 scale-100 opacity-100"} ${className ?? ""}`}
        style={style}
      >
        {children}
      </div>
    </div>,
    document.body
  );
});
