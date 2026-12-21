import { User, Database, ShieldCheck, Key } from "lucide-react";
import type { SettingsTab } from "@/types";

export const settingsTabs: Array<{ id: SettingsTab; label: string; icon: any }> = [
    { id: "profile", label: "Profile", icon: User },
    { id: "data", label: "Data", icon: Database },
    { id: "security", label: "Access", icon: ShieldCheck },
    { id: "providers", label: "Providers", icon: Key },
];
