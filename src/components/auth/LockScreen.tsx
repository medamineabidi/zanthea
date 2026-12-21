import { useState, useEffect, useId, useRef } from "react";
import { Eye, EyeOff, ChevronDown } from "lucide-react";
import { PasswordInput } from "./PasswordInput";
import { useProfile } from "@/context/ProfileContext";
import { FallbackAvatar } from "@/components/shared/FallbackAvatar";
import { getProviderConfig, setProviderConfig } from "@/api/config";

interface LockScreenProps {
    state: "loading" | "create" | "locked" | "unlocked";
    error?: string | null;
    onUnlock: (password: string) => Promise<boolean>;
    onCreate: (username: string, password: string) => Promise<boolean>;
    /** Optional — the "Restore from backup" link only renders when this is provided and state is "create". */
    onRestore?: () => void;
}

/**
 * ZANTHEA — THE VERTICAL RULE
 *
 * One hairline splits the screen. The brand lives on the left permanently,
 * with a quiet rotating motto. Identity (when known) sits in the same left
 * column. The right side is just the work: title, subtitle, fields.
 *
 *   obsidian   #060606   page background
 *   gold       #D4AF37   primary metal / accent
 *   brass      #B8873E   secondary metal
 *   ivory      #E4DFD1   field text
 *   stone      #8a7d60   labels / secondary text (lifted from #6b6047 for contrast)
 *   dim        #6f6755   placeholders (lifted from #4a4638 for contrast)
 *   error      #C97A7A   error state
 */

const NEW_VAULT_MOTTOS: string[] = [
    "What compounds in silence, compounds best.",
    "Patience is the rarest currency.",
    "Wealth, unhurried.",
    "Built for the long, quiet run.",
    "Every workspace starts empty. That's the point.",
];

const RETURNING_VAULT_MOTTOS: string[] = [
    "Private capital, quietly kept.",
    "Held for you. Shown to no one.",
    "Kept close. Held long.",
    "Nothing here leaves this device.",
    "Still exactly where you left it.",
];

function useRandomLine(lines: string[]) {
    const [line] = useState(() => lines[Math.floor(Math.random() * lines.length)]);
    return line;
}

/** Injects the aurora keyframes once, on first mount. No fonts touched here. */
function useAuroraStyles() {
    useState(() => {
        if (typeof document === "undefined") return null;
        if (!document.getElementById("zanthea-aurora-keyframes-v2")) {
            const style = document.createElement("style");
            style.id = "zanthea-aurora-keyframes-v2";
            style.textContent = `
        @keyframes zanthea-drift-1 {
          0%   { transform: translate(0%, 0%) rotate(0deg) scale(1); }
          33%  { transform: translate(14%, -10%) rotate(18deg) scale(1.15); }
          66%  { transform: translate(-10%, 12%) rotate(-12deg) scale(0.92); }
          100% { transform: translate(0%, 0%) rotate(0deg) scale(1); }
        }
        @keyframes zanthea-drift-2 {
          0%   { transform: translate(0%, 0%) rotate(0deg) scale(1); }
          50%  { transform: translate(-16%, 10%) rotate(-20deg) scale(1.2); }
          100% { transform: translate(0%, 0%) rotate(0deg) scale(1); }
        }
        @keyframes zanthea-drift-3 {
          0%   { transform: translate(0%, 0%) scale(1); opacity: 0.35; }
          50%  { transform: translate(10%, -14%) scale(1.3); opacity: 1; }
          100% { transform: translate(0%, 0%) scale(1); opacity: 0.35; }
        }

        @media (prefers-reduced-motion: reduce) {
          .zanthea-blob { animation: none !important; }
        }
      `;
            document.head.appendChild(style);
        }
        return null;
    });
}

/** The soft, moving background glow. Purely decorative — aria-hidden. */
function AuroraBackground() {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[-20%] z-0 opacity-[0.22]"
            style={{ filter: "blur(110px)", mixBlendMode: "screen" }}
        >
            <div
                className="zanthea-blob absolute rounded-full"
                style={{
                    top: "-15%",
                    left: "5%",
                    width: "55%",
                    height: "55%",
                    background: "radial-gradient(circle, #4C7A8C 0%, transparent 70%)",
                    animation: "zanthea-drift-1 18s ease-in-out infinite",
                }}
            />
            <div
                className="zanthea-blob absolute rounded-full"
                style={{
                    bottom: "-20%",
                    right: "-5%",
                    width: "50%",
                    height: "50%",
                    background: "radial-gradient(circle, #5C6B3F 0%, transparent 72%)",
                    animation: "zanthea-drift-2 24s ease-in-out infinite",
                }}
            />
            <div
                className="zanthea-blob absolute rounded-full"
                style={{
                    top: "38%",
                    left: "42%",
                    width: "32%",
                    height: "32%",
                    background: "radial-gradient(circle, #D4AF37 0%, transparent 74%)",
                    animation: "zanthea-drift-3 12s ease-in-out infinite",
                }}
            />
        </div>
    );
}

/** Thin gold line with a small diamond — separates the logo from the motto (create state only). */
function Ornament() {
    return (
        <div aria-hidden="true" className="flex w-[200px] items-center gap-3">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#B8873E]" />
            <div className="h-1.5 w-1.5 rotate-45 bg-[#D4AF37]" />
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#B8873E]" />
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Create-workspace form                                              */
/* ------------------------------------------------------------------ */

const PASSWORD_MIN_LENGTH = 8;

/**
 * Every provider the app can talk to. Add a row here and it shows up in the
 * form, the validation and the saved config — nothing else to touch.
 * `id` must match the key that setProviderConfig / getProviderConfig use.
 */
const PROVIDERS = [
    { id: "coingecko", label: "CoinGecko", required: true },
    { id: "finnhub", label: "Finnhub", required: true },
    { id: "twelve_data", label: "TwelveData", required: true },
    { id: "massive", label: "Massive", required: false },
    { id: "eodhd", label: "EODHD", required: false },
    { id: "logo_dev", label: "Logo.dev token", required: false },
] as const;

const REQUIRED = PROVIDERS.filter((p) => p.required);
const OPTIONAL = PROVIDERS.filter((p) => !p.required);

/** The one text-field pattern used everywhere: small label, hairline underline, optional reveal toggle. */
interface FieldProps {
    label: string;
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    /** Small brass note on the label line, e.g. "Required". */
    tag?: string;
    /** Masks the value and adds the eye toggle. */
    secret?: boolean;
    disabled?: boolean;
    autoFocus?: boolean;
}

function Field({ label, value, onChange, placeholder, tag, secret = false, disabled, autoFocus }: FieldProps) {
    const id = useId();
    const [shown, setShown] = useState(false);

    return (
        <div>
            <label htmlFor={id} className="mb-1 flex items-baseline justify-between text-[10px] uppercase tracking-[0.2em] text-[#8a7d60]">
                <span>{label}</span>
                {tag && <span className="tracking-[0.12em] text-[#B8873E]">{tag}</span>}
            </label>
            <div className="flex h-[34px] items-center gap-2 border-b border-[#B8873E]/25 transition-colors focus-within:border-[#D4AF37]/70">
                <input
                    id={id}
                    autoFocus={autoFocus}
                    disabled={disabled}
                    type={secret && !shown ? "password" : "text"}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full min-w-0 bg-transparent font-ui text-[17px] font-light text-[#E4DFD1] outline-none placeholder:text-[#6f6755]"
                    style={{ caretColor: "#D4AF37" }}
                />
                {secret && (
                    <button
                        type="button"
                        disabled={disabled}
                        aria-label={shown ? `Hide ${label}` : `Show ${label}`}
                        aria-pressed={shown}
                        onClick={() => setShown((s) => !s)}
                        className="text-[#8a7d60] transition hover:text-[#D4AF37] focus:outline-none focus-visible:text-[#D4AF37]"
                    >
                        {shown ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                )}
            </div>
        </div>
    );
}

/** A provider already supplied by the environment — one quiet line instead of a field. */
function EnvRow({ label }: { label: string }) {
    return (
        <div>
            <p className="mb-1 text-[10px] uppercase tracking-[0.2em] text-[#8a7d60]">{label}</p>
            <div className="flex h-[34px] items-center gap-2.5 border-b border-[#B8873E]/10 font-ui text-[13px] text-[#8a7d60]">
                <span aria-hidden="true" className="h-[5px] w-[5px] rounded-full bg-[#D4AF37]" />
                Configured via environment
            </div>
        </div>
    );
}

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

function useReducedMotion() {
    const [reduced] = useState(
        () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    );
    return reduced;
}

interface RevealProps {
    /** Is this item's step the visible one? */
    active: boolean;
    /** Which way it leaves/arrives from: -1 = left, 1 = right. */
    side: -1 | 1;
    /** Position in the cascade; later items arrive a beat after earlier ones. */
    i: number;
    reduced: boolean;
    /** Zero the parent's space-y margin (used by the collapsible block). */
    flush?: boolean;
    children: React.ReactNode;
}

/**
 * One piece of a step. Arriving: fades/slides/un-blurs in on a stagger.
 * Leaving: a quick, un-staggered fade the other way. Pure transitions on
 * props, so nothing unmounts and nothing can get stuck invisible.
 */
function Reveal({ active, side, i, reduced, flush, children }: RevealProps) {
    const delay = 90 + i * 60;
    const style: React.CSSProperties = reduced
        ? { opacity: active ? 1 : 0, transition: "opacity 120ms linear" }
        : active
            ? {
                opacity: 1,
                transform: "translateX(0)",
                filter: "blur(0px)",
                transition: `opacity 600ms ${EASE} ${delay}ms, transform 700ms ${EASE} ${delay}ms, filter 600ms ${EASE} ${delay}ms`,
            }
            : {
                opacity: 0,
                transform: `translateX(${side * 28}px)`,
                filter: "blur(6px)",
                transition: "opacity 200ms ease-in, transform 260ms ease-in, filter 200ms ease-in",
            };
    return (
        <div style={{ ...style, ...(flush ? { marginTop: 0 } : null), willChange: "opacity, transform, filter" }}>
            {children}
        </div>
    );
}

const ctaCls =
    "font-display text-[17px] italic text-[#D4AF37] border-b border-[#D4AF37] pb-0.5 transition hover:text-[#E9CB7A] hover:border-[#E9CB7A] disabled:opacity-40";
const backCls = "font-ui text-[12px] italic text-[#8a7d60] transition hover:text-[#D4AF37] disabled:opacity-40";

interface CreateVaultFormProps {
    error?: string | null;
    disabled: boolean;
    onSubmit: (username: string, password: string) => Promise<boolean>;
}

function CreateVaultForm({ error, disabled, onSubmit }: CreateVaultFormProps) {
    const [step, setStep] = useState<1 | 2>(1);
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [keys, setKeys] = useState<Record<string, string>>({});
    const [envStatus, setEnvStatus] = useState<Record<string, boolean>>({});
    const [showOptional, setShowOptional] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);

    const reduced = useReducedMotion();
    const panel1 = useRef<HTMLDivElement>(null);
    const panel2 = useRef<HTMLDivElement>(null);
    const firstRun = useRef(true);

    useEffect(() => {
        getProviderConfig()
            .then((res) => {
                const status: Record<string, boolean> = {};
                for (const [k, v] of Object.entries(res.providers)) {
                    status[k] = v.source === "environment";
                }
                setEnvStatus(status);
            })
            .catch(() => {});
    }, []);

    /** After a step change, put the cursor in the new step's first field (autoFocus covers the very first render). */
    useEffect(() => {
        if (firstRun.current) {
            firstRun.current = false;
            return;
        }
        const el = (step === 1 ? panel1 : panel2).current?.querySelector("input");
        const t = window.setTimeout(() => el?.focus({ preventScroll: true }), 200);
        return () => window.clearTimeout(t);
    }, [step]);

    const setKey = (id: string, v: string) => setKeys((prev) => ({ ...prev, [id]: v }));

    /** Returns an error message, or null when step 1 is fine. */
    const validateAccount = (): string | null => {
        const name = username.trim();
        if (!name) return "Username is required";
        if (name.length < 3) return "Username must be at least 3 characters";
        if (name.length > 32) return "Username must be at most 32 characters";
        if (!password) return "Password is required";
        if (password.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
        if (password !== confirm) return "Passwords do not match";
        return null;
    };

    /** Returns an error message, or null when every required key is present (or comes from the environment). */
    const validateProviders = (): string | null => {
        for (const p of REQUIRED) {
            if (!envStatus[p.id] && !(keys[p.id] ?? "").trim()) return `${p.label} API key is required`;
        }
        return null;
    };

    const handleContinue = (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const problem = validateAccount();
        if (problem) return setValidationError(problem);
        setValidationError(null);
        setStep(2);
    };

    const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setValidationError(null);

        const problem = validateAccount() ?? validateProviders();
        if (problem) return setValidationError(problem);

        try {
            const payload = Object.fromEntries(
                PROVIDERS.map((p) => {
                    const v = (keys[p.id] ?? "").trim();
                    return [p.id, p.required ? v : v || null];
                }),
            ) as Parameters<typeof setProviderConfig>[0];
            await setProviderConfig(payload);
        } catch {
            return setValidationError("Failed to save provider configuration");
        }

        await onSubmit(username.trim(), password);
    };

    const goBack = () => {
        setValidationError(null);
        setStep(1);
    };

    const renderProvider = (p: (typeof PROVIDERS)[number]) =>
        envStatus[p.id] ? (
            <EnvRow key={p.id} label={p.label} />
        ) : (
            <Field
                key={p.id}
                label={p.label}
                tag={p.required ? "Required" : undefined}
                placeholder={p.required ? "Paste API key" : "Optional"}
                value={keys[p.id] ?? ""}
                onChange={(v) => setKey(p.id, v)}
                secret
                disabled={disabled}
            />
        );

    const on1 = step === 1;
    const on2 = step === 2;
    const message = validationError ?? error;

    /**
     * Both steps stay mounted and cross-fade. The visible one is in normal flow (so the layout is exactly
     * what it was before); the hidden one is pulled out of flow and out of the tab order.
     */
    const panelStyle = (active: boolean): React.CSSProperties => ({
        position: active ? "relative" : "absolute",
        ...(active ? null : { top: 0, left: 0, right: 0 }),
        visibility: active ? "visible" : "hidden",
        pointerEvents: active ? "auto" : "none",
        transition: active ? "visibility 0s" : "visibility 0s linear 280ms",
    });

    return (
        <>
            {/* step indicator stays put, so its gold highlight eases between steps */}
            <div
                className="flex items-center gap-3 text-[10px] uppercase tracking-[0.22em] text-[#8a7d60]"
                aria-label={`Step ${step} of 2`}
            >
                <span className={`transition-colors duration-500 ${step === 1 ? "text-[#D4AF37]" : ""}`}>01 Account</span>
                <span aria-hidden="true" className="h-px w-7 bg-[#B8873E]/40" />
                <span className={`transition-colors duration-500 ${step === 2 ? "text-[#D4AF37]" : ""}`}>02 Providers</span>
            </div>

            <div className="relative mt-4">
                {/* ---------------- step 1: account ---------------- */}
                <div ref={panel1} style={panelStyle(on1)} aria-hidden={!on1}>
                    <Reveal active={on1} side={-1} i={0} reduced={reduced}>
                        <div className="mb-8">
                            <h1 className="font-ui text-[15px] font-normal uppercase tracking-[0.2em] text-[#EDE8DD]">Create workspace</h1>
                            <p className="mt-2 max-w-[340px] font-ui text-[13px] italic leading-relaxed text-[#8D8A82]">
                                Set a username and password to encrypt your holdings — stored locally, visible only to you.
                            </p>
                        </div>
                    </Reveal>

                    <form onSubmit={handleContinue} className="space-y-5" noValidate>
                        <Reveal active={on1} side={-1} i={1} reduced={reduced}>
                            <Field autoFocus label="Username" placeholder="Choose a name for this workspace" value={username} onChange={setUsername} disabled={disabled} />
                        </Reveal>
                        <Reveal active={on1} side={-1} i={2} reduced={reduced}>
                            <Field secret label="Password" placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`} value={password} onChange={setPassword} disabled={disabled} />
                        </Reveal>
                        <Reveal active={on1} side={-1} i={3} reduced={reduced}>
                            <Field secret label="Confirm password" placeholder="Repeat your password" value={confirm} onChange={setConfirm} disabled={disabled} />
                        </Reveal>
                        <Reveal active={on1} side={-1} i={4} reduced={reduced}>
                            <div className="pt-2">
                                <button type="submit" disabled={disabled} className={ctaCls}>
                                    Continue
                                </button>
                            </div>
                        </Reveal>

                        {on1 && message && (
                            <p role="alert" className="font-ui text-sm italic text-[#C97A7A]">
                                {message}
                            </p>
                        )}
                    </form>
                </div>

                {/* ---------------- step 2: providers ---------------- */}
                <div ref={panel2} style={panelStyle(on2)} aria-hidden={!on2}>
                    <Reveal active={on2} side={1} i={0} reduced={reduced}>
                        <div className="mb-8">
                            <h1 className="font-ui text-[15px] font-normal uppercase tracking-[0.2em] text-[#EDE8DD]">Connect data providers</h1>
                            <p className="mt-2 max-w-[340px] font-ui text-[13px] italic leading-relaxed text-[#8D8A82]">
                                Three providers power prices and history. Add their keys to finish.
                            </p>
                        </div>
                    </Reveal>

                    <form onSubmit={handleCreate} className="space-y-5" noValidate>
                        {REQUIRED.map((p, idx) => (
                            <Reveal key={p.id} active={on2} side={1} i={idx + 1} reduced={reduced}>
                                {renderProvider(p)}
                            </Reveal>
                        ))}

                        <Reveal active={on2} side={1} i={REQUIRED.length + 1} reduced={reduced}>
                            <button
                                type="button"
                                aria-expanded={showOptional}
                                onClick={() => setShowOptional((s) => !s)}
                                className="flex w-full items-center justify-between border-t border-[#B8873E]/20 py-3.5 text-[10px] uppercase tracking-[0.2em] text-[#8a7d60] transition hover:text-[#D4AF37]"
                            >
                                <span>
                                    Optional providers <span className="ml-1 tracking-[0.1em] text-[#6f6755]">{OPTIONAL.length}</span>
                                </span>
                                <ChevronDown
                                    size={14}
                                    className={`transition-transform duration-300 motion-reduce:transition-none ${showOptional ? "rotate-180" : ""}`}
                                />
                            </button>
                        </Reveal>

                        {/* animated collapse: grid rows 0fr -> 1fr, fields stay mounted so typed values survive */}
                        <Reveal active={on2} side={1} i={REQUIRED.length + 1} reduced={reduced} flush>
                            <div
                                className="grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-out motion-reduce:transition-none"
                                style={{
                                    gridTemplateRows: showOptional ? "1fr" : "0fr",
                                    opacity: showOptional ? 1 : 0,
                                    visibility: showOptional ? "visible" : "hidden",
                                }}
                            >
                                <div className="overflow-hidden">
                                    <div className="space-y-5 pt-5">{OPTIONAL.map(renderProvider)}</div>
                                </div>
                            </div>
                        </Reveal>

                        <Reveal active={on2} side={1} i={REQUIRED.length + 2} reduced={reduced}>
                            <p className="font-ui text-[11px] leading-relaxed text-[#8a7d60]">
                                Keys are encrypted with your password and never leave this device. You can add or change them later in Settings.
                            </p>
                        </Reveal>

                        <Reveal active={on2} side={1} i={REQUIRED.length + 3} reduced={reduced}>
                            <div className="flex items-baseline gap-7 pt-2">
                                <button type="submit" disabled={disabled} className={ctaCls}>
                                    Create workspace
                                </button>
                                <button type="button" disabled={disabled} onClick={goBack} className={backCls}>
                                    Back
                                </button>
                            </div>
                        </Reveal>

                        {on2 && message && (
                            <p role="alert" className="font-ui text-sm italic text-[#C97A7A]">
                                {message}
                            </p>
                        )}
                    </form>
                </div>
            </div>
        </>
    );
}

/* ------------------------------------------------------------------ */
/*  Lock screen                                                        */
/* ------------------------------------------------------------------ */

export function LockScreen({ state, error, onUnlock, onCreate, onRestore }: LockScreenProps) {
    useAuroraStyles();

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [displayError, setDisplayError] = useState<string | null>(error ?? null);

    const newVaultMotto = useRandomLine(NEW_VAULT_MOTTOS);
    const returningMotto = useRandomLine(RETURNING_VAULT_MOTTOS);

    const { profile, avatarUrl, clearAvatar } = useProfile();
    const showIdentity = state !== "create" && !!profile?.username;

    const handleSubmit = async (password: string) => {
        setIsSubmitting(true);
        setDisplayError(null);
        try {
            if (state === "create") return;
            const success = await onUnlock(password);
            if (!success) {
                setDisplayError("Wrong password. Please try again.");
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleCreate = async (username: string, password: string) => {
        setIsSubmitting(true);
        setDisplayError(null);
        try {
            return await onCreate(username, password);
        } finally {
            setIsSubmitting(false);
        }
    };

    const title = state === "loading" ? "Opening workspace" : "Unlock workspace";
    const subtitle = state === "loading" ? "Verifying your credentials." : "Enter your password to continue.";

    return (
        <main className="absolute inset-0 flex overflow-hidden bg-[#060606]">
            <AuroraBackground />

            {/* vertical hairline */}
            <div className="absolute inset-y-0 left-[40%] z-10 w-px bg-gradient-to-b from-transparent via-[#B8873E]/45 to-transparent" />

            {/* left column */}
            <div className="relative z-10 flex h-full w-[40%] flex-col p-16">
                {state === "create" ? (
                    // ---- no workspace yet: the brand IS the moment ----
                    <>
                        <div className="flex flex-1 flex-col justify-center">
                            <div className="flex items-baseline">
                                <span className="font-display text-[92px] font-normal leading-[0.75] text-[#D4AF37]">Z</span>
                                <span className="ml-1.5 font-display text-2xl tracking-[0.3em] text-[#EDE8DD]">ANTHEA</span>
                            </div>
                            <div className="mt-9">
                                <Ornament />
                            </div>
                            <p className="mt-6 max-w-[300px] font-display text-[19px] font-light italic leading-relaxed text-[#a89c88]">
                                "{newVaultMotto}"
                            </p>
                        </div>
                        <p className="font-ui text-[9px] uppercase tracking-[0.22em] text-[#8a7d60]">
                            Local only · Encrypted · Yours
                        </p>
                    </>
                ) : (
                    // ---- workspace exists: small brand, quiet welcome ----
                    <>
                        <span className="font-display text-base font-normal tracking-[0.3em] text-[#EDE8DD]">ZANTHEA</span>

                        <div className="flex flex-1 flex-col justify-center gap-7">
                            {showIdentity && (
                                <div className="flex items-center gap-5">
                                    {/* flat double hairline ring — no glow, no gradient */}
                                    <div className="relative h-[100px] w-[100px] shrink-0">
                                        <div className="absolute inset-0 rounded-full border border-[#B8873E]/30" />
                                        <div className="absolute inset-[6px] overflow-hidden rounded-full border border-[#B8873E]/70">
                                            {avatarUrl ? (
                                                <img
                                                    src={avatarUrl}
                                                    alt={profile?.username ?? "avatar"}
                                                    onError={clearAvatar}
                                                    className="h-full w-full object-cover object-center"
                                                />
                                            ) : (
                                                <FallbackAvatar username={profile?.username} size={100} />
                                            )}
                                        </div>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-display text-[15px] font-light italic text-[#8a7d60]">Welcome back</p>
                                        <p className="break-words font-display text-[35px] leading-[1.15] text-[#EDE8DD]">{profile?.username}</p>
                                    </div>
                                </div>
                            )}
                        </div>

                        <p className="max-w-[260px] font-display text-[17px] italic leading-relaxed text-[#8a7d60]">
                            {returningMotto}
                        </p>
                    </>
                )}
            </div>

            {/* right column — the work */}
            <div className="relative z-10 flex h-full w-[60%] flex-col justify-center overflow-y-auto px-24 py-10">
                {/* create state renders its own header (it changes per step) */}
                {state !== "create" && (
                    <div className="mb-9">
                        <h1 className="font-ui text-[15px] font-normal uppercase tracking-[0.2em] text-[#EDE8DD]">{title}</h1>
                        <p className="mt-2 max-w-[320px] font-ui text-[13px] italic text-[#8D8A82]">{subtitle}</p>
                    </div>
                )}

                <div className={state === "create" ? "w-full max-w-[360px]" : "max-w-[300px]"}>
                    {state === "create" ? (
                        <CreateVaultForm disabled={isSubmitting} error={displayError} onSubmit={handleCreate} />
                    ) : state === "loading" ? (
                        <div className="h-px w-full overflow-hidden bg-[#201e19]">
                            <div className="h-full w-1/3 animate-pulse bg-gradient-to-r from-transparent via-[#D4AF37]/60 to-transparent" />
                        </div>
                    ) : (
                        <PasswordInput onSubmit={handleSubmit} error={!!displayError} disabled={isSubmitting} submitLabel="Unlock" />
                    )}

                    {displayError && state !== "create" && (
                        <p className="mt-4 font-ui text-sm italic text-[#C97A7A]">{displayError}</p>
                    )}

                    {state === "create" && onRestore && (
                        <div className="mt-8 flex flex-col items-center gap-3 pt-4">
                            <div className="h-px w-full max-w-[260px] bg-white/[0.06]" />
                            <div className="flex items-center gap-2 text-center">
                                <span className="font-ui text-[12px] italic text-[#8a7d60]">
                                    Already have a Zanthea backup?
                                </span>
                                <button
                                    type="button"
                                    onClick={onRestore}
                                    className="font-ui text-[12px] font-semibold italic text-[#D4AF37] underline decoration-[#D4AF37]/50 underline-offset-2 transition hover:text-[#E9CB7A] hover:decoration-[#E9CB7A] decoration-2"
                                >
                                    Restore an existing profile
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </main>
    );
}