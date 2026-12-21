import { useState, useEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { ZantheaTooltip } from "./shared/ZantheaTooltip";

// Expects a Rust command like:
//
//   #[tauri::command]
//   fn get_system_stats(state: tauri::State<Mutex<System>>) -> (f32, f32) {
//       let mut sys = state.lock().unwrap();
//       sys.refresh_cpu();
//       sys.refresh_memory();
//       let cpu = sys.global_cpu_info().cpu_usage();
//       let mem = (sys.used_memory() as f32 / sys.total_memory() as f32) * 100.0;
//       (cpu, mem)
//   }
//
// built on the `sysinfo` crate. Falls back to a labeled placeholder drift
// if the command isn't registered yet, so the UI never hard-fails.
const HISTORY_LENGTH = 24;

function useSystemStats() {
  const [cpuHistory, setCpuHistory] = useState<number[]>(() => Array(HISTORY_LENGTH).fill(0));
  const [memHistory, setMemHistory] = useState<number[]>(() => Array(HISTORY_LENGTH).fill(0));
  const [isLive, setIsLive] = useState(true);
  const fallbackCpu = useRef(20);
  const fallbackMem = useRef(40);

  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      try {
        const [cpu, mem] = await invoke<[number, number]>("get_system_stats");
        if (cancelled) return;
        setIsLive(true);
        setCpuHistory((prev) => [...prev.slice(1), cpu]);
        setMemHistory((prev) => [...prev.slice(1), mem]);
      } catch {
        if (cancelled) return;
        // No backend command registered yet — drift a placeholder so the
        // widget still renders sensibly during development.
        setIsLive(false);
        fallbackCpu.current = Math.max(4, Math.min(96, fallbackCpu.current + (Math.random() - 0.5) * 8));
        fallbackMem.current = Math.max(4, Math.min(96, fallbackMem.current + (Math.random() - 0.5) * 4));
        setCpuHistory((prev) => [...prev.slice(1), fallbackCpu.current]);
        setMemHistory((prev) => [...prev.slice(1), fallbackMem.current]);
      }
    };

    tick();
    const id = setInterval(tick, 1500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return { cpuHistory, memHistory, isLive };
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const w = 36;
  const h = 12;
  const max = 100;
  const points = values
      .map((v, i) => {
        const x = (i / (values.length - 1)) * w;
        const y = h - (Math.min(v, max) / max) * h;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return (
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden="true">
        <polyline points={points} fill="none" stroke={color} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
  );
}

function statColor(value: number) {
  if (value >= 85) return "#b85c52";
  if (value >= 65) return "#c9a961";
  return "#6b7280";
}

function SystemMonitor() {
  const { cpuHistory, memHistory, isLive } = useSystemStats();
  const cpu = Math.round(cpuHistory[cpuHistory.length - 1]);
  const mem = Math.round(memHistory[memHistory.length - 1]);

  return (
      <ZantheaTooltip content={isLive ? undefined : "Placeholder data — get_system_stats not registered"}>
        <div className="no-drag flex items-center" style={{ gap: 14 }}>
        <div className="flex items-center" style={{ gap: 6 }}>
          <span className="font-data text-[10px] tracking-tight" style={{ color: "#6b7280" }}>CPU</span>
          <Sparkline values={cpuHistory} color={statColor(cpu)} />
          <span className="font-data text-[10px] tabular-nums" style={{ color: statColor(cpu), width: 26 }}>{cpu}%</span>
        </div>
        <div className="flex items-center" style={{ gap: 6 }}>
          <span className="font-data text-[10px] tracking-tight" style={{ color: "#6b7280" }}>MEM</span>
          <Sparkline values={memHistory} color={statColor(mem)} />
          <span className="font-data text-[10px] tabular-nums" style={{ color: statColor(mem), width: 26 }}>{mem}%</span>
        </div>
      </div>
      </ZantheaTooltip>
  );
}

function ZMark({ color }: { color: string }) {
  return (
      <svg width="15" height="15" viewBox="0 0 15 15" fill="none" aria-hidden="true">
        <rect x="0.5" y="0.5" width="14" height="14" rx="4" stroke={color} strokeWidth="1" />
        <path
            d="M5 5H10L5 10H10"
            stroke={color}
            strokeWidth="1.1"
            strokeLinecap="round"
            strokeLinejoin="round"
        />
      </svg>
  );
}

function WindowButton({
                        onClick,
                        ariaLabel,
                        children,
                        variant = "default",
                      }: {
  onClick: () => void;
  ariaLabel: string;
  children: React.ReactNode;
  variant?: "default" | "close";
}) {
  const [hover, setHover] = useState(false);
  const restColor = "#3a3a3a";
  const hoverColor = variant === "close" ? "#e0847c" : "#b0b0b0";
  const hoverBg = variant === "close" ? "rgba(214,116,108,0.12)" : "rgba(255,255,255,0.06)";

  return (
      <button
          onClick={onClick}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          className="no-drag flex items-center justify-center transition-all duration-100 ease-out active:scale-90 focus-visible:outline-none"
          style={{
            width: 34,
            height: 26,
            margin: "0 2px",
            borderRadius: 5,
            color: hover ? hoverColor : restColor,
            backgroundColor: hover ? hoverBg : "transparent",
            boxShadow: "none",
          }}
          onFocus={(e) => (e.currentTarget.style.boxShadow = "0 0 0 1px #c9a961")}
          onBlur={(e) => (e.currentTarget.style.boxShadow = "none")}
          aria-label={ariaLabel}
      >
        {children}
      </button>
  );
}

export function TitleBar() {
  const [isMaximized, setIsMaximized] = useState(false);
  const isMaximizedRef = useRef(false);

  useEffect(() => {
    let unlisten: (() => void) | null = null;

    const syncMaximized = async () => {
      try {
        const currentWindow = getCurrentWindow();
        const maximized = await currentWindow.isMaximized();
        if (maximized !== isMaximizedRef.current) {
          isMaximizedRef.current = maximized;
          setIsMaximized(maximized);
        }
      } catch (e) {
        console.error("TitleBar syncMaximized error:", e);
      }
    };

    syncMaximized();

    const currentWindow = getCurrentWindow();
    currentWindow.onResized(async () => {
      await syncMaximized();
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (unlisten) unlisten();
    };
  }, []);

  const handleMinimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch (e) {
      console.error("minimize failed:", e);
    }
  };

  const handleMaximize = async () => {
    try {
      await getCurrentWindow().toggleMaximize();
      const maximized = await getCurrentWindow().isMaximized();
      isMaximizedRef.current = maximized;
      setIsMaximized(maximized);
    } catch (e) {
      console.error("maximize failed:", e);
    }
  };

  const handleClose = async () => {
    try {
      await getCurrentWindow().close();
    } catch (e) {
      console.error("close failed:", e);
    }
  };

  const handleDoubleClick = async () => {
    try {
      await getCurrentWindow().toggleMaximize();
      const maximized = await getCurrentWindow().isMaximized();
      isMaximizedRef.current = maximized;
      setIsMaximized(maximized);
    } catch (e) {
      console.error("double-click maximize failed:", e);
    }
  };

  return (
      <div
          className="zanthea-structural-glass flex select-none items-center"
          style={{ height: 34 }}
      >
        <div
            data-tauri-drag-region
            className="drag-region flex flex-1 items-center pl-5"
            onDoubleClick={handleDoubleClick}
        >
          <div className="flex items-center" style={{ gap: 8 }}>
            <ZMark color="#8a857a" />
            <span
                className="text-[11px] font-medium"
                style={{ color: "#cfcac0", letterSpacing: "0.28em" }}
            >
            ZANTHEA
          </span>
          </div>
        </div>

        <SystemMonitor />

        <div className="h-4 w-px mx-3" style={{ backgroundColor: "#232323" }} />

        <div
            className="no-drag flex items-center pr-1.5"
            onDoubleClick={(e) => e.stopPropagation()}
        >
          <WindowButton onClick={handleMinimize} ariaLabel="Minimize">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
              <path d="M2 5h6" />
            </svg>
          </WindowButton>

          <WindowButton onClick={handleMaximize} ariaLabel={isMaximized ? "Restore" : "Maximize"}>
            {isMaximized ? (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="6" height="6" rx="0.5" />
                  <rect x="1" y="1" width="6" height="6" rx="0.5" />
                </svg>
            ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1.5" y="1.5" width="7" height="7" rx="0.5" />
                </svg>
            )}
          </WindowButton>

          <WindowButton onClick={handleClose} ariaLabel="Close" variant="close">
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round">
              <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" />
            </svg>
          </WindowButton>
        </div>
      </div>
  );
}
