import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

interface PasswordInputProps {
    onSubmit: (p: string) => void;
    error: boolean;
    disabled?: boolean;
    submitLabel?: string;
}

export function PasswordInput({ onSubmit, error, disabled, submitLabel = "Unlock" }: PasswordInputProps) {
    const [password, setPassword] = useState("");
    const [show, setShow] = useState(false);

    return (
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(password); }}>
            <label className="mb-2 block text-[10px] uppercase tracking-[0.2em] text-[#6b6047]">Password</label>
            <div
                className={`flex items-center gap-2 border-b pb-2 transition-colors ${
                    error ? "border-[#C97A7A]/70" : "border-[#B8873E]/20 focus-within:border-[#D4AF37]/70"
                }`}
            >
                <input
                    autoFocus
                    disabled={disabled}
                    type={show ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your portfolio password"
                    className="w-full bg-transparent font-ui text-[19px] font-light text-[#E4DFD1] outline-none placeholder:text-[#4a4638] placeholder:font-normal"
                    style={{ caretColor: "#D4AF37" }}
                />
                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setShow(!show)}
                    className="text-[#6b6047] transition hover:text-[#D4AF37] focus:outline-none focus-visible:text-[#D4AF37]"
                >
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
            </div>

            <button
                disabled={disabled}
                type="submit"
                className="mt-5 font-display text-[15px] italic text-[#D4AF37] border-b border-[#D4AF37] pb-0.5 transition hover:text-[#E9CB7A] hover:border-[#E9CB7A] disabled:opacity-40"
            >
                {submitLabel}
            </button>
        </form>
    );
}
