import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
    title: string;
    subtitle?: string;
    bottom?: ReactNode;
    right?: ReactNode;
    className?: string;
}

export function PageHeader({
                               title,
                               subtitle,
                               bottom,
                               right,
                               className,
                           }: PageHeaderProps) {
    return (
        <div className={cn(className)}>
            <div className="flex items-center justify-between px-1 py-4 sm:px-2">
                <div className="flex items-center gap-4">
          <span
              className="inline-block font-display text-[68px] font-normal leading-[0.68] text-[#D4AF37]"
              style={{
                  transform: "scaleX(1.08)",
                  transformOrigin: "left center",
              }}
          >
            Z
          </span>

                    {/* separator: open chevron */}
                    <span aria-hidden className="relative h-5 w-3.5 shrink-0">
            <span
                className="absolute left-0.5 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 border-t border-r"
                style={{ borderColor: "rgba(212,175,55,0.45)" }}
            />
          </span>

                    <div className="flex flex-col justify-center gap-[6px]">
                        <h1
                            className="m-0 text-[19px] font-bold normal-case tracking-[-0.01em] text-zinc-300"
                            style={{
                                fontFamily: "'Syne', sans-serif",
                            }}
                        >
                            {title}
                        </h1>
                        {subtitle && (
                            <span className="text-[11px] tracking-[0.03em] text-zinc-600 font-ui not-italic">
                {subtitle}
              </span>
                        )}
                    </div>
                </div>
                {right}
            </div>
            {bottom && <div className="pt-2.5">{bottom}</div>}
        </div>
    );
}