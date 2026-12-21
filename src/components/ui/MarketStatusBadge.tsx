import * as React from "react";
import { cn } from "@/lib/utils";

export interface MarketStatusBadgeProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
}

const MarketStatusBadge = React.forwardRef<HTMLSpanElement, MarketStatusBadgeProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <span
        ref={ref}
        className={cn(
          "inline-flex items-center rounded-md bg-yellow-300 px-1.5 py-0.5 text-[9px] font-semibold text-yellow-950",
          className,
        )}
        {...props}
      >
        {children}
      </span>
    );
  },
);
MarketStatusBadge.displayName = "MarketStatusBadge";

export { MarketStatusBadge };
