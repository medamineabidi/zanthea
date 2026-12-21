import { type LucideIcon } from "lucide-react";

interface PageHeaderIconProps {
    icon: LucideIcon;
    className?: string;
}

export function PageHeaderIcon({ icon: Icon, className = "" }: PageHeaderIconProps) {
    return (
        <div className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 shadow-[0_0_40px_-10px_rgba(20,184,166,0.4)] ${className}`}>
            <Icon className="h-5 w-5 text-teal-400" />
        </div>
    );
}
