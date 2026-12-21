import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import Scroll from "@/components/Scroll";
import { pageScrollRef } from "@/components/shared/pageScrollRef";

interface PageShellProps {
    header?: ReactNode;
    children: ReactNode;
    className?: string;
    onAnimationEnd?: () => void;
}

export function PageShell({ header, children, className, onAnimationEnd }: PageShellProps) {
    return (
        <section
            className={cn(
                "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden animate-[pageEnter_420ms_cubic-bezier(0.22,1,0.36,1)_both]",
                className,
            )}
            onAnimationEnd={onAnimationEnd}
        >
            <Scroll className="min-h-0 flex flex-1 flex-col" scrollerRef={pageScrollRef}>
                {header && (
                    <div className="w-11/12 mx-auto shrink-0 px-5 sm:px-7 mb-5 sm:mb-7">
                        {header}
                    </div>
                )}
                {children}
            </Scroll>
        </section>
    );
}
