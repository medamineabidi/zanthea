import { User } from "lucide-react";

interface FallbackAvatarProps {
    username?: string;
    size?: number;
}

export function getInitials(username?: string): string {
    if (!username) return "";
    const parts = username
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "";
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function FallbackAvatar({ username, size = 40 }: FallbackAvatarProps) {
    const initials = getInitials(username);
    const iconSize = Math.round(size * 0.5);
    const fontSize = Math.round(size * 0.4);

    return (
        <div
             className="rounded-full flex items-center justify-center font-ui font-normal text-zinc-100 bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950 border border-teal-400/30 shadow-[0_0_30px_-8px_rgba(20,184,166,0.35)] isolate"
            style={{ width: size, height: size, fontSize: `${fontSize}px` }}
        >
            {initials ? (
                <span style={{ fontFamily: "'Zanthea Didot', serif", fontWeight: 400 }}>{initials}</span>
            ) : (
                <User size={iconSize} className="text-zinc-200" />
            )}
        </div>
    );
}
