import { forwardRef } from "react";

export interface DropdownTriggerProps {
    value: string;
    isOpen: boolean;
    onClick: () => void;
    width?: string;
}

export const DropdownTrigger = forwardRef<HTMLButtonElement, DropdownTriggerProps>(
    function DropdownTrigger({ value, isOpen, onClick, width = "w-40" }, ref) {
        const active = isOpen;

        return (
            <button
                ref={ref}
                type="button"
                onClick={onClick}
                className={cn(
                    "inline-flex h-[34px] items-center gap-[9px] rounded-[8px] border border-white/[0.08] bg-white/[0.025] px-3 font-ui text-[10px] transition-colors duration-150",
                    width,
                )}
            >
                <span className="text-[#71717a]">Sort</span>
                <strong className="font-semibold text-[#d4d4d8]">
                    {value}
                </strong>
                <span
                    className="inline-block border-r border-b border-[#71717a]"
                    style={{
                        width: "5px",
                        height: "5px",
                        transform: active
                            ? "rotate(225deg) translateY(-2px)"
                            : "rotate(45deg) translateY(-2px)",
                    }}
                />
            </button>
        );
    },
);

function cn(...classNames: (string | undefined)[]) {
    return classNames.filter(Boolean).join(" ");
}
