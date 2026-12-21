import { useRef } from "react";
import { ZantheaModal, type ZantheaModalRef } from "./ZantheaModal";

export type DialogVariant = "default" | "destructive";

export interface DialogAction {
    label: string;
    variant?: DialogVariant;
    onClick: (() => void) | (() => Promise<void>);
    disabled?: boolean;
    isLoading?: boolean;
    icon?: React.ReactNode;
}

export interface ZantheaDialogProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    description?: string;
    actions: DialogAction[];
    icon?: React.ReactNode;
    className?: string;
    /** When true, the modal cannot be dismissed via backdrop click or Escape. */
    closeDisabled?: boolean;
    /** Custom content to render between the header and actions. */
    children?: React.ReactNode;
}

const NEGATIVE = "#DD6B62";

export function ZantheaDialog({
    isOpen,
    onClose,
    title,
    description,
    actions,
    icon,
    className,
    closeDisabled,
    children,
}: ZantheaDialogProps) {
    const modalRef = useRef<ZantheaModalRef>(null);

    const anyActionLoading = actions.some((a) => a.isLoading);

    return (
        <ZantheaModal
            ref={modalRef}
            isOpen={isOpen}
            onClose={onClose}
            closeDisabled={closeDisabled}
            className={className ?? "max-w-sm rounded-xl border border-zinc-800/40 bg-zinc-950/95 backdrop-blur-xl"}
        >
            <div className="px-6 pb-5 pt-6 text-center">
                {icon && (
                    <div
                        className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full"
                        style={{ border: "1px solid rgba(221,107,98,0.25)", backgroundColor: "rgba(221,107,98,0.08)" }}
                    >
                        {icon}
                    </div>
                )}
                <h3 className="text-[14px] font-semibold text-zinc-100">{title}</h3>
                {description && (
                    <p className="mt-2.5 text-[13px] leading-relaxed text-[#8d8b85]">{description}</p>
                )}
            </div>

            {children && (
                <>
                    <div className="mx-6 h-px bg-white/[0.06]" />
                    <div className="px-6 pt-4">{children}</div>
                </>
            )}

            <div className="mx-6 h-px bg-white/[0.06]" />

            <div className="flex flex-col gap-2 px-6 pb-6 pt-2">
                {actions.map((action, idx) => {
                    const isDestructive = action.variant === "destructive";
                    const isLoading = action.isLoading;
                    const disabled = closeDisabled || anyActionLoading || action.disabled || isLoading;

                    if (isDestructive) {
                        return (
                            <button
                                key={idx}
                                onClick={() => {
                                    if (disabled) return;
                                     const result = action.onClick();
                                     if (result instanceof Promise) {
                                         result.catch((err) => console.error(err));
                                     }
                                }}
                                disabled={disabled}
                                className="flex h-10 w-full items-center justify-center rounded-lg text-[13px] font-semibold transition-colors duration-150 disabled:opacity-50"
                                style={{
                                    color: NEGATIVE,
                                    border: "1px solid rgba(221,107,98,0.18)",
                                    backgroundColor: "rgba(221,107,98,0.08)",
                                }}
                            >
                                {isLoading ? "Working…" : action.label}
                            </button>
                        );
                    }

                    return (
                        <button
                            key={idx}
                            onClick={() => {
                                if (disabled) return;
                                const result = action.onClick();
                                if (result instanceof Promise) {
                                    result.catch(() => {});
                                }
                            }}
                            disabled={disabled}
                            className="flex h-10 w-full items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.02] text-[13px] font-medium text-zinc-400 transition-colors duration-150 hover:bg-white/[0.05] hover:text-zinc-200 disabled:opacity-50"
                        >
                            {isLoading ? "Working…" : action.label}
                        </button>
                    );
                })}
            </div>
        </ZantheaModal>
    );
}
