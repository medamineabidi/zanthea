import { useState, useEffect, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Trash2, X, Upload, Eye, EyeOff, Database, ShieldCheck, LockOpen } from "lucide-react";
import { motion } from "framer-motion";
import { Divider } from "@/components/shared/Divider";
import { AvatarModal } from "@/components/AvatarModal";
import { FallbackAvatar } from "@/components/shared/FallbackAvatar";
import { PageHeader } from "@/components/shared/PageHeader";
import { PageShell } from "@/components/shared/PageShell";
import { SegmentedToggle } from "@/components/shared/SegmentedToggle";
import { ZantheaModal } from "@/components/ZantheaModal";
import { RestoreFlow } from "@/components/RestoreFlow";
import { LoadingCircle } from "@/components/shared/LoadingCircle";
import { settingsTabs } from "@/constants/settings";
import { useProfile } from "@/context/ProfileContext";

import { deletePortfolio, listPortfolios } from "@/api/portfolios";
import { recordActivity } from "@/api/activity";
import { getProviderConfig, setProviderConfig, type ProviderStatus } from "@/api/config";
import { ApiError } from "@/api/client";
import {
    exportPortfolioTransactionsCsv,
    importTransactionsCsv,
    type ImportTransactionsResponse,
    type ImportError,
} from "@/api/transactions";
import {
    getBackupInfo,
    createBackup,
    cleanupBackupTemp,
    changePassword,
    verifyPassword,
} from "@/api/vault";
import { saveFile } from "@/lib/saveFile";
import { getCanonicalPortfolioId, invalidateCanonicalPortfolioId } from "@/lib/positionService";
import { normalizeError } from "@/lib/appError";
import type { SettingsTab } from "@/types";

interface SettingsPageProps {
    onNotification?: (n: { type: "success" | "error" | "info" | "loading"; message: string } | null) => void;
    onLockVault?: () => void;
    onImportSuccess?: () => Promise<void> | void;
    onReload?: () => void;
}

const SAGE = "#8ca597";
const SAGE_BORDER = "rgba(140, 165, 151, 0.35)";
const SAGE_TAB_BG = "rgba(140, 165, 151, 0.12)";
const NEGATIVE = "#dd6b62";
const GOLD = "#D4AF37";

const PILL_BTN =
    "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold transition-all duration-150 hover:-translate-y-px disabled:opacity-50";

const SAGE_STYLE = {
    color: SAGE,
    border: `1px solid ${SAGE_BORDER}`,
    backgroundColor: SAGE_TAB_BG,
};

const DANGER_STYLE = {
    color: NEGATIVE,
    border: "1px solid rgba(221,107,98,0.2)",
    backgroundColor: "rgba(221,107,98,0.06)",
};

// A labelled band: short title + explanation on the left, compact content on the right.
function SettingsSection({
                             title,
                             description,
                             tone = "default",
                             children,
                         }: {
    title: string;
    description: string;
    tone?: "default" | "danger";
    children: React.ReactNode;
}) {
    return (
        <div className="grid grid-cols-1 gap-3 border-b border-white/[0.06] px-5 py-5 last:border-b-0 lg:grid-cols-[190px_minmax(0,1fr)] lg:gap-6">
            <div>
                <h3
                    className="text-[13px] font-medium"
                    style={{ color: tone === "danger" ? NEGATIVE : "#e4e4e7" }}
                >
                    {title}
                </h3>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#8d8b85]">{description}</p>
            </div>
            <div className="min-w-0">{children}</div>
        </div>
    );
}

// Compact row: bordered card, brighten-on-hover, action on the right.
function SettingsRow({
                         title,
                         description,
                         action,
                         leading,
                         tone = "default",
                     }: {
    title: string;
    description: string;
    action: React.ReactNode;
    leading?: React.ReactNode;
    tone?: "default" | "danger";
}) {
    const isDanger = tone === "danger";
    return (
        <div
            className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl border px-[14px] py-3 transition-colors duration-200"
            style={
                isDanger
                    ? { borderColor: "rgba(221,107,98,0.22)", backgroundColor: "rgba(221,107,98,0.04)" }
                    : { borderColor: "rgba(63,63,70,0.35)", backgroundColor: "rgba(255,255,255,0.015)" }
            }
            onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = isDanger ? "rgba(221,107,98,0.4)" : "rgba(255,255,255,0.12)";
                if (!isDanger) e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.03)";
            }}
            onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = isDanger ? "rgba(221,107,98,0.22)" : "rgba(63,63,70,0.35)";
                if (!isDanger) e.currentTarget.style.backgroundColor = "rgba(255,255,255,0.015)";
            }}
        >
            {leading}
            <div className="min-w-0 flex-1">
                <p
                    className="truncate text-[13px] font-medium"
                    style={{ color: isDanger ? NEGATIVE : "#e4e4e7" }}
                >
                    {title}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-snug text-[#8d8b85]">{description}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">{action}</div>
        </div>
    );
}

function PasswordField({
                           label,
                           value,
                           onChange,
                           show,
                           setShow,
                           disabled,
                           ariaLabel,
                       }: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    show: boolean;
    setShow: (show: boolean) => void;
    disabled?: boolean;
    ariaLabel?: string;
}) {
    return (
        <div className="mt-[22px] w-full text-left">
            <span className="mb-1.5 block pl-0.5 text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">{label}</span>
            <div className="relative">
                <input
                    type={show ? "text" : "password"}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    disabled={disabled}
                    placeholder=" "
                    aria-label={ariaLabel ?? label}
                    className="h-[34px] w-full rounded-[10px] border border-zinc-800/50 bg-white/[0.015] px-3 pr-10 text-[12.5px] text-zinc-200 outline-none transition-all duration-150 placeholder:text-zinc-700 focus:border-[rgba(140,165,151,0.55)] focus:bg-white/[0.03] disabled:opacity-60"
                />
                <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setShow(!show)}
                    disabled={disabled}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300 disabled:opacity-40"
                >
                    {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
            </div>
        </div>
    );
}

// Small status chip used in the Data tab strip.
function StatusChip({ icon: Icon, label }: { icon: typeof Database; label: string }) {
    return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800/60 px-2.5 py-1 text-[11.5px] text-zinc-400">
            <Icon className="h-3 w-3" style={{ color: SAGE }} />
            {label}
        </span>
    );
}

// Plain key/value line used inside the access "this session" summary.
function InfoRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
    return (
        <div className="flex items-center justify-between gap-3 border-b border-white/5 py-2.5 text-[12.5px] last:border-b-0">
            <span className="text-[#565550]">{label}</span>
            <span className="[font-variant-numeric:tabular-nums]" style={{ color: valueColor ?? "#d4d4d8" }}>
                {value}
            </span>
        </div>
    );
}

export function SettingsPage({ onNotification, onLockVault, onImportSuccess, onReload }: SettingsPageProps) {
    const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
    const [showAvatarModal, setShowAvatarModal] = useState(false);
    const [showDeletePortfolioConfirm, setShowDeletePortfolioConfirm] = useState(false);
    const [deletePortfolioTarget, setDeletePortfolioTarget] = useState<{ id: number; name: string } | null>(null);
    const [deletingPortfolio, setDeletingPortfolio] = useState(false);
    const [deletePassword, setDeletePassword] = useState("");
    const [showDeletePassword, setShowDeletePassword] = useState(false);
    const [deletePasswordError, setDeletePasswordError] = useState("");
    const [shouldReload, setShouldReload] = useState(false);
    const modalRef = useRef<{ close: () => void }>(null);
    const { profile, avatarUrl, updateUsername, uploadAvatar, removeAvatar, clearAvatar, isUpdating } = useProfile();

    const [editUsername, setEditUsername] = useState(profile?.username ?? "");
    const [usernameError, setUsernameError] = useState("");
    const [usernameSaving, setUsernameSaving] = useState(false);

    const [exporting, setExporting] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [importResult, setImportResult] = useState<ImportTransactionsResponse | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [creatingBackup, setCreatingBackup] = useState(false);
    const [showCreateBackupModal, setShowCreateBackupModal] = useState(false);
    const [backupPassword, setBackupPassword] = useState("");
    const [backupPasswordConfirm, setBackupPasswordConfirm] = useState("");
    const [showBackupPassword, setShowBackupPassword] = useState(false);
    const [showBackupPasswordConfirm, setShowBackupPasswordConfirm] = useState(false);
    const [backupPasswordError, setBackupPasswordError] = useState("");

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmNewPassword, setConfirmNewPassword] = useState("");
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
    const [passwordChangeError, setPasswordChangeError] = useState("");
    const [changingPassword, setChangingPassword] = useState(false);

    const [providerStatus, setProviderStatus] = useState<Record<string, ProviderStatus>>({});
    const [providerInputs, setProviderInputs] = useState<Record<string, string>>({});
    const [providerSaving, setProviderSaving] = useState<string | null>(null);
    const [providerMessages, setProviderMessages] = useState<Record<string, { type: "success" | "error"; text: string }>>({});
    const [providerLoading, setProviderLoading] = useState(false);
    const [providerError, setProviderError] = useState<string | null>(null);
    const [revealedExisting, setRevealedExisting] = useState<Record<string, boolean>>({});
    const providerLoadIdRef = useRef(0);

    const PASSWORD_MIN_LENGTH = 8;

    useEffect(() => {
        setEditUsername(profile?.username ?? "");
    }, [profile?.username]);

    useEffect(() => {
        if (activeTab !== "data") {
            setImportResult(null);
        }
    }, [activeTab]);

    useEffect(() => {
        if (activeTab !== "providers") return;
        const id = ++providerLoadIdRef.current;
        setProviderLoading(true);
        setProviderError(null);
        getProviderConfig()
            .then((res) => {
                if (id !== providerLoadIdRef.current) return;
                setProviderStatus(res.providers);
                const inputs: Record<string, string> = {};
                for (const [key, status] of Object.entries(res.providers)) {
                    inputs[key] = status.saved_value ?? "";
                }
                setProviderInputs(inputs);
            })
            .finally(() => {
                if (id === providerLoadIdRef.current) setProviderLoading(false);
            });
    }, [activeTab]);

    const commitUsername = async () => {
        setUsernameError("");
        const trimmed = editUsername.trim();
        if (!trimmed) {
            setUsernameError("Username is required");
            return;
        }
        if (trimmed.length < 3) {
            setUsernameError("Username must be at least 3 characters");
            return;
        }
        if (trimmed.length > 32) {
            setUsernameError("Username must be at most 32 characters");
            return;
        }
        if (trimmed === profile?.username) {
            return;
        }
        setUsernameSaving(true);
        try {
            await updateUsername(trimmed);
        } catch (err) {
            const norm = normalizeError(err, { operation: "update username" });
            setUsernameError(norm.userMessage);
        } finally {
            setUsernameSaving(false);
        }
    };

    const handleDeletePortfolio = async () => {
        setDeletePasswordError("");

        if (!deletePassword) {
            setDeletePasswordError("Password is required");
            return;
        }

        const password = deletePassword;
        setDeletingPortfolio(true);
        try {
            await verifyPassword(password);

            const portfolios = await listPortfolios();
            if (portfolios.length === 0) {
                onNotification?.({ type: "error", message: "No portfolio to delete." });
                setShowDeletePortfolioConfirm(false);
                return;
            }
            if (!deletePortfolioTarget) {
                onNotification?.({ type: "error", message: "No portfolio selected for deletion." });
                setShowDeletePortfolioConfirm(false);
                return;
            }
            const portfolioId = deletePortfolioTarget.id;
            await deletePortfolio(portfolioId);
            invalidateCanonicalPortfolioId();
            try {
                await recordActivity("portfolio_removed", "portfolio", null, {});
            } catch {
                // Activity logging is non-critical.
            }
            window.dispatchEvent(new CustomEvent("activity-recorded"));
            onNotification?.({ type: "success", message: "Portfolio deleted successfully." });
            setShouldReload(true);
            modalRef.current?.close();
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                setDeletePasswordError("Incorrect password");
            } else {
                const norm = normalizeError(err, { operation: "delete portfolio" });
                onNotification?.({ type: "error", message: norm.userMessage });
            }
        } finally {
            setDeletingPortfolio(false);
        }
    };

    const handleModalClose = () => {
        setShowDeletePortfolioConfirm(false);
        setDeletePassword("");
        setShowDeletePassword(false);
        setDeletePasswordError("");
        if (shouldReload) {
            setShouldReload(false);
            window.location.reload();
        }
    };

    const handleExportCsv = useCallback(async () => {
        setExporting(true);
        try {
            const portfolioId = await getCanonicalPortfolioId();
            if (portfolioId === null) {
                onNotification?.({ type: "error", message: "No portfolio found to export." });
                return;
            }
            const { csv, filename } = await exportPortfolioTransactionsCsv(portfolioId);
            const downloadFilename = filename ?? "zanthea-transactions.csv";
            const result = await saveFile({ filename: downloadFilename, content: csv });
            if (result.status === "saved") {
                onNotification?.({ type: "success", message: "Transactions exported successfully." });
            }
        } catch (err) {
            const norm = normalizeError(err, { operation: "export transactions" });
            onNotification?.({ type: "error", message: norm.userMessage });
        } finally {
            setExporting(false);
        }
    }, [onNotification]);

    const handleImportCsv = useCallback(async (csvText: string, importId: string) => {
        setImporting(true);
        setImportResult(null);
        try {
            try {
                const existing = JSON.parse(localStorage.getItem("zanthea.pendingCsvImports") || "[]");
                const list = Array.isArray(existing) ? existing : [];
                const filtered = list.filter((item: any) => item?.importId !== importId);
                filtered.push({ importId, csvText, createdAt: new Date().toISOString() });
                localStorage.setItem("zanthea.pendingCsvImports", JSON.stringify(filtered));
            } catch {
                // Ignore storage failures; import can still proceed.
            }

            const result = await importTransactionsCsv(csvText, importId);
            setImportResult(result);
            if (result.failed === 0) {
                onNotification?.({ type: "success", message: `${result.imported} transactions imported successfully.` });
                await onImportSuccess?.();
            } else {
                onNotification?.({
                    type: "error",
                    message: `${result.imported} transactions imported; ${result.failed} rows failed.`,
                });
            }
            try {
                const existing = JSON.parse(localStorage.getItem("zanthea.pendingCsvImports") || "[]");
                const list = Array.isArray(existing) ? existing : [];
                localStorage.setItem(
                    "zanthea.pendingCsvImports",
                    JSON.stringify(list.filter((item: any) => item?.importId !== importId)),
                );
            } catch {
                // Ignore storage failures.
            }
        } catch (err) {
            const norm = normalizeError(err, { operation: "import transactions" });
            onNotification?.({ type: "error", message: norm.userMessage });
        } finally {
            setImporting(false);
            setImportFile(null);
            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    }, [onNotification, onImportSuccess]);

    const resumedImportRef = useRef(false);
    useEffect(() => {
        if (resumedImportRef.current) return;
        resumedImportRef.current = true;
        let pending: { importId: string; csvText: string } | null = null;
        try {
            const raw = localStorage.getItem("zanthea.pendingCsvImports");
            if (raw) {
                const parsed = JSON.parse(raw);
                const list = Array.isArray(parsed) ? parsed : [];
                const first = list.find((item: any) => typeof item?.importId === "string" && typeof item?.csvText === "string");
                if (first) {
                    pending = { importId: first.importId, csvText: first.csvText };
                }
            }
        } catch {
            pending = null;
        }
        if (pending) {
            void handleImportCsv(pending.csvText, pending.importId);
        }
    }, [handleImportCsv]);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setImportFile(file);
            void (async () => {
                try {
                    const csvText = await file.text();
                    const importId = (typeof crypto !== "undefined" && "randomUUID" in crypto)
                        ? crypto.randomUUID()
                        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                    await handleImportCsv(csvText, importId);
                } catch (err) {
                    const norm = normalizeError(err, { operation: "import transactions" });
                    onNotification?.({ type: "error", message: norm.userMessage });
                }
            })();
        }
    };

    const handleCreateBackup = async () => {
        setBackupPassword("");
        setBackupPasswordConfirm("");
        setBackupPasswordError("");
        setShowCreateBackupModal(true);
    };

    const handleBackupPasswordSubmit = async () => {
        setBackupPasswordError("");
        if (!backupPassword) {
            setBackupPasswordError("Backup password is required");
            return;
        }
        if (backupPassword !== backupPasswordConfirm) {
            setBackupPasswordError("Passwords do not match");
            return;
        }

        setCreatingBackup(true);
        setShowCreateBackupModal(false);

        try {
            const info = await getBackupInfo();
            const result = await createBackup(backupPassword);

            const tempPath = result.temp_path;
            const filename = result.filename || info.default_filename;

            try {
                const saveResult = await invoke<string | null>("save_temp_file", {
                    sourcePath: tempPath,
                    filename,
                    filters: [{ name: "Zanthea Backup", extensions: ["zbk"] }],
                });

                if (saveResult === null) {
                    await cleanupBackupTemp(tempPath);
                    return;
                }

                await cleanupBackupTemp(tempPath);
                onNotification?.({ type: "success", message: "Backup created successfully." });
            } catch (err) {
                const norm = normalizeError(err, { operation: "save backup file" });
                await cleanupBackupTemp(tempPath);
                onNotification?.({
                    type: "error",
                    message: norm.userMessage,
                });
            }
        } catch (err) {
            const norm = normalizeError(err, { operation: "create backup" });
            onNotification?.({ type: "error", message: norm.userMessage });
        } finally {
            setCreatingBackup(false);
            setBackupPassword("");
            setBackupPasswordConfirm("");
        }
    };

    const handleLockVault = async () => {
        if (onLockVault) {
            onLockVault();
        } else {
            try {
                const { lockVault } = await import("@/api/vault");
                await lockVault();
                onNotification?.({ type: "info", message: "App locked." });
            } catch (err) {
                const norm = normalizeError(err, { operation: "lock app" });
                onNotification?.({ type: "error", message: norm.userMessage });
            }
        }
    };

    const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
            await uploadAvatar(file);
        } catch (err) {
            const norm = normalizeError(err, { operation: "update avatar" });
            onNotification?.({ type: "error", message: norm.userMessage });
        }
    };

    const validatePasswordChange = (): string | null => {
        if (!currentPassword) {
            return "Current password is required";
        }
        if (!newPassword) {
            return "New password is required";
        }
        if (newPassword.length < PASSWORD_MIN_LENGTH) {
            return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
        }
        if (newPassword !== confirmNewPassword) {
            return "New passwords do not match";
        }
        return null;
    };

    const handlePasswordChange = async () => {
        setPasswordChangeError("");
        const validationError = validatePasswordChange();
        if (validationError) {
            setPasswordChangeError(validationError);
            return;
        }

        setChangingPassword(true);
        try {
            await changePassword(currentPassword, newPassword);
            onNotification?.({ type: "success", message: "Password changed successfully." });
            setCurrentPassword("");
            setNewPassword("");
            setConfirmNewPassword("");
            handleLockVault();
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                setPasswordChangeError("Current password is incorrect.");
            } else {
                const norm = normalizeError(err, { operation: "change password" });
                setPasswordChangeError(norm.userMessage);
            }
        } finally {
            setChangingPassword(false);
        }
    };

    const renderTabContent = () => (
        <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
            {activeTab === "profile" && renderProfileTab()}
            {activeTab === "data" && renderDataTab()}
            {activeTab === "security" && renderSecurityTab()}
            {activeTab === "providers" && renderProvidersTab()}
        </motion.div>
    );

    const renderProfileTab = () => (
        <div
            className="flex flex-col items-center px-5 pb-8 pt-9 text-center"
            style={{ background: "radial-gradient(ellipse 50% 90% at 50% 0%, rgba(212,175,55,0.10), transparent 70%)" }}
        >
            {/* Avatar */}
            <input
                type="file"
                id="avatar-upload"
                accept="image/*"
                disabled={isUpdating}
                onChange={handleAvatarUpload}
                className="hidden"
            />
            <button
                type="button"
                onClick={() => setShowAvatarModal(true)}
                className="relative flex h-[120px] w-[120px] shrink-0 items-center justify-center overflow-hidden rounded-full transition-transform duration-150 hover:scale-[1.03]"
                style={{
                    border: `1px solid ${GOLD}`,
                    backgroundColor: "rgba(24,24,27,0.9)",
                    boxShadow: "0 0 0 8px rgba(212,175,55,0.06), 0 0 48px rgba(212,175,55,0.2)",
                }}
            >
                {avatarUrl ? (
                    <img
                        src={avatarUrl}
                        alt="Current avatar"
                        onError={clearAvatar}
                        className="h-full w-full object-cover object-center"
                    />
                ) : (
                    <FallbackAvatar username={profile?.username} size={118} />
                )}
            </button>

            {/* Name + badge */}
            <h2
                className="font-display mt-[18px] max-w-full truncate leading-[1.1] text-zinc-50"
                style={{
                    fontSize: "32px",
                    fontWeight: 400,
                    letterSpacing: "-0.01em",
                }}
            >
                {profile?.username || "Your profile"}
            </h2>
            <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-zinc-800/60 px-2.5 py-1 text-[11px] text-zinc-400">
            <ShieldCheck className="h-3 w-3" style={{ color: SAGE }} />
            Premium Investor Profile
        </span>

            {/* Avatar actions */}
            <div className="mt-[18px] flex items-center gap-2">
                <label htmlFor="avatar-upload" className={`${PILL_BTN} cursor-pointer`} style={SAGE_STYLE}>
                    <Upload className="h-3 w-3" />
                    Upload
                </label>
                <button
                    type="button"
                    onClick={removeAvatar}
                    disabled={isUpdating || !avatarUrl}
                    className={`${PILL_BTN} disabled:opacity-35 disabled:hover:translate-y-0`}
                    style={DANGER_STYLE}
                >
                    <X className="h-3 w-3" />
                    Remove
                </button>
            </div>

            {/* Display name */}
            <div className="mt-[22px] w-full max-w-[300px] text-left">
            <span className="mb-1.5 block pl-0.5 text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
                Display name
            </span>
                <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    onBlur={commitUsername}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            commitUsername();
                        }
                    }}
                    disabled={usernameSaving || isUpdating}
                    maxLength={32}
                    className="h-[34px] w-full rounded-[10px] border border-zinc-800/50 bg-white/[0.015] px-3 text-[12.5px] text-zinc-200 outline-none transition-all duration-150 placeholder:text-zinc-700 focus:border-[rgba(140,165,151,0.55)] focus:bg-white/[0.03] disabled:opacity-60"
                />
                <p className="mt-1.5 pl-0.5 text-[11.5px] text-[#8d8b85]">3 to 32 characters, trimmed on save.</p>
                {usernameError && (
                    <p className="mt-2 text-[12px]" style={{ color: NEGATIVE }}>{usernameError}</p>
                )}
            </div>
            <div aria-hidden="true" className="h-20 shrink-0" />
        </div>
    );

    const renderDataTab = () => (
        <>
            {/* Status strip */}
            <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-5 py-3.5">
                <StatusChip icon={Database} label="Stored locally" />
                <StatusChip icon={ShieldCheck} label="Backups encrypted" />
                <StatusChip icon={LockOpen} label="App unlocked" />
            </div>

            <SettingsSection
                title="Transactions"
                description="Move your history in and out of Zanthea as CSV."
            >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <SettingsRow
                        title="Export transactions"
                        description="All transactions as a CSV file."
                        action={
                            <button
                                type="button"
                                onClick={() => { void handleExportCsv(); }}
                                disabled={exporting}
                                className={PILL_BTN}
                                style={SAGE_STYLE}
                            >
                                {exporting ? (
                                    <>
                                        <LoadingCircle className="mr-2 h-3 w-3" barColor="bg-current" />
                                        Exporting
                                    </>
                                ) : (
                                    "Export CSV"
                                )}
                            </button>
                        }
                    />
                    <SettingsRow
                        title="Import transactions"
                        description="Add from a Zanthea CSV."
                        action={
                            <>
                                <input
                                    id="import-csv-input"
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".csv,text/csv"
                                    disabled={importing}
                                    onChange={handleFileSelect}
                                    className="sr-only"
                                />
                                <label
                                    htmlFor="import-csv-input"
                                    className={`${PILL_BTN} max-w-[150px] cursor-pointer ${importing ? "opacity-50" : ""}`}
                                    style={SAGE_STYLE}
                                >
                                    <span className="truncate">{importFile ? importFile.name : "Choose CSV"}</span>
                                </label>
                            </>
                        }
                    />
                </div>

                {importResult && (
                    <div className="mt-3">
                        <ImportResultPanel result={importResult} />
                    </div>
                )}
            </SettingsSection>

            <SettingsSection
                title="Backup"
                description="Encrypted copies of your local data."
            >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <SettingsRow
                        title="Create backup"
                        description="Encrypted copy of local data."
                        action={
                            <button
                                type="button"
                                onClick={handleCreateBackup}
                                disabled={creatingBackup}
                                className={PILL_BTN}
                                style={SAGE_STYLE}
                            >
                                {creatingBackup ? (
                                    <>
                                        <LoadingCircle className="mr-2 h-3 w-3" barColor="bg-current" />
                                        Creating
                                    </>
                                ) : (
                                    "Create"
                                )}
                            </button>
                        }
                    />
                    <SettingsRow
                        title="Restore backup"
                        description="Replace data from a backup."
                        action={
                            <RestoreFlow
                                onNotification={onNotification}
                                onRestoreSuccess={onReload}
                            />
                        }
                    />
                </div>
            </SettingsSection>

            <SettingsSection
                tone="danger"
                title="Danger zone"
                description="Permanent actions. These can't be undone."
            >
                <SettingsRow
                    tone="danger"
                    title="Delete portfolio"
                    description="Removes the portfolio, its transactions, and snapshots."
                    action={
                        <button
                            type="button"
                            onClick={async () => {
                                try {
                                    const portfolios = await listPortfolios();
                                    if (portfolios.length > 0) {
                                        setDeletePortfolioTarget({ id: portfolios[0].id, name: portfolios[0].name ?? "Portfolio" });
                                    }
                                } catch {
                                    // ignore
                                }
                                setShowDeletePortfolioConfirm(true);
                            }}
                            className={PILL_BTN}
                            style={DANGER_STYLE}
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete portfolio
                        </button>
                    }
                />
            </SettingsSection>
        </>
    );

    const renderSecurityTab = () => (
        <>
            <SettingsSection
                title="This session"
                description="Current state of the app on this device."
            >
                <div
                    className="rounded-xl border px-[14px] py-1"
                    style={{ borderColor: "rgba(63,63,70,0.35)", backgroundColor: "rgba(255,255,255,0.015)" }}
                >
                    <InfoRow label="App status" value="Unlocked" valueColor={SAGE} />
                    <InfoRow label="Storage" value="Local, on this device" />
                </div>
            </SettingsSection>

            <SettingsSection
                title="Password"
                description="Change the password required to unlock Zanthea."
            >
                <div className="space-y-4">
                    <PasswordField
                        label="Current password"
                        value={currentPassword}
                        onChange={setCurrentPassword}
                        show={showCurrentPassword}
                        setShow={setShowCurrentPassword}
                        disabled={changingPassword}
                        ariaLabel="Current password"
                    />
                    <PasswordField
                        label="New password"
                        value={newPassword}
                        onChange={setNewPassword}
                        show={showNewPassword}
                        setShow={setShowNewPassword}
                        disabled={changingPassword}
                        ariaLabel="New password input"
                    />
                    <PasswordField
                        label="Confirm new password"
                        value={confirmNewPassword}
                        onChange={setConfirmNewPassword}
                        show={showConfirmNewPassword}
                        setShow={setShowConfirmNewPassword}
                        disabled={changingPassword}
                        ariaLabel="Confirm new password input"
                    />
                </div>

                {passwordChangeError && (
                    <p className="mt-2 text-[12px]" style={{ color: NEGATIVE }}>{passwordChangeError}</p>
                )}

                <button
                    type="button"
                    onClick={handlePasswordChange}
                    disabled={changingPassword}
                    className={PILL_BTN + " mt-4"}
                    style={SAGE_STYLE}
                >
                    {changingPassword ? (
                        <>
                            <LoadingCircle className="mr-2 h-3 w-3" barColor="bg-current" />
                            Changing
                        </>
                    ) : (
                        "Change password"
                    )}
                </button>
            </SettingsSection>

            <SettingsSection
                tone="danger"
                title="Lock"
                description="End this session now."
            >
                <SettingsRow
                    tone="danger"
                    title="Lock app"
                    description="Require your password to continue."
                    action={
                        <button
                            type="button"
                            onClick={handleLockVault}
                            className={PILL_BTN}
                            style={DANGER_STYLE}
                        >
                            Lock app
                        </button>
                    }
                />
            </SettingsSection>
        </>
    );

    const providerDisplayName: Record<string, string> = {
        coingecko: "CoinGecko",
        finnhub: "Finnhub",
        twelve_data: "TwelveData",
        massive: "Massive",
        eodhd: "EODHD",
        logo_dev: "Logo.dev",
    };

    const saveProvider = async (key: string) => {
        const value = (providerInputs[key] ?? "").trim();
        if (!value) {
            setProviderMessages((prev) => ({ ...prev, [key]: { type: "error", text: "Enter a new key to save." } }));
            return;
        }
        setProviderSaving(key);
        setProviderMessages((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
        });
        try {
            await setProviderConfig({ [key]: value });
            const res = await getProviderConfig();
            setProviderStatus(res.providers);
            setProviderInputs((prev) => ({ ...prev, [key]: "" }));
            setProviderMessages((prev) => ({
                ...prev,
                [key]: { type: "success", text: "Saved. Restart Zanthea for the change to take effect." },
            }));
        } catch {
            setProviderMessages((prev) => ({
                ...prev,
                [key]: { type: "error", text: "Save failed." },
            }));
        } finally {
            setProviderSaving(null);
        }
    };

    const clearProvider = async (key: string) => {
        setProviderSaving(key);
        try {
            await setProviderConfig({ [key]: null });
            const res = await getProviderConfig();
            setProviderStatus(res.providers);
            const inputs: Record<string, string> = { ...providerInputs };
            inputs[key] = res.providers[key]?.saved_value ?? "";
            setProviderInputs(inputs);
            setProviderMessages((prev) => ({
                ...prev,
                [key]: { type: "success", text: "Saved credential cleared." },
            }));
        } catch {
            setProviderMessages((prev) => ({
                ...prev,
                [key]: { type: "error", text: "Clear failed." },
            }));
        } finally {
            setProviderSaving(null);
        }
    };
    const renderProviderEntry = (key: string) => {
        const status = providerStatus[key];
        const configured = !!status?.configured;
        const mandatory = !!status?.mandatory;
        const saving = providerSaving === key;
        const message = providerMessages[key];
        const existingRevealed = !!revealedExisting[key];
        return (
            <div key={key} className="rounded-xl border px-[14px] py-3.5" style={{ borderColor: "rgba(63,63,70,0.35)", backgroundColor: "rgba(255,255,255,0.015)" }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="text-[13px] font-medium text-zinc-200">{providerDisplayName[key]}</span>
                        <span
                            className="rounded-full border px-2 py-0.5 text-[10.5px] font-medium"
                            style={{
                                color: mandatory ? "#e4e4e7" : "#8d8b85",
                                borderColor: mandatory ? "rgba(212,175,55,0.35)" : "rgba(63,63,70,0.35)",
                                backgroundColor: mandatory ? "rgba(212,175,55,0.08)" : "rgba(255,255,255,0.015)",
                            }}
                        >
                            {mandatory ? "Mandatory" : "Optional"}
                        </span>
                        <span
                            className="rounded-full border px-2 py-0.5 text-[10.5px] font-medium"
                            style={{
                                color: configured ? SAGE : "#8d8b85",
                                borderColor: configured ? SAGE_BORDER : "rgba(63,63,70,0.35)",
                                backgroundColor: configured ? SAGE_TAB_BG : "rgba(255,255,255,0.015)",
                            }}
                        >
                            {configured ? "Configured" : "Not configured"}
                        </span>
                    </div>
                </div>

                <div className="mt-2.5">
                    <span className="mb-1.5 block pl-0.5 text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
                        Credential
                    </span>
                    <div className="relative">
                        <input
                            type={existingRevealed ? "text" : "password"}
                            value={providerInputs[key] ?? ""}
                            onChange={(e) => setProviderInputs((prev) => ({ ...prev, [key]: e.target.value }))}
                            disabled={saving}
                            placeholder={configured ? "Enter new key to replace" : "API key"}
                            aria-label={`${providerDisplayName[key]} credential`}
                            className="h-[34px] w-full rounded-[10px] border border-zinc-800/50 bg-white/[0.015] px-3 pr-10 text-[12.5px] text-zinc-200 outline-none transition-all duration-150 placeholder:text-zinc-700 focus:border-[rgba(140,165,151,0.55)] focus:bg-white/[0.03] disabled:opacity-60"
                        />
                        <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setRevealedExisting((prev) => ({ ...prev, [key]: !prev[key] }))}
                            disabled={saving}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300 disabled:opacity-40"
                            aria-label="Toggle credential visibility"
                        >
                            {existingRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                    </div>
                </div>

                <div className="mt-3 flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => { void saveProvider(key); }}
                        disabled={saving || !(providerInputs[key] ?? "").trim()}
                        className={PILL_BTN + " shrink-0"}
                        style={SAGE_STYLE}
                    >
                        {saving ? (
                            <>
                                <LoadingCircle className="mr-2 h-3 w-3" barColor="bg-current" />
                                Saving…
                            </>
                        ) : (
                            "Update"
                        )}
                    </button>
                    {!mandatory && (
                        <button
                            type="button"
                            onClick={() => { void clearProvider(key); }}
                            disabled={saving}
                            className={PILL_BTN + " shrink-0"}
                            style={{ color: "#8d8b85", borderColor: "rgba(63,63,70,0.35)" }}
                        >
                            Clear
                        </button>
                    )}
                </div>

                {message && (
                    <p
                        className="mt-2 text-[12px]"
                        style={{ color: message.type === "success" ? SAGE : NEGATIVE }}
                    >
                        {message.text}
                    </p>
                )}
            </div>
        );
    };
    const renderProvidersTab = () => (
        <>
            <SettingsSection title="Market data providers" description="Zanthea uses your own provider credentials, stored locally.">
                <p className="text-[12.5px] leading-relaxed text-[#8d8b85]">
                    Credentials are stored in the local config.json. Saving a value updates the saved credential.
                </p>
            </SettingsSection>

            {providerLoading && (
                <SettingsSection title="Loading" description="Fetching provider configuration.">
                    <div className="flex items-center gap-2 py-2 text-[12.5px] text-[#8d8b85]">
                        <LoadingCircle className="h-3 w-3" barColor="bg-current" />
                        Loading provider configuration…
                    </div>
                </SettingsSection>
            )}

            {providerError && !providerLoading && (
                <SettingsSection title="Error" description="Provider configuration could not be loaded.">
                    <div className="space-y-2">
                        <p className="text-[12.5px]" style={{ color: NEGATIVE }}>{providerError}</p>
                        <button
                            type="button"
                            onClick={() => {
                                const id = ++providerLoadIdRef.current;
                                setProviderLoading(true);
                                setProviderError(null);
                                getProviderConfig()
                                    .then((res) => {
                                        if (id !== providerLoadIdRef.current) return;
                                        setProviderStatus(res.providers);
                                        const inputs: Record<string, string> = {};
                                        for (const [key, status] of Object.entries(res.providers)) {
                                            inputs[key] = status.saved_value ?? "";
                                        }
                                        setProviderInputs(inputs);
                                    })
                                    .catch((err) => {
                                        if (id !== providerLoadIdRef.current) return;
                                        const norm = normalizeError(err, { operation: "load provider config" });
                                        setProviderError(norm.userMessage);
                                    })
                                    .finally(() => {
                                        if (id === providerLoadIdRef.current) setProviderLoading(false);
                                    });
                            }}
                            className={PILL_BTN}
                            style={SAGE_STYLE}
                        >
                            Retry
                        </button>
                    </div>
                </SettingsSection>
            )}

            {!providerLoading && !providerError && (
                <>
                    <SettingsSection title="Required providers" description="CoinGecko, Finnhub, and TwelveData are required for market data.">
                        <div className="space-y-3">
                            {["coingecko", "finnhub", "twelve_data"].map(renderProviderEntry)}
                        </div>
                    </SettingsSection>
                    <SettingsSection title="Optional providers" description="Massive, EODHD, and Logo.dev enhance data and logos.">
                        <div className="space-y-3">
                            {["massive", "eodhd", "logo_dev"].map(renderProviderEntry)}
                        </div>
                    </SettingsSection>
                </>
            )}
        </>
    );

    return (
        <>
            <PageShell
                header={
                    <PageHeader
                        title="Settings"
                        subtitle="Account & system control"
                        bottom={<Divider />}
                    />
                }
            >
                <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-5 pb-28 sm:px-7 sm:pb-28">
                    <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-zinc-800/40 bg-zinc-900/20 transition-colors duration-200 hover:border-zinc-700/60">
                        {/* Tab bar */}
                        <div className="border-b border-white/[0.06] px-4 py-3 sm:px-5">
                            <div className="w-fit">
                                <SegmentedToggle
                                    radius="default"
                                    options={settingsTabs.map((tab) => ({
                                        value: tab.id,
                                        label: tab.label,
                                        icon: tab.icon,
                                    }))}
                                    value={activeTab}
                                    onChange={setActiveTab}
                                />
                            </div>
                        </div>

                        {/* Content: labelled bands, no inner scroll */}
                        <section className="max-h-full min-h-0 overflow-y-auto">{renderTabContent()}</section>
                    </div>
                </div>
            </PageShell>

            {/* Delete modal */}
            {showDeletePortfolioConfirm && (
                <ZantheaModal
                    ref={modalRef}
                    isOpen={showDeletePortfolioConfirm}
                    onClose={handleModalClose}
                    closeDisabled={deletingPortfolio}
                    className="max-w-sm rounded-xl border border-zinc-800/40 bg-zinc-950/95 backdrop-blur-xl"
                >
                    <div className="px-6 pb-5 pt-6 text-center">
                        <div
                            className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full"
                            style={{ border: "1px solid rgba(221,107,98,0.25)", backgroundColor: "rgba(221,107,98,0.08)" }}
                        >
                            <Trash2 className="h-4 w-4" style={{ color: NEGATIVE }} />
                        </div>
                        <h3 className="text-[14px] font-semibold text-zinc-100">
                            Delete portfolio
                        </h3>
                        <p className="mt-2.5 text-[13px] leading-relaxed text-[#8d8b85]">
                            This will permanently delete {deletePortfolioTarget?.name ?? "this portfolio"}, all its transactions, and historical snapshots. This action cannot be undone.
                        </p>
                    </div>

                    <div className="mx-6 h-px bg-white/[0.06]" />

                    <div className="px-6 py-4">
                        <label className="mb-1.5 block text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
                            Current password
                        </label>
                        <div className="relative">
                            <input
                                type={showDeletePassword ? "text" : "password"}
                                value={deletePassword}
                                onChange={(e) => setDeletePassword(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !deletingPortfolio && deletePassword) {
                                        void handleDeletePortfolio();
                                    }
                                }}
                                disabled={deletingPortfolio}
                                placeholder="Enter your password"
                                aria-label="Current password for deletion"
                                className="h-[34px] w-full rounded-[10px] border border-zinc-800/50 bg-white/[0.015] px-3 pr-10 text-[12.5px] text-zinc-200 outline-none transition-all duration-150 placeholder:text-zinc-700 focus:border-[rgba(140,165,151,0.55)] focus:bg-white/[0.03] disabled:opacity-60"
                            />
                            <button
                                type="button"
                                tabIndex={-1}
                                onClick={() => setShowDeletePassword(!showDeletePassword)}
                                disabled={deletingPortfolio}
                                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300 disabled:opacity-40"
                            >
                                {showDeletePassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                        </div>
                        {deletePasswordError && (
                            <p className="mt-1.5 text-[12px]" style={{ color: NEGATIVE }}>{deletePasswordError}</p>
                        )}
                    </div>

                    <div className="flex flex-col gap-2 px-6 pb-6 pt-2">
                        <button
                            onClick={handleDeletePortfolio}
                            disabled={deletingPortfolio || !deletePassword}
                            className="flex h-10 w-full items-center justify-center rounded-lg text-[13px] font-semibold transition-colors duration-150 disabled:opacity-50"
                            style={{
                                color: NEGATIVE,
                                border: "1px solid rgba(221,107,98,0.18)",
                                backgroundColor: "rgba(221,107,98,0.08)",
                            }}
                        >
                            {deletingPortfolio ? "Deleting" : "Permanently delete"}
                        </button>
                        <button
                            onClick={handleModalClose}
                            disabled={deletingPortfolio}
                            className="flex h-10 w-full items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.02] text-[13px] font-medium text-zinc-400 transition-colors duration-150 hover:bg-white/[0.05] hover:text-zinc-200 disabled:opacity-50"
                        >
                            Cancel
                        </button>
                    </div>
                </ZantheaModal>
            )}

            {/* Avatar modal */}
            {showAvatarModal && (
                <AvatarModal avatar={avatarUrl} username={profile?.username} onClose={() => setShowAvatarModal(false)} />
            )}

            {/* Create backup modal */}
            {showCreateBackupModal && (
                <ZantheaModal
                    isOpen={showCreateBackupModal}
                    onClose={() => setShowCreateBackupModal(false)}
                    className="max-w-sm"
                >
                    <div className="p-6">
                        <h3 className="text-[14px] font-semibold text-zinc-100">
                            Create backup
                        </h3>
                        <div className="mt-3">
                            <p className="text-[13px] leading-relaxed text-[#8d8b85]">
                                Choose a password for this backup file. This password is separate from
                                your app password and will be required to restore the backup.
                            </p>

                            <div className="mt-4 space-y-3.5">
                                <div>
                                    <label className="mb-1.5 block text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
                                        Backup password
                                    </label>
                                    <div className="relative">
                                        <input
                                            type={showBackupPassword ? "text" : "password"}
                                            value={backupPassword}
                                            onChange={(e) => setBackupPassword(e.target.value)}
                                            disabled={creatingBackup}
                                            placeholder="Enter a password for this backup"
                                            className="h-10 w-full rounded-[8px] border border-zinc-800/50 bg-white/[0.03] px-3.5 pr-10 text-[13px] text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[rgba(140,165,151,0.55)]"
                                        />
                                        <button
                                            type="button"
                                            tabIndex={-1}
                                            onClick={() => setShowBackupPassword(!showBackupPassword)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300"
                                        >
                                            {showBackupPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <label className="mb-1.5 block text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
                                        Confirm password
                                    </label>
                                    <div className="relative">
                                        <input
                                            type={showBackupPasswordConfirm ? "text" : "password"}
                                            value={backupPasswordConfirm}
                                            onChange={(e) => setBackupPasswordConfirm(e.target.value)}
                                            disabled={creatingBackup}
                                            placeholder="Re-enter the backup password"
                                            className="h-10 w-full rounded-[8px] border border-zinc-800/50 bg-white/[0.03] px-3.5 pr-10 text-[13px] text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-[rgba(140,165,151,0.55)]"
                                        />
                                        <button
                                            type="button"
                                            tabIndex={-1}
                                            onClick={() => setShowBackupPasswordConfirm(!showBackupPasswordConfirm)}
                                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-zinc-300"
                                        >
                                            {showBackupPasswordConfirm ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {backupPasswordError && (
                                <p className="mt-2.5 text-[12px]" style={{ color: NEGATIVE }}>{backupPasswordError}</p>
                            )}
                        </div>

                        <div className="mt-4 h-px bg-white/[0.06]" />
                        <div className="mt-4 flex flex-col gap-2">
                            <button
                                onClick={handleBackupPasswordSubmit}
                                disabled={creatingBackup || !backupPassword}
                                className="flex h-10 w-full items-center justify-center rounded-lg text-[13px] font-semibold transition-colors duration-150 disabled:opacity-50"
                                style={{
                                    color: "#E4DFD1",
                                    border: `1px solid ${GOLD}`,
                                    backgroundColor: "rgba(212,175,55,0.12)",
                                }}
                            >
                                {creatingBackup ? (
                                    <>
                                        <LoadingCircle className="mr-2 h-3 w-3" barColor="bg-current" />
                                        Creating
                                    </>
                                ) : (
                                    "Create backup"
                                )}
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowCreateBackupModal(false)}
                                disabled={creatingBackup}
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
}

function ImportResultPanel({
                               result,
                           }: {
    result: ImportTransactionsResponse;
}) {
    const hasErrors = result.errors.length > 0;

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-3"
        >
            <div className="rounded-lg border border-zinc-800/40 bg-zinc-900/30 px-4 py-3">
                <p className="text-[13px] font-semibold text-zinc-200">
                    {result.failed === 0
                        ? `${result.imported} transactions imported`
                        : `${result.imported} imported ${result.failed} failed`}
                </p>
            </div>

            {hasErrors && (
                <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-1.5"
                >
                    {result.errors.map((error, idx) => (
                        <ErrorRow key={idx} error={error} delay={idx * 0.03} />
                    ))}
                </motion.div>
            )}
        </motion.div>
    );
}

function ErrorRow({ error, delay }: { error: ImportError; delay: number }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, delay, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-md border border-red-900/30 bg-red-950/20 px-3 py-2"
        >
            <p className="text-[12px] text-zinc-300">
                Row {error.row}
                {error.field ? ` ${error.field}` : ""}
            </p>
            <p className="mt-0.5 text-[12px] text-red-300">{error.message}</p>
        </motion.div>
    );
}