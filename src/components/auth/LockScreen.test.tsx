import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { LockScreen } from "@/components/auth/LockScreen";

vi.mock("@/context/ProfileContext", () => ({
    useProfile: () => ({
        profile: null,
        avatarUrl: null,
        clearAvatar: vi.fn(),
    }),
}));

vi.mock("@/api/config", () => ({
    getProviderConfig: vi.fn(() => Promise.resolve({ providers: {} })),
    setProviderConfig: vi.fn(() => Promise.resolve()),
}));


describe("LockScreen restore on first-run", () => {
    const mockOnUnlock = vi.fn();
    const mockOnCreate = vi.fn();
    const mockOnRestore = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("shows Restore link when state is 'create' and onRestore is provided", async () => {
        render(
            <LockScreen
                state="create"
                onUnlock={mockOnUnlock}
                onCreate={mockOnCreate}
                onRestore={mockOnRestore}
            />,
        );

        expect(screen.getByText("Already have a Zanthea backup?")).toBeTruthy();
        expect(
            screen.getByRole("button", { name: /restore an existing profile/i }),
        ).toBeTruthy();
    });

    it("does not show Restore link when state is 'locked'", () => {
        render(
            <LockScreen
                state="locked"
                onUnlock={mockOnUnlock}
                onCreate={mockOnCreate}
            />,
        );

        expect(screen.queryByText("Already have a Zanthea backup?")).toBeNull();
    });

    it("does not show Restore link when onRestore is not provided", () => {
        render(
            <LockScreen
                state="create"
                onUnlock={mockOnUnlock}
                onCreate={mockOnCreate}
            />,
        );

        expect(screen.queryByText("Already have a Zanthea backup?")).toBeNull();
    });

    it("clicking Restore calls onRestore", async () => {
        render(
            <LockScreen
                state="create"
                onUnlock={mockOnUnlock}
                onCreate={mockOnCreate}
                onRestore={mockOnRestore}
            />,
        );

        await userEvent.click(
            screen.getByRole("button", { name: /restore an existing profile/i }),
        );

        expect(mockOnRestore).toHaveBeenCalledTimes(1);
    });

    it("does not interfere with normal profile creation", async () => {
        render(
            <LockScreen
                state="create"
                onUnlock={mockOnUnlock}
                onCreate={mockOnCreate}
                onRestore={mockOnRestore}
            />,
        );

        const usernameInput = screen.getByPlaceholderText("Choose a name for this workspace");
        const passwordInput = screen.getByPlaceholderText(/At least \d+ characters/i);
        const confirmInput = screen.getByPlaceholderText("Repeat your password");

        expect(usernameInput).toBeTruthy();
        expect(passwordInput).toBeTruthy();
        expect(confirmInput).toBeTruthy();
        expect(screen.queryByPlaceholderText(/recovery phrase/i)).toBeNull();

        expect(screen.getByRole("button", { name: /continue/i })).toBeTruthy();
        expect(mockOnRestore).not.toHaveBeenCalled();
    });

    it("rejects password shorter than 8 characters", async () => {
        render(
            <LockScreen
                state="create"
                onUnlock={mockOnUnlock}
                onCreate={mockOnCreate}
                onRestore={mockOnRestore}
            />,
        );

        const usernameInput = screen.getByPlaceholderText("Choose a name for this workspace");
        const passwordInput = screen.getByPlaceholderText(/At least \d+ characters/i);
        const confirmInput = screen.getByPlaceholderText("Repeat your password");

        await userEvent.type(usernameInput, "testuser");
        await userEvent.type(passwordInput, "short");
        await userEvent.type(confirmInput, "short");

        await userEvent.click(screen.getByRole("button", { name: /continue/i }));

        await waitFor(() => {
            expect(screen.getByText(/at least 8 characters/i)).toBeTruthy();
        });
        expect(mockOnCreate).not.toHaveBeenCalled();
    });

    it("accepts password of exactly 8 characters", async () => {
        render(
            <LockScreen
                state="create"
                onUnlock={mockOnUnlock}
                onCreate={mockOnCreate}
                onRestore={mockOnRestore}
            />,
        );

        const usernameInput = screen.getByPlaceholderText("Choose a name for this workspace");
        const passwordInput = screen.getByPlaceholderText(/At least \d+ characters/i);
        const confirmInput = screen.getByPlaceholderText("Repeat your password");

        await userEvent.type(usernameInput, "testuser");
        await userEvent.type(passwordInput, "password");
        await userEvent.type(confirmInput, "password");

        await userEvent.click(screen.getByRole("button", { name: /continue/i }));

        await userEvent.type(screen.getByLabelText(/CoinGecko/i, { selector: "input" }), "cg-key");
        await userEvent.type(screen.getByLabelText(/Finnhub/i, { selector: "input" }), "fh-key");
        await userEvent.type(screen.getByLabelText(/TwelveData/i, { selector: "input" }), "td-key");

        mockOnCreate.mockResolvedValue(true);
        await userEvent.click(screen.getByRole("button", { name: /create workspace/i }));

        await waitFor(() => {
            expect(mockOnCreate).toHaveBeenCalledWith("testuser", "password");
        });
    });

    it("accepts password longer than 8 characters", async () => {
        render(
            <LockScreen
                state="create"
                onUnlock={mockOnUnlock}
                onCreate={mockOnCreate}
                onRestore={mockOnRestore}
            />,
        );

        const usernameInput = screen.getByPlaceholderText("Choose a name for this workspace");
        const passwordInput = screen.getByPlaceholderText(/At least \d+ characters/i);
        const confirmInput = screen.getByPlaceholderText("Repeat your password");

        await userEvent.type(usernameInput, "testuser");
        await userEvent.type(passwordInput, "longerpass123");
        await userEvent.type(confirmInput, "longerpass123");

        await userEvent.click(screen.getByRole("button", { name: /continue/i }));

        await userEvent.type(screen.getByLabelText(/CoinGecko/i, { selector: "input" }), "cg-key");
        await userEvent.type(screen.getByLabelText(/Finnhub/i, { selector: "input" }), "fh-key");
        await userEvent.type(screen.getByLabelText(/TwelveData/i, { selector: "input" }), "td-key");

        mockOnCreate.mockResolvedValue(true);
        await userEvent.click(screen.getByRole("button", { name: /create workspace/i }));

        await waitFor(() => {
            expect(mockOnCreate).toHaveBeenCalledWith("testuser", "longerpass123");
        });
    });
});
