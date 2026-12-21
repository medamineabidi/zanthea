import { useState, useImperativeHandle, forwardRef } from "react";
import { Eye, EyeOff, Upload } from "lucide-react";
import { ZantheaModal } from "@/components/ZantheaModal";
import { useRestore } from "@/hooks/useRestore";
import { LoadingCircle } from "@/components/shared/LoadingCircle";

interface RestoreFlowProps {
    onNotification?: (n: { type: "success" | "error" | "info" | "loading"; message: string } | null) => void;
    onRestoreSuccess?: () => void;
    /** When true, no visible trigger is rendered. The component exists only as an imperative restore controller. */
    imperative?: boolean;
}

export interface RestoreFlowHandle {
    start: () => Promise<void>;
}

const GOLD = "#D4AF37";
const NEGATIVE = "#dd6b62";

export const RestoreFlow = forwardRef<RestoreFlowHandle, RestoreFlowProps>(
    function RestoreFlow({ onNotification, onRestoreSuccess, imperative }: RestoreFlowProps, ref) {
        const [showPasswordModal, setShowPasswordModal] = useState(false);
        const [password, setPassword] = useState("");
        const [showPassword, setShowPassword] = useState(false);
        const [passwordError, setPasswordError] = useState("");
        const [selectedPath, setSelectedPath] = useState<string | null>(null);
        const [isSelecting, setIsSelecting] = useState(false);

        const restoreResult = useRestore(onNotification, onRestoreSuccess);
        const isRestoring = restoreResult.isRestoring;

        const startRestoreFlow = async () => {
            if (isSelecting || isRestoring || showPasswordModal) {
                return;
            }

            setPassword("");
            setPasswordError("");
            setIsSelecting(true);

            try {
                const path = await restoreResult.selectBackupFile();
                if (path) {
                    setSelectedPath(path);
                    setShowPasswordModal(true);
                }
            } finally {
                setIsSelecting(false);
            }
        };

        useImperativeHandle(ref, () => ({
            start: startRestoreFlow,
        }));

        const handlePasswordSubmit = async () => {
            if (!password) {
                setPasswordError("Backup password is required");
                return;
            }
            if (!selectedPath) {
                setPasswordError("No backup file selected");
                return;
            }

            setShowPasswordModal(false);
            setPasswordError("");

            await restoreResult.doRestore(selectedPath, password);
        };

        return (
            <>
                {!imperative && (
                    <button
                        type="button"
                        onClick={startRestoreFlow}
                        disabled={isRestoring}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[12px] font-bold transition-all duration-150 hover:-translate-y-px disabled:opacity-50"
                        style={{ color: GOLD, border: `1px solid ${GOLD}`, backgroundColor: "rgba(212,175,55,0.12)" }}
                    >
                        <Upload className="h-3.5 w-3.5" />
                        Restore
                    </button>
                )}

                {showPasswordModal && (
                    <ZantheaModal
                        isOpen={showPasswordModal}
                        onClose={() => setShowPasswordModal(false)}
                        className="max-w-sm"
                        closeDisabled={isRestoring}
                    >
                        <div className="p-6">
                            <h3 className="text-[14px] font-semibold text-zinc-100">
                                Restore from backup
                            </h3>
                            <div className="mt-3">
                                <p className="text-[13px] leading-relaxed text-[#8d8b85]">
                                    Enter the password you set when creating this backup.
                                </p>

                                <div className="mt-4">
                                    <label className="mb-1.5 block text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
                                        Backup password
                                    </label>
                                    <div className="relative">
                                        <input
                                            type={showPassword ? "text" : "password"}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            disabled={isRestoring}
                                            placeholder="Enter backup password"
                                            className="h-10 w-full rounded-[8px] border border-zinc-800/50 bg-white/[0.03] px-3.5 pr-10 text-[13px] text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[rgba(140,165,151,0.55)]"
                                        />
                                        <button
                                            type="button"
                                            tabIndex={-1}
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300"
                                        >
                                            {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                        </button>
                                    </div>
                                </div>

                                {passwordError && (
                                    <p className="mt-2.5 text-[12px]" style={{ color: NEGATIVE }}>{passwordError}</p>
                                )}
                            </div>

                            <div className="mx-6 mt-4 h-px bg-white/[0.06]" />
                            <div className="mt-4 flex flex-col gap-2">
                                <button
                                    onClick={handlePasswordSubmit}
                                    disabled={isRestoring || !password || !selectedPath}
                                    className="flex h-10 w-full items-center justify-center rounded-lg text-[13px] font-semibold transition-colors duration-150 disabled:opacity-50"
                                    style={{
                                        color: "#E4DFD1",
                                        border: `1px solid ${GOLD}`,
                                        backgroundColor: "rgba(212,175,55,0.12)",
                                    }}
                                >
                                    {isRestoring ? (
                                        <>
                                            <LoadingCircle className="h-3 w-3 mr-2" barColor="bg-current" />
                                            Restoring…
                                        </>
                                    ) : (
                                        "Restore"
                                    )}
                                </button>
                                <button
                                    onClick={() => setShowPasswordModal(false)}
                                    disabled={isRestoring}
                                    className="flex h-10 w-full items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.02] text-[13px] font-medium text-zinc-400 transition-colors duration-150 hover:bg-white/[0.05] hover:text-zinc-200 disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </ZantheaModal>
                )}
            </>
        );
    },
);
