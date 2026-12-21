import * as React from "react"
import { Tooltip } from "recharts"
import { cn } from "@/lib/utils"
import { formatAccountingMoney } from "@/lib/format"

export interface ChartConfig {
    [key: string]: {
        label: React.ReactNode
        color?: string
    }
}

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null)

export function ChartContainer({
                                    config,
                                    children,
                                    className,
                                    ...props
                                }: React.ComponentProps<"div"> & { config: ChartConfig }) {
    console.log("Chart render");
    return (
        <ChartContext.Provider value={{ config }}>
            <div className={cn("w-full h-full", className)} {...props}>
                {children}
            </div>
        </ChartContext.Provider>
    )
}

export function ChartTooltip({ ...props }) {
    return <Tooltip {...props} />
}

export function ChartTooltipContent({
                                        active,
                                        payload,
                                        label,
                                        className,
                                    }: any) {
    if (!active || !payload) return null

    return (
        <div className={cn("rounded-lg border border-zinc-800 bg-zinc-900 p-2.5 shadow-xl text-xs", className)}>
            <p className="font-medium text-zinc-400 mb-1">{label}</p>
            <div className="flex flex-col gap-1">
                {payload.map((item: any) => (
                    <div key={item.name} className="flex items-center gap-2">
                        <div className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color || item.fill }} />
                        <span className="text-zinc-400">{item.name}:</span>
                        <span className="font-data font-semibold text-zinc-50">{formatAccountingMoney(item.value)}</span>
                    </div>
                ))}
            </div>
        </div>
    )
}
