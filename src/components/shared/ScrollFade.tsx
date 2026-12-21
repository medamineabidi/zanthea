import { useRef, useState, useEffect, useCallback } from "react";

export function ScrollFade({ children, className, innerClassName }: { children: React.ReactNode; className?: string; innerClassName?: string }) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [canScroll, setCanScroll] = useState(false);

    const check = useCallback(() => {
        const el = scrollRef.current;
        if (!el) return;
        const hasMore = el.scrollHeight - el.scrollTop - el.clientHeight > 1;
        setCanScroll(hasMore);
    }, []);

    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;

        check();
        const raf = requestAnimationFrame(check);

        const ro =
            typeof ResizeObserver !== "undefined"
                ? new ResizeObserver(() => check())
                : null;
        if (ro) {
            ro.observe(el);
            if (el.firstElementChild) ro.observe(el.firstElementChild as Element);
        }
        window.addEventListener("resize", check);

        return () => {
            cancelAnimationFrame(raf);
            if (ro) ro.disconnect();
            window.removeEventListener("resize", check);
        };
    }, [check]);

    return (
        <div className={`relative ${className || ""}`}>
            <div
                ref={scrollRef}
                className={`h-full overflow-y-auto overflow-x-hidden hide-scrollbar ${innerClassName || ""}`}
                onScroll={check}
            >
                {children}
            </div>
            <div
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-[#050505] to-transparent transition-opacity duration-300"
                style={{ opacity: canScroll ? 1 : 0 }}
            />
        </div>
    );
}