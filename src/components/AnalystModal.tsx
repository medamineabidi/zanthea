import { useState, useRef, useEffect } from "react";
import {
    Send,
    Bot,
    User,
    Sparkles,
    ChevronRight,
} from "lucide-react";
import { Divider } from "@/components/shared/Divider";
import Scroll from "@/components/Scroll";

type Message = {
    id: string;
    role: "user" | "assistant";
    content: string;
    timestamp: Date;
};

const MessageBubble = ({ msg }: { msg: Message }) => {
    const [displayed, setDisplayed] = useState(msg.role === "assistant" ? "" : msg.content);

    useEffect(() => {
        if (msg.role !== "assistant") return;

        let index = 0;

        const interval = setInterval(() => {
            index++;
            setDisplayed(msg.content.slice(0, index));

            if (index >= msg.content.length) {
                clearInterval(interval);
            }
        }, 18);

        return () => clearInterval(interval);
    }, [msg.content, msg.role]);

    return (
        <div
            key={msg.id}
            className={`flex items-end gap-3 relative z-10 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
            style={{ animation: `${msg.role === "user" ? "userMessageIn 320ms" : "messageIn 500ms"} cubic-bezier(0.22,1,0.36,1) both` }}
        >
            {msg.role === "assistant" && (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-teal-400 shadow-[0_0_20px_rgba(20,184,166,0.2)]">
                    <Bot className="h-4 w-4" />
                </div>
            )}

            <div className={`max-w-[70%] rounded-2xl px-4 py-3 text-sm leading-relaxed backdrop-blur-md ${msg.role === "user" ? "bg-teal-500/10 border border-teal-500/30 text-zinc-100 shadow-[0_0_35px_-10px_rgba(20,184,166,0.5)]" : "bg-zinc-900/60 border border-zinc-800/80 text-zinc-200 shadow-[0_0_35px_-15px_rgba(20,184,166,0.4)]"}`}>
                {displayed}
                {msg.role === "assistant" && displayed.length < msg.content.length && (
                    <span className="inline-block ml-1 h-4 w-[2px] bg-teal-400 animate-pulse" />
                )}
            </div>

            {msg.role === "user" && (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300">
                    <User className="h-4 w-4" />
                </div>
            )}
        </div>
    );
};

export function AnalystModal() {
    const [messages, setMessages] = useState<Message[]>([
        {
            id: "1",
            role: "assistant",
            content: "System online. Your portfolio intelligence layer is active. What are we optimizing today?",
            timestamp: new Date(),
        },
    ]);

    const [inputValue, setInputValue] = useState("");
    const [isTyping, setIsTyping] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    function sendMessage(text: string) {
        if (!text.trim()) return;

        setMessages((prev) => [
            ...prev,
            {
                id: Date.now().toString(),
                role: "user",
                content: text.trim(),
                timestamp: new Date(),
            },
        ]);

        setIsTyping(true);
        setTimeout(() => {
            setMessages((prev) => [
                ...prev,
                {
                    id: (Date.now() + 1).toString(),
                    role: "assistant",
                    content: "Running multi-factor scan across market signals, volatility regimes, and portfolio exposure...",
                    timestamp: new Date(),
                },
            ]);
            setIsTyping(false);
        }, 1200);
    }

    function scrollToBottom() {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }

    useEffect(() => {
        scrollToBottom();
    }, [messages, isTyping]);

    function handleFormSubmit(e?: React.FormEvent) {
        e?.preventDefault();
        if (!inputValue.trim()) return;
        sendMessage(inputValue);
        setInputValue("");
    }

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {/* HEADER */}
            <div className="animate-[transactionRowIn_420ms_cubic-bezier(0.22,1,0.36,1)_both]">
                <header className="flex h-24 shrink-0 items-center justify-between px-7 w-full">
                    <div className="flex items-center gap-4">
                        <div className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950/40 shadow-[0_0_40px_-10px_rgba(20,184,166,0.4)]">
                            <Sparkles className="h-5 w-5 text-teal-400" />
                        </div>

                        <div>
                            <p className="text-xs font-medium uppercase tracking-[0.22em] text-zinc-600">Dive deeper</p>
                            <h1 className="truncate font-mono text-2xl font-semibold tracking-normal text-zinc-50 sm:text-3xl">My Analyst</h1>
                        </div>
                    </div>
                </header>
                <Divider />
            </div>

            {/* BODY */}
            <div className="flex flex-1 gap-6 overflow-hidden p-6">

                {/* CHAT CONTAINER */}
                <div
                    className="relative flex flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950/30 shadow-[0_0_60px_-30px_rgba(0,0,0,0.9)] animate-[transactionRowIn_420ms_cubic-bezier(0.22,1,0.36,1)_both]"
                    style={{ animationDelay: '100ms' }}
                >
                    {/* THE LIVING VISUAL ENGINE BACKDROP */}
                    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0">
                        {/* Shifting Aurora Glow 1 */}
                        <div className="absolute -top-32 -left-32 h-[450px] w-[450px] rounded-full bg-teal-500/5 blur-[120px] animate-pulse [animation-duration:7s]" />
                        {/* Shifting Aurora Glow 2 */}
                        <div className="absolute -bottom-40 -right-20 h-[500px] w-[500px] rounded-full bg-emerald-500/5 blur-[140px] animate-pulse [animation-duration:11s]" />
                        {/* Central Ambient Node */}
                        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[350px] w-[600px] rounded-full bg-teal-600/[0.02] blur-[90px]" />

                        {/* Deep Cyber Vector Grid Overlay */}
                        <div
                            className="absolute inset-0 opacity-[0.07] mix-blend-overlay"
                            style={{
                                backgroundImage: `
                  linear-gradient(to right, #14b8a6 1px, transparent 1px),
                  linear-gradient(to bottom, #14b8a6 1px, transparent 1px)
                `,
                                backgroundSize: '32px 32px',
                                maskImage: 'radial-gradient(circle at 50% 50%, black 40%, transparent 100%)',
                                WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 40%, transparent 100%)'
                            }}
                        />
                    </div>

                    {/* CHAT MESSAGES STREAM */}
                    <Scroll className="relative z-10 flex-1 px-6 py-6 space-y-6">
                        {messages.map((msg) => (
                            <MessageBubble key={msg.id} msg={msg} />
                        ))}

                        {isTyping && (
                            <div className="flex items-end gap-3 justify-start relative z-10 animate-[typingIn_280ms_cubic-bezier(0.16,1,0.3,1)_both]">
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-teal-400 shadow-[0_0_15px_rgba(20,184,166,0.1)]">
                                    <Bot className="h-4 w-4" />
                                </div>
                                <div className="rounded-2xl border border-teal-500/20 bg-teal-950/20 px-5 py-4 flex items-center gap-1.5 shadow-[0_4px_20px_-5px_rgba(20,184,166,0.15)] backdrop-blur-sm animate-[bubbleFloat_2.5s_ease-in-out_infinite]">
                                    <span className="h-1.5 w-1.5 rounded-full bg-teal-400 animate-[typingPulse_1.2s_ease-in-out_infinite] [animation-delay:-0.24s]" />
                                    <span className="h-1.5 w-1.5 rounded-full bg-teal-400 animate-[typingPulse_1.2s_ease-in-out_infinite] [animation-delay:-0.12s]" />
                                    <span className="h-1.5 w-1.5 rounded-full bg-teal-400 animate-[typingPulse_1.2s_ease-in-out_infinite]" />
                                </div>
                            </div>
                        )}

                         <div ref={messagesEndRef} />
                    </Scroll>

                    {/* FOOTER FORM FIELD */}
                    <form
                        onSubmit={handleFormSubmit}
                        className="relative z-10 bg-zinc-950/40 backdrop-blur-md p-4 border-t border-zinc-900"
                    >
                        <div className="flex items-center gap-3">
                            <input
                                value={inputValue}
                                onChange={(e) => setInputValue(e.target.value)}
                                placeholder="Ask about risk, exposure, trends..."
                                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950/50 px-4 py-3 text-sm text-zinc-100 outline-none transition duration-200 focus:border-teal-500/40 focus:ring-1 focus:ring-teal-500/20"
                            />
                            <button
                                type="submit"
                                className="flex h-11 w-11 items-center justify-center rounded-xl border border-teal-500/20 bg-teal-500/10 text-teal-300 transition duration-200 hover:bg-teal-500/20 hover:border-teal-500/40 hover:scale-102"
                            >
                                <Send className="h-4 w-4" />
                            </button>
                        </div>
                    </form>
                </div>

                {/* SIDEBAR COMMAND LAYER */}
                <div
                    className="w-80 animate-[transactionRowIn_420ms_cubic-bezier(0.22,1,0.36,1)_both]"
                    style={{ animationDelay: '200ms' }}
                >
                    <aside className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950/40 p-5 backdrop-blur-md">
                        <h3 className="text-[11px] uppercase tracking-[0.3em] text-zinc-500 font-mono">
                            Command Layer
                        </h3>

                        {[
                            "Analyze SPY exposure",
                            "Stress test portfolio",
                            "Suggest hedge positions",
                        ].map((t) => (
                            <button
                                key={t}
                                onClick={() => sendMessage(t)}
                                className="group flex w-full items-center justify-between rounded-xl border border-zinc-800/60 bg-zinc-900/20 px-4 py-3 text-xs text-zinc-300 transition duration-200 hover:border-teal-500/30 hover:bg-zinc-900/50"
                            >
                                <span className="font-mono">{t}</span>
                                <ChevronRight className="h-3 w-3 opacity-40 transition group-hover:translate-x-1 group-hover:opacity-100 group-hover:text-teal-400" />
                            </button>
                        ))}
                    </aside>
                </div>
            </div>
        </div>
    );
}