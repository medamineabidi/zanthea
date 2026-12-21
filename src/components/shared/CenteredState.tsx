import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface CenteredStateProps {
    children: ReactNode;
    className?: string;
}

export function CenteredState({ children, className }: CenteredStateProps) {
    return (
        <div className="min-h-0 flex flex-1 flex-col">
            <div className={cn("min-h-0 flex flex-1 px-5 sm:px-7 pb-5 sm:pb-7 w-11/12 mx-auto", className)}>
                <div className="flex min-h-0 flex-1 items-center justify-center">
                    {children}
                </div>
            </div>
        </div>
    );
}
