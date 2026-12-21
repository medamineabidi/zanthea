import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { RestoreFlow, type RestoreFlowHandle } from "@/components/RestoreFlow";
import { useRef } from "react";
import { ApiError } from "@/api/client";

const mockOpenFile = vi.fn();
const mockPerformRestore = vi.fn();
const mockInvoke = vi.fn();

vi.mock("@/lib/saveFile", () => ({
    openFile: (...args: any[]) => mockOpenFile(...args),
}));

vi.mock("@/api/vault", () => ({
    performRestore: (...args: any[]) => mockPerformRestore(...args),
}));

vi.mock("@tauri-apps/api/core", () => ({
    isTauri: () => true,
    invoke: (...args: any[]) => mockInvoke(...args),
}));

function RestoreFlowWithRef({ onNotification, onRestoreSuccess }: {
    onNotification?: (n: { type: "success" | "error" | "info" | "loading"; message: string } | null) => void;
    onRestoreSuccess?: () => void;
}) {
    const ref = useRef<RestoreFlowHandle>(null);
    return <RestoreFlow ref={ref} onNotification={onNotification} onRestoreSuccess={onRestoreSuccess} />;
}

describe("RestoreFlow", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockOpenFile.mockReset();
        mockPerformRestore.mockReset();
        mockInvoke.mockReset();
    });

    it("renders default Restore button", () => {
        render(<RestoreFlowWithRef />);
        expect(screen.getByRole("button", { name: /restore/i })).toBeTruthy();
    });

    it("clicking Restore button opens file picker exactly once", async () => {
        mockOpenFile.mockResolvedValue({ status: "selected", path: "/fake/backup.zbk" });

        render(<RestoreFlowWithRef />);
        const user = userEvent.setup();

        await user.click(screen.getByRole("button", { name: /restore/i }));

        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalledTimes(1);
        });
    });

    it("clicking Restore and then canceling opens password modal only if file selected", async () => {
        mockOpenFile.mockResolvedValue({ status: "cancelled" });

        render(<RestoreFlowWithRef />);
        const user = userEvent.setup();

        await user.click(screen.getByRole("button", { name: /restore/i }));

        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalledTimes(1);
        });

        expect(screen.queryByPlaceholderText("Enter backup password")).toBeNull();
    });

    it("canceled picker allows clicking Restore again", async () => {
        mockOpenFile.mockResolvedValue({ status: "cancelled" });

        render(<RestoreFlowWithRef />);
        const user = userEvent.setup();

        await user.click(screen.getByRole("button", { name: /restore/i }));
        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalledTimes(1);
        });

        await user.click(screen.getByRole("button", { name: /restore/i }));
        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalledTimes(2);
        });
    });

    it("successful restore calls performRestore and invoke reload_webview", async () => {
        mockOpenFile.mockResolvedValue({ status: "selected", path: "/fake/backup.zbk" });
        mockPerformRestore.mockResolvedValue(undefined);
        mockInvoke.mockResolvedValue(undefined);

        const notify = vi.fn();
        const onSuccess = vi.fn();
        render(<RestoreFlowWithRef onNotification={notify} onRestoreSuccess={onSuccess} />);
        const user = userEvent.setup();

        await user.click(screen.getByRole("button", { name: /restore/i }));

        await waitFor(() => {
            expect(screen.getByPlaceholderText("Enter backup password")).toBeTruthy();
        });

        await user.type(screen.getByPlaceholderText("Enter backup password"), "secretpass");
        const restoreBtns = screen.getAllByRole("button", { name: /restore/i });
        await user.click(restoreBtns[restoreBtns.length - 1]);

        await waitFor(() => {
            expect(mockPerformRestore).toHaveBeenCalledWith("/fake/backup.zbk", "secretpass");
        });

        await waitFor(() => {
            expect(mockInvoke).toHaveBeenCalledWith("reload_webview");
        });
    });

    it("imperative mode renders no visible Restore button", () => {
        render(
            <RestoreFlow
                imperative
                onNotification={vi.fn()}
                onRestoreSuccess={vi.fn()}
            />,
        );

        expect(screen.queryByRole("button", { name: /restore/i })).toBeNull();
    });

    it("successful restore shows loading then success notification", async () => {
        mockOpenFile.mockResolvedValue({ status: "selected", path: "/fake/backup.zbk" });
        mockPerformRestore.mockResolvedValue(undefined);
        mockInvoke.mockResolvedValue(undefined);

        const notify = vi.fn();
        render(<RestoreFlowWithRef onNotification={notify} />);
        const user = userEvent.setup();

        await user.click(screen.getByRole("button", { name: /restore/i }));

        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalledTimes(1);
        });

        await waitFor(() => {
            expect(screen.getByPlaceholderText("Enter backup password")).toBeTruthy();
        });

        await user.type(screen.getByPlaceholderText("Enter backup password"), "secretpass");
        const restoreBtns = screen.getAllByRole("button", { name: /restore/i });
        await user.click(restoreBtns[restoreBtns.length - 1]);

        await waitFor(() => {
            expect(notify).toHaveBeenCalledWith({
                type: "loading",
                message: "Loading backup…",
            });
        });

        await waitFor(() => {
            expect(notify).toHaveBeenCalledWith({
                type: "success",
                message: "Restore complete. Reloading…",
            });
        });
    });

    it("failed restore shows loading then error notification", async () => {
        mockOpenFile.mockResolvedValue({ status: "selected", path: "/fake/backup.zbk" });
        mockPerformRestore.mockRejectedValue(new ApiError(400, "invalid backup password or corrupted backup", "VALIDATION"));

        const notify = vi.fn();
        render(<RestoreFlowWithRef onNotification={notify} />);
        const user = userEvent.setup();

        await user.click(screen.getByRole("button", { name: /restore/i }));

        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalledTimes(1);
        });

        await waitFor(() => {
            expect(screen.getByPlaceholderText("Enter backup password")).toBeTruthy();
        });

        await user.type(screen.getByPlaceholderText("Enter backup password"), "wrongpass");
        const restoreBtns = screen.getAllByRole("button", { name: /restore/i });
        await user.click(restoreBtns[restoreBtns.length - 1]);

        await waitFor(() => {
            expect(notify).toHaveBeenCalledWith({
                type: "loading",
                message: "Loading backup…",
            });
        });

        await waitFor(() => {
            expect(notify).toHaveBeenCalledWith({
                type: "error",
                message: "The backup password is incorrect, or the backup file is corrupted.",
            });
        });
    });

    it("cancelled file picker does not show loading notification", async () => {
        mockOpenFile.mockResolvedValue({ status: "cancelled" });

        const notify = vi.fn();
        render(<RestoreFlowWithRef onNotification={notify} />);
        const user = userEvent.setup();

        await user.click(screen.getByRole("button", { name: /restore/i }));

        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalledTimes(1);
        });

        expect(screen.queryByPlaceholderText("Enter backup password")).toBeNull();
        expect(notify).not.toHaveBeenCalled();
    });
});

