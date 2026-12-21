import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { FallbackAvatar } from "@/components/shared/FallbackAvatar";
import { useProfile } from "@/context/ProfileContext";

interface AvatarModalProps {
  avatar: string | null;
  username?: string;
  onClose: () => void;
}

export function AvatarModal({ avatar, username, onClose }: AvatarModalProps) {
  const { clearAvatar } = useProfile();
  const [isClosing, setIsClosing] = useState(false);

  // Same close flow as ZantheaModal: play the 300ms exit, then call onClose
  const requestClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 300);
  };

  // Esc closes
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [isClosing, onClose]);

  return createPortal(
      <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-300 ${
              isClosing ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
      >
        {/* Backdrop (same as ZantheaModal) */}
        <div
            className={`zanthea-backdrop absolute inset-0 animate-backdropIn transition-opacity duration-150 ${
                isClosing ? "opacity-0" : "opacity-100"
            }`}
            onClick={requestClose}
        />

        {/* Modal surface (ZantheaModal's motion + shadow, with the avatar modal's own look) */}
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Profile avatar"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            className={`pointer-events-auto relative w-full max-w-3xl transform overflow-hidden rounded-3xl border border-white/10 bg-zinc-950/[0.04] px-6 pb-6 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.5)] backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] animate-modalIn sm:px-8 sm:pb-8 ${
                isClosing ? "scale-98 translate-y-2 opacity-0" : "translate-y-0 scale-100 opacity-100"
            }`}
        >
          {/* Subtle Ambient Overlay */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.03] via-transparent to-transparent" />

          {/* Header: centered title between fading rules */}
          <div className="relative z-10 flex h-[68px] items-center justify-center gap-[18px]">
            <div className="h-px max-w-[150px] flex-1 bg-gradient-to-r from-transparent to-white/25" />
            <h3 className="bg-gradient-to-b from-zinc-50 to-zinc-500 bg-clip-text font-mono text-[11.5px] font-medium uppercase tracking-[0.3em] text-transparent">
              Profile Avatar
            </h3>
            <div className="h-px max-w-[150px] flex-1 bg-gradient-to-l from-transparent to-white/25" />

            <button
                onClick={requestClose}
                aria-label="Close modal"
                className="group absolute right-0 top-[17px] flex h-[34px] w-[34px] items-center justify-center rounded-full text-zinc-400 transition-colors duration-200 hover:bg-white/[0.08] hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-zinc-300"
            >
              <X
                  className="h-[15px] w-[15px] transition-transform duration-300 group-hover:rotate-90 motion-reduce:transition-none"
                  strokeWidth={1.6}
              />
            </button>
          </div>

          {/* Avatar + aura. Stage spans the full modal width and the glow fades to 0 before the edge: no seam. */}
          <div className="relative z-10 -mx-6 flex justify-center overflow-hidden px-6 pb-12 pt-14 sm:-mx-8 sm:px-8">
            {/* 500px Avatar */}
            <div className="group peer relative z-10 aspect-square w-[500px] max-w-full">
              <div className="h-full w-full overflow-hidden rounded-full border border-white/15 bg-white/[0.02] shadow-[0_0_40px_-10px_rgba(220,220,232,0.1)] transition duration-300 group-hover:scale-[1.01] group-hover:border-white/30 group-hover:shadow-[0_0_70px_-10px_rgba(220,220,232,0.2)]">
                {avatar ? (
                    <img
                        src={avatar}
                        alt={username ? `${username}'s avatar` : "Full size avatar"}
                        onError={clearAvatar}
                        className="h-full w-full object-cover object-center"
                    />
                ) : (
                    <FallbackAvatar username={username} size={500} />
                )}
              </div>
            </div>

            {/* Zinc aura: wide, subtle, spreads further on avatar hover */}
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 z-0 grid place-items-center [--o:0.14] [--s:0.72] [-webkit-mask-image:linear-gradient(180deg,transparent,#000_24%,#000_76%,transparent)] [mask-image:linear-gradient(180deg,transparent,#000_24%,#000_76%,transparent)] peer-hover:[--o:0.3] peer-hover:[--s:1]"
            >
              <div className="h-[740px] w-[740px] shrink-0 scale-[var(--s)] rounded-full opacity-[var(--o)] blur-[30px] transition-[opacity,transform] duration-[1200ms] ease-[cubic-bezier(.2,.7,.2,1)] [-webkit-mask-image:radial-gradient(closest-side,#000_25%,transparent_100%)] [background:conic-gradient(from_200deg,rgba(235,235,242,0.5),rgba(120,120,132,0.45),rgba(70,70,78,0.5),rgba(205,205,216,0.45),rgba(235,235,242,0.5))] [mask-image:radial-gradient(closest-side,#000_25%,transparent_100%)] motion-reduce:transition-none" />
            </div>
          </div>

          {/* Footer Hint */}
          <div className="relative z-10 flex items-center justify-center gap-3">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
            <span className="text-[10px] tracking-wider text-zinc-500">
            Click outside or press ESC to close
          </span>
            <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/10 to-transparent" />
          </div>
        </div>
      </div>,
      document.body
  );
}