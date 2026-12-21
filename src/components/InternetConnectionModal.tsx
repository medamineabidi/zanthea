import { WifiOff } from "lucide-react";
import { ZantheaDialog } from "@/components/ZantheaDialog";

export interface InternetConnectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onRetry: () => Promise<void>;
    isRetrying: boolean;
    message?: string;
}

export function InternetConnectionModal({
    isOpen,
    onClose,
    onRetry,
    isRetrying,
    message,
}: InternetConnectionModalProps) {
    return (
        <ZantheaDialog
            isOpen={isOpen}
            onClose={onClose}
            closeDisabled={isRetrying}
            title="Internet Connection Required"
            description={
                message ||
                "Zanthea needs an active internet connection to continue. Please check your internet connection and try again."
            }
            icon={<WifiOff className="h-4 w-4" style={{ color: "#DD6B62" }} />}
            actions={[
                {
                    label: isRetrying ? "Checking…" : "Retry Connection",
                    onClick: onRetry,
                    disabled: isRetrying,
                },
                {
                    label: "Close Application",
                    variant: "default",
                    onClick: onClose,
                    disabled: isRetrying,
                },
            ]}
        />
    );
}
