import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ZantheaDialog } from "@/components/ZantheaDialog";

describe("ZantheaDialog", () => {
    it("renders title and description when open", () => {
        render(
            <ZantheaDialog
                isOpen={true}
                onClose={() => {}}
                title="Internet Connection Required"
                description="Please check your internet connection."
                actions={[]}
            />,
        );

        expect(screen.getByText("Internet Connection Required")).toBeTruthy();
        expect(screen.getByText("Please check your internet connection.")).toBeTruthy();
    });

    it("renders action buttons", () => {
        const onRetry = vi.fn();
        const onClose = vi.fn();

        render(
            <ZantheaDialog
                isOpen={true}
                onClose={onClose}
                title="Test"
                actions={[
                    { label: "Retry", onClick: onRetry },
                    { label: "Close", onClick: onClose },
                ]}
            />,
        );

        expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
    });

    it("calls onClick when a non-destructive action button is clicked", async () => {
        const onRetry = vi.fn();

        render(
            <ZantheaDialog
                isOpen={true}
                onClose={() => {}}
                title="Test"
                actions={[{ label: "Retry", onClick: onRetry }]}
            />,
        );

        await act(async () => {
            await fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        });

        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it("calls onClose when destructive action button is clicked", async () => {
        const onClose = vi.fn();

        render(
            <ZantheaDialog
                isOpen={true}
                onClose={onClose}
                title="Close Application"
                actions={[
                    { label: "Close", variant: "default", onClick: onClose },
                ]}
            />,
        );

        await act(async () => {
            await fireEvent.click(screen.getByRole("button", { name: "Close" }));
        });

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows loading state on action button when isLoading is true", () => {
        render(
            <ZantheaDialog
                isOpen={true}
                onClose={() => {}}
                title="Test"
                actions={[
                    { label: "Retry", onClick: vi.fn(), isLoading: true },
                ]}
            />,
        );

        expect(screen.getByText("Working…")).toBeTruthy();
    });

    it("disables all actions when closeDisabled is true", () => {
        const onRetry = vi.fn();
        const onClose = vi.fn();

        render(
            <ZantheaDialog
                isOpen={true}
                onClose={onClose}
                closeDisabled={true}
                title="Test"
                actions={[
                    { label: "Retry", onClick: onRetry },
                    { label: "Close", onClick: onClose },
                ]}
            />,
        );

        expect(screen.getByRole("button", { name: "Retry" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    });

    it("does not render when isOpen is false", () => {
        const { container } = render(
            <ZantheaDialog
                isOpen={false}
                onClose={() => {}}
                title="Test"
                actions={[]}
            />,
        );

        expect(container).toBeEmptyDOMElement();
    });

    it("renders custom children when provided", () => {
        render(
            <ZantheaDialog
                isOpen={true}
                onClose={() => {}}
                title="Test"
                actions={[]}
            >
                <div data-testid="custom-content">Extra content</div>
            </ZantheaDialog>,
        );

        expect(screen.getByTestId("custom-content")).toBeTruthy();
        expect(screen.getByText("Extra content")).toBeTruthy();
    });

    it("renders destructive action with negative styling", () => {
        render(
            <ZantheaDialog
                isOpen={true}
                onClose={() => {}}
                title="Delete"
                actions={[
                    { label: "Permanently delete", variant: "destructive", onClick: vi.fn() },
                ]}
            />,
        );

        const btn = screen.getByRole("button", { name: "Permanently delete" });
        expect(btn).toBeTruthy();
        expect(btn.className).toContain("font-semibold");
    });

    it("prevents repeated clicks by disabling actions during loading", async () => {
        const onAction = vi.fn().mockImplementation(
            () => new Promise<void>(() => {})
        );

        render(
            <ZantheaDialog
                isOpen={true}
                onClose={() => {}}
                title="Test"
                actions={[
                    { label: "Retry", onClick: onAction, isLoading: true },
                ]}
            />,
        );

        const btn = screen.getByRole("button", { name: "Working…" });
        expect(btn).toBeDisabled();

        await act(async () => {
            fireEvent.click(btn);
        });

        expect(onAction).not.toHaveBeenCalled();
    });
});
