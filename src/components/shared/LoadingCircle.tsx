export function LoadingCircle({ className = "h-6 w-6", barColor = "bg-zinc-500" }: { className?: string; barColor?: string }) {
    return (
        <div
            className={`relative ${className}`}
            style={{ animation: 'smooth-spin 1400ms linear infinite' }}
        >
            {Array.from({ length: 8 }).map((_, i) => (
                <span
                    key={i}
                    className={`absolute left-1/2 top-1/2 h-[6px] w-[2px] -ml-[1px] -mt-[3px] rounded-full ${barColor} opacity-100`}
                    style={{
                        transform: `rotate(${i * 45}deg) translateY(-8px)`,
                    }}
                />
            ))}
            <style>{`
                @keyframes smooth-spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
            `}</style>
        </div>
    );
}
