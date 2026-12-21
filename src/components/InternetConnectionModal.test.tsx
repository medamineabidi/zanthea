import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { InternetConnectionModal } from "@/components/InternetConnectionModal";

vi.mock("@/components/ZantheaDialog", () => ({
    ZantheaDialog: ({ isOpen, onClose, title, description, actions, closeDisabled }: any) => {
        void onClose;
        if (!isOpen) return null;
        return (
            <div data-testid="zanthea-dialog">
                <h3>{title}</h3>
                <p>{description}</p>
                {closeDisabled && <span data-testid="close-disabled">disabled</span>}
                {actions.map((action: any, i: number) => (
                    <button
                        key={i}
                        onClick={action.onClick}
                        disabled={action.disabled || action.isLoading}
                        data-testid={`action-${i}`}
                    >
                        {action.isLoading ? "Working…" : action.label}
                    </button>
                ))}
            </div>
        );
    },
}));

describe("InternetConnectionModal", () => {
    it("renders the title and default description", () => {
        render(
            <InternetConnectionModal
                isOpen={true}
                onClose={() => {}}
                onRetry={vi.fn()}
                isRetrying={false}
            />,
        );

        expect(screen.getByText("Internet Connection Required")).toBeTruthy();
        expect(
            screen.getByText(/Zanthea needs an active internet connection to continue/i),
        ).toBeTruthy();
    });

    it("renders Retry Connection and Close Application buttons", () => {
        render(
            <InternetConnectionModal
                isOpen={true}
                onClose={() => {}}
                onRetry={vi.fn()}
                isRetrying={false}
            />,
        );

        expect(screen.getByText("Retry Connection")).toBeTruthy();
        expect(screen.getByText("Close Application")).toBeTruthy();
    });

    it("calls onRetry when Retry button is clicked", async () => {
        const onRetry = vi.fn();

        render(
            <InternetConnectionModal
                isOpen={true}
                onClose={() => {}}
                onRetry={onRetry}
                isRetrying={false}
            />,
        );

        await act(async () => {
            await fireEvent.click(screen.getByText("Retry Connection"));
        });

        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it("calls onClose when Close Application button is clicked", async () => {
        const onClose = vi.fn();

        render(
            <InternetConnectionModal
                isOpen={true}
                onClose={onClose}
                onRetry={vi.fn()}
                isRetrying={false}
            />,
        );

        await act(async () => {
            await fireEvent.click(screen.getByText("Close Application"));
        });

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows loading state during retry and disables actions", () => {
        render(
            <InternetConnectionModal
                isOpen={true}
                onClose={vi.fn()}
                onRetry={vi.fn()}
                isRetrying={true}
            />,
        );

        expect(screen.getByText("Checking…")).toBeTruthy();
        expect(screen.getByTestId("close-disabled")).toBeTruthy();
    });

    it("renders custom message when provided", () => {
        render(
            <InternetConnectionModal
                isOpen={true}
                onClose={() => {}}
                onRetry={vi.fn()}
                isRetrying={false}
                message="Custom error message here"
            />,
        );

        expect(screen.getByText("Custom error message here")).toBeTruthy();
    });
});
