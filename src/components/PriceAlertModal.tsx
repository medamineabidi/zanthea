import { useState } from "react";
import type { WatchlistItem } from "@/types";

interface PriceAlertModalProps {
  target: WatchlistItem | null;
  onClose: () => void;
}

export function PriceAlertModal({ target, onClose }: PriceAlertModalProps) {
  const [mode, setMode] = useState<'priceAbove'|'priceBelow'|'movingUp'|'movingDown'>('priceAbove');
  const [value, setValue] = useState('0.00');
  const [isClosing, setIsClosing] = useState(false);

  if (!target) return null;

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => { setIsClosing(false); onClose(); }, 260);
  };

  return (
      <div className={`fixed inset-0 z-70 flex items-center justify-center p-4 ${isClosing ? 'pointer-events-none' : ''}`}>
        <div className={`absolute inset-0 bg-black/55 transition-opacity duration-200 ${isClosing ? 'opacity-0' : 'opacity-100'}`} onClick={handleClose} />

        <div onClick={(e)=>e.stopPropagation()} className={`relative w-full max-w-xl rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-950/95 to-zinc-900/90 p-6 transform ${isClosing ? 'animate-[modalFadeOut_200ms_ease-out]' : 'animate-[modalFadeIn_260ms_cubic-bezier(0.22,1,0.36,1)]'} shadow-2xl` }>
          <div className="flex items-start justify-between mb-4 gap-4">
            <div>
              <div className="font-mono text-lg font-semibold">Set Price Alert</div>
              <div className="text-xs text-zinc-400">{target.ticker} · choose condition and value</div>
            </div>
            <button onClick={handleClose} className="text-zinc-400 hover:text-zinc-100 p-2 rounded-full bg-zinc-900/40 transition-colors">
              ✕
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-3">
            <button onClick={() => setMode('priceAbove')} className={`px-3 py-2 rounded-2xl text-sm text-left transform transition-all duration-150 ${mode === 'priceAbove' ? 'bg-zinc-800 text-zinc-50 shadow-lg scale-102 ring-1 ring-amber-500/25' : 'bg-zinc-900/60 text-zinc-300 hover:scale-105 hover:bg-zinc-900/70'}`}>Price above</button>
            <button onClick={() => setMode('priceBelow')} className={`px-3 py-2 rounded-2xl text-sm text-left transform transition-all duration-150 ${mode === 'priceBelow' ? 'bg-zinc-800 text-zinc-50 shadow-lg scale-102 ring-1 ring-amber-500/25' : 'bg-zinc-900/60 text-zinc-300 hover:scale-105 hover:bg-zinc-900/70'}`}>Price below</button>
            <button onClick={() => setMode('movingUp')} className={`px-3 py-2 rounded-2xl text-sm text-left transform transition-all duration-150 ${mode === 'movingUp' ? 'bg-zinc-800 text-zinc-50 shadow-lg scale-102 ring-1 ring-amber-500/25' : 'bg-zinc-900/60 text-zinc-300 hover:scale-105 hover:bg-zinc-900/70'}`}>Moving up %</button>
            <button onClick={() => setMode('movingDown')} className={`px-3 py-2 rounded-2xl text-sm text-left transform transition-all duration-150 ${mode === 'movingDown' ? 'bg-zinc-800 text-zinc-50 shadow-lg scale-102 ring-1 ring-amber-500/25' : 'bg-zinc-900/60 text-zinc-300 hover:scale-105 hover:bg-zinc-900/70'}`}>Moving down %</button>
          </div>

          <div className="flex items-center gap-3">
            <input value={value} onChange={(e) => setValue(e.target.value)} className="flex-1 rounded-xl bg-zinc-900 border border-zinc-800 p-3 text-sm" placeholder="0.00" />
            {(mode === 'movingUp' || mode === 'movingDown') ? <div className="inline-flex items-center px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-400">%</div> : null}
          </div>

          <div className="mt-5 flex justify-end gap-3">
            <button onClick={handleClose} className="px-4 py-2 rounded-xl text-sm border border-zinc-800">Cancel</button>
            <button onClick={() => { /* mock save */ handleClose(); }} className="px-4 py-2 rounded-xl bg-emerald-600 text-sm shadow">Save</button>
          </div>
        </div>
      </div>

  );
}
