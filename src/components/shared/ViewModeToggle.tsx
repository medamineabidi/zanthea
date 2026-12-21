import { LayoutGrid, List } from "lucide-react";
import { ZantheaTooltip } from "./ZantheaTooltip";

interface ViewModeToggleProps {
    value: "grid" | "list";
    onChange: (value: "grid" | "list") => void;
}

export function ViewModeToggle({ value, onChange }: ViewModeToggleProps) {
    return (
        <div className="flex items-center gap-1.5">
            <ZantheaTooltip content="Grid view">
                <button
                    type="button"
                    onClick={() => onChange("grid")}
                    className={`inline-flex h-8 w-10 items-center justify-center gap-1.5 rounded-lg border font-ui text-xs transition-all duration-200 ${
                        value === "grid"
                            ? "border-zinc-700 bg-zinc-900/80 text-zinc-100"
                            : "border-transparent text-zinc-500 hover:bg-zinc-900/40 hover:text-zinc-300"
                    }`}
                    aria-label="Grid view"
                >
                    <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                </button>
            </ZantheaTooltip>
            <ZantheaTooltip content="List view">
                <button
                    type="button"
                    onClick={() => onChange("list")}
                    className={`inline-flex h-8 w-10 items-center justify-center gap-1.5 rounded-lg border font-ui text-xs transition-all duration-200 ${
                        value === "list"
                            ? "border-zinc-700 bg-zinc-900/80 text-zinc-100"
                            : "border-transparent text-zinc-500 hover:bg-zinc-900/40 hover:text-zinc-300"
                    }`}
                    aria-label="List view"
                >
                    <List className="h-3.5 w-3.5 shrink-0" />
                </button>
            </ZantheaTooltip>
        </div>
    );
}
