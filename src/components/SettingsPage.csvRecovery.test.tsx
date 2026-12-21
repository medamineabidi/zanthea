import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { SettingsPage } from "@/components/SettingsPage";

const mockImportCsv = vi.fn();
const mockGetCanonicalPortfolioId = vi.fn();

vi.mock("@/api/transactions", () => ({
    exportPortfolioTransactionsCsv: vi.fn(),
    importTransactionsCsv: (...args: any[]) => mockImportCsv(...args),
}));

vi.mock("@/lib/positionService", () => ({
    getCanonicalPortfolioId: (...args: any[]) => mockGetCanonicalPortfolioId(...args),
}));

vi.mock("@/api/portfolios", () => ({
    listPortfolios: vi.fn().mockResolvedValue([]),
    deletePortfolio: vi.fn(),
}));

vi.mock("@/api/activity", () => ({
    recordActivity: vi.fn(),
}));

vi.mock("@/lib/saveFile", () => ({
    saveFile: vi.fn(),
    saveBinaryFile: vi.fn(),
    readBinaryFile: vi.fn(),
}));

const localStorageMock = (() => {
    let store: Record<string, string> = {};
    const handler = {
        get(_target: typeof store, prop: string) {
            if (prop === "getItem") return (key: string) => store[key] ?? null;
            if (prop === "setItem") return (key: string, value: string) => { store[key] = value; };
            if (prop === "removeItem") return (key: string) => { delete store[key]; };
            if (prop === "clear") return () => { store = {}; };
            if (prop === "key") return (i: number) => Object.keys(store)[i] ?? null;
            if (prop === "length") return Object.keys(store).length;
            return undefined;
        },
    };
    return new Proxy(store, handler);
})();

Object.defineProperty(window, "localStorage", {
    value: localStorageMock,
    writable: true,
    configurable: true,
});

function pendingImports() {
    try {
        const raw = localStorage.getItem("zanthea.pendingCsvImports");
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

const mockUseProfile = vi.fn();
vi.mock("@/context/ProfileContext", () => ({
    useProfile: () => mockUseProfile(),
}));

beforeEach(() => {
    (localStorageMock as any).clear();
    vi.clearAllMocks();
    mockGetCanonicalPortfolioId.mockResolvedValue(1);
    mockUseProfile.mockReturnValue({ profile: { id: 1 } });
});

describe("SettingsPage - multiple CSV import recovery", () => {
    it("persists two imports independently", async () => {
        mockImportCsv.mockRejectedValue(new Error("Network error"));

        render(<SettingsPage onNotification={() => {}} />);
        await screen.findByRole("button", { name: /data/i });
        await userEvent.click(screen.getByRole("button", { name: /data/i }));

        const fileInput = document.querySelector('input[type="file"]#import-csv-input') as HTMLInputElement;

        const fileA = new File(["csv-a"], "a.csv", { type: "text/csv" });
        await userEvent.upload(fileInput, fileA);
        await new Promise((r) => setTimeout(r, 200));

        const fileB = new File(["csv-b"], "b.csv", { type: "text/csv" });
        await userEvent.upload(fileInput, fileB);
        await new Promise((r) => setTimeout(r, 200));

        const pending = pendingImports();
        expect(pending.length).toBe(2);
        const payloads = pending.map((p: any) => p.csvText ?? p.csv);
        expect(payloads).toContain("csv-a");
        expect(payloads).toContain("csv-b");
        const ids = pending.map((p: any) => p.importId);
        expect(new Set(ids).size).toBe(2);
    });

    it("successful completion clears only the matching import", async () => {
        localStorage.setItem(
            "zanthea.pendingCsvImports",
            JSON.stringify([
                { importId: "id-a", csvText: "csv-a", createdAt: new Date().toISOString() },
                { importId: "id-b", csvText: "csv-b", createdAt: new Date().toISOString() },
            ]),
        );

        mockImportCsv.mockResolvedValue({ imported: 1, failed: 0, errors: [] });

        render(<SettingsPage onNotification={() => {}} />);
        await new Promise((r) => setTimeout(r, 300));

        let pending = pendingImports();
        expect(pending.length).toBe(1);
        expect(pending[0].importId).toBe("id-b");

        mockImportCsv.mockResolvedValue({ imported: 1, failed: 0, errors: [] });
        // trigger remount to resume second
    });

    it("completes two pending imports sequentially after remount", async () => {
        localStorage.setItem(
            "zanthea.pendingCsvImports",
            JSON.stringify([
                { importId: "seq-a", csvText: "csv-a", createdAt: new Date().toISOString() },
                { importId: "seq-b", csvText: "csv-b", createdAt: new Date().toISOString() },
            ]),
        );

        mockImportCsv.mockResolvedValue({ imported: 1, failed: 0, errors: [] });

        const { unmount } = render(<SettingsPage onNotification={() => {}} />);
        await new Promise((r) => setTimeout(r, 300));

        expect(mockImportCsv).toHaveBeenCalledWith("csv-a", "seq-a");
        let pending = pendingImports();
        expect(pending.length).toBe(1);
        expect(pending[0].importId).toBe("seq-b");
        expect(pending[0].csvText).toBe("csv-b");

        unmount();

        mockImportCsv.mockResolvedValue({ imported: 1, failed: 0, errors: [] });
        render(<SettingsPage onNotification={() => {}} />);
        await new Promise((r) => setTimeout(r, 300));

        expect(mockImportCsv).toHaveBeenCalledWith("csv-b", "seq-b");
        pending = pendingImports();
        expect(pending.length).toBe(0);
    });

    it("corrupt storage does not crash", () => {
        localStorage.setItem("zanthea.pendingCsvImports", "{bad json");
        expect(() => render(<SettingsPage onNotification={() => {}} />)).not.toThrow();
    });
});
