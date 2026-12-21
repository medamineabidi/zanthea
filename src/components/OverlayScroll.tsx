import React, { useRef, useEffect } from "react";

export interface OverlayScrollProps extends React.HTMLAttributes<HTMLDivElement> {
    scrollerRef?: React.Ref<HTMLDivElement>;
}

const OverlayScroll = React.forwardRef<HTMLDivElement, OverlayScrollProps>(
    ({ className = "", scrollerRef, children, ...rest }, ref) => {
        const innerRef = useRef<HTMLDivElement>(null);
        const trackRef = useRef<HTMLDivElement>(null);
        const thumbRef = useRef<HTMLDivElement>(null);

        useEffect(() => {
            const node = innerRef.current;
            if (typeof ref === "function") ref(node);
            else if (ref && "current" in ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
            if (typeof scrollerRef === "function") scrollerRef(node);
            else if (scrollerRef && "current" in scrollerRef) (scrollerRef as React.MutableRefObject<HTMLDivElement | null>).current = node;

            const s = node;
            const tk = trackRef.current;
            const tm = thumbRef.current;
            if (!s || !tk || !tm) return;

            const update = () => {
                const scrollHeight = s.scrollHeight;
                const clientHeight = s.clientHeight;
                if (scrollHeight <= clientHeight + 1) {
                    tk.style.display = "none";
                    return;
                }
                tk.style.display = "";
                const thumbHeight = Math.max(24, (clientHeight / scrollHeight) * clientHeight);
                const maxScroll = scrollHeight - clientHeight;
                const maxTop = clientHeight - thumbHeight - 8;
                const top = maxScroll > 0 ? (s.scrollTop / maxScroll) * maxTop : 0;
                tm.style.height = `${thumbHeight}px`;
                tm.style.top = `${top}px`;
            };

            s.addEventListener("scroll", update);
            const ro = new ResizeObserver(update);
            ro.observe(s);
            update();

            // drag
            let dragging = false;
            let startY = 0;
            let startScroll = 0;
            const onDown = (e: MouseEvent) => {
                dragging = true;
                startY = e.clientY;
                startScroll = s.scrollTop;
                tk.classList.add("zs-drag");
                e.preventDefault();
            };
            const onMove = (e: MouseEvent) => {
                if (!dragging) return;
                const scrollHeight = s.scrollHeight;
                const clientHeight = s.clientHeight;
                const maxScroll = scrollHeight - clientHeight;
                const maxTop = clientHeight - tm.offsetHeight - 8;
                const delta = e.clientY - startY;
                const scrollDelta = maxTop > 0 ? (delta / maxTop) * maxScroll : 0;
                s.scrollTop = Math.max(0, Math.min(maxScroll, startScroll + scrollDelta));
            };
            const onUp = () => {
                if (dragging) {
                    dragging = false;
                    tk.classList.remove("zs-drag");
                }
            };
            tm.addEventListener("mousedown", onDown);
            window.addEventListener("mousemove", onMove);
            window.addEventListener("mouseup", onUp);

            return () => {
                s.removeEventListener("scroll", update);
                ro.disconnect();
                tm.removeEventListener("mousedown", onDown);
                window.removeEventListener("mousemove", onMove);
                window.removeEventListener("mouseup", onUp);
            };
        });

        return (
            <div className={`zs-wrap ${className}`} {...rest}>
                <div ref={innerRef} className="zs-scroller">
                    <div className="h-full">{children}</div>
                </div>
                <div ref={trackRef} className="zs-track">
                    <div ref={thumbRef} className="zs-thumb" />
                </div>
            </div>
        );
    }
);

OverlayScroll.displayName = "OverlayScroll";
export default OverlayScroll;
export { OverlayScroll };
