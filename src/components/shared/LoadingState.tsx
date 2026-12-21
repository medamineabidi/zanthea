import { LoadingCircle } from "./LoadingCircle";

export function LoadingState() {
    return (
        <div className="flex min-h-full h-full flex-col items-center justify-center gap-2">
            <LoadingCircle />
            <p className="font-ui text-[11px] font-normal text-zinc-500">Loading…</p>
        </div>
    );
}
