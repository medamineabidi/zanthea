import { Check, AlertCircle } from "lucide-react";
import { LoadingCircle } from "@/components/shared/LoadingCircle";

interface NotificationToastProps {
    notification: {
        id: number;
        type: "success" | "error" | "info" | "loading";
        message: string;
    } | null;
    isExiting: boolean;
}

export function NotificationToast({ notification, isExiting }: NotificationToastProps) {
    if (!notification) return null;

    return (
        <div
            key={notification.id}
            className={`fixed bottom-6 right-6 z-[100] flex items-center gap-3 rounded-lg px-4 py-3 font-ui text-sm shadow-xl ${
                isExiting ? "notification-exit" : "notification-enter"
            } ${
                notification.type === "success"
                    ? "border border-green-800/50 bg-green-950/95 text-green-100"
                    : notification.type === "loading"
                        ? "border border-yellow-800/50 bg-yellow-950/95 text-yellow-100"
                        : notification.type === "info"
                            ? "border border-blue-800/50 bg-blue-950/95 text-blue-100"
                            : "border border-red-800/50 bg-red-950/95 text-red-100"
            }`}
        >
            {notification.type === "success" ? (
                <Check className="h-5 w-5 text-green-400 shrink-0" />
            ) : notification.type === "loading" ? (
                <LoadingCircle className="h-5 w-5" barColor="bg-yellow-400" />
            ) : notification.type === "info" ? (
                <Check className="h-5 w-5 text-blue-400 shrink-0" />
            ) : (
                <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
            )}
            <span className="whitespace-pre-wrap">{notification.message}</span>
        </div>
    );
}
