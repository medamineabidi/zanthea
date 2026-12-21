import React, { useRef, useEffect } from "react";

export interface ScrollProps extends React.HTMLAttributes<HTMLDivElement> {
    scrollerRef?: React.Ref<HTMLDivElement>;
}

const Scroll = React.forwardRef<HTMLDivElement, ScrollProps>(
    ({ className = "", scrollerRef, children, ...rest }, ref) => {
        const innerRef = useRef<HTMLDivElement>(null);

        useEffect(() => {
            const node = innerRef.current;
            if (typeof ref === "function") ref(node);
            else if (ref && "current" in ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
            if (typeof scrollerRef === "function") scrollerRef(node);
            else if (scrollerRef && "current" in scrollerRef) (scrollerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
        });

        return (
            <div ref={innerRef} className={`overflow-y-auto ${className}`} {...rest}>
                {children}
            </div>
        );
    }
);

Scroll.displayName = "Scroll";
export default Scroll;
