import { useMemo } from "react";

export function StartupLoadingScreen({ error }: { error?: string | null }) {
    const motto = useMemo(() => {
        const lines = [
            "Building quietly. Standing by.",
            "The workspace is warming up.",
            "Almost there.",
            "Preparing your private workspace.",
        ];
        return lines[Math.floor(Math.random() * lines.length)];
    }, []);

    return (
        <main className="absolute inset-0 flex items-center justify-center overflow-hidden bg-[#060606] text-zinc-100">
            <style>{`
                @keyframes sweep {
                    0% { transform: translateX(-100%); }
                    100% { transform: translateX(100%); }
                }
                .animate-sweep {
                    animation: sweep 2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
                }
            `}</style>

            <div className="z-10 flex flex-col items-center gap-6">
                <div className="flex items-baseline gap-1">
                    <span className="font-display text-[64px] font-normal leading-[0.75] text-[#D4AF37]">Z</span>
                    <span className="ml-1 font-display text-xl tracking-[0.3em] text-[#EDE8DD]">ANTHEA</span>
                </div>

                <p className="font-display text-sm italic text-[#6b6047]">{motto}</p>

                <div className="relative mt-2 h-[2px] w-64 overflow-hidden rounded-full bg-[#151411]">
                    <div className="absolute inset-0 h-full w-full animate-sweep bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />
                </div>

                {error && (
                    <p className="mt-4 max-w-[400px] font-display text-center text-sm italic text-[#C97A7A]">
                        {error}
                    </p>
                )}
            </div>
        </main>
    );
}
