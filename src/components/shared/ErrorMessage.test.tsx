import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ErrorMessage } from "@/components/shared/ErrorMessage";
import { ApiError } from "@/api/client";

describe("ErrorMessage", () => {
    it("renders a normalized message for a generic Error (does not leak raw text)", () => {
        render(<ErrorMessage error={new Error("DiskFullInternalError 0x5a4f")} />);
        expect(screen.getByText("Something went wrong.")).toBeInTheDocument();
        expect(screen.queryByText("DiskFullInternalError 0x5a4o")).not.toBeInTheDocument();
    });

    it("renders a custom fallback when error is null", () => {
        render(<ErrorMessage error={null} fallback="All good" />);
        expect(screen.getByText("All good")).toBeInTheDocument();
    });

    it("renders normalized message for an empty string error", () => {
        render(<ErrorMessage error="" fallback="Default error" />);
        expect(screen.getByText("Default error")).toBeInTheDocument();
    });

    it("renders a classified message for a string error related to network", () => {
        render(<ErrorMessage error="Network failed" />);
        expect(screen.getByText(/couldn't connect/)).toBeInTheDocument();
    });

    it("renders action button when actionLabel and onAction are provided", () => {
        const onAction = vi.fn();
        render(<ErrorMessage error="Network failed" actionLabel="Retry" onAction={onAction} />);
        const button = screen.getByText("Retry");
        expect(button).toBeInTheDocument();
        fireEvent.click(button);
        expect(onAction).toHaveBeenCalledTimes(1);
    });

    it("does not render action button when only actionLabel is provided", () => {
        render(<ErrorMessage error="Network failed" actionLabel="Retry" />);
        expect(screen.queryByText("Retry")).not.toBeInTheDocument();
    });

    it("does not render action button when only onAction is provided", () => {
        render(<ErrorMessage error="Network failed" onAction={() => {}} />);
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("has role=alert for accessibility", () => {
        render(<ErrorMessage error="Test error" />);
        expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    it("applies custom className", () => {
        const { container } = render(
            <ErrorMessage error="Test" className="my-custom-class" />,
        );
        expect(container.querySelector(".my-custom-class")).toBeInTheDocument();
    });

    it("renders a user-friendly message for ApiError 404 without exposing raw internals", () => {
        render(<ErrorMessage error={new ApiError(404, "asset_not_found", "NOT_FOUND")} />);
        expect(screen.getByText(/could not be found/)).toBeInTheDocument();
    });

    it("renders classification-appropriate message for ApiError 401 invalid_password", () => {
        render(<ErrorMessage error={new ApiError(401, "invalid_password")} />);
        expect(screen.getByText(/incorrect/)).toBeInTheDocument();
    });

    it("renders detail content when provided", () => {
        render(
            <ErrorMessage
                error="Main error"
                detail={<span data-testid="detail">Diagnostic details</span>}
            />,
        );
        expect(screen.getByTestId("detail")).toBeInTheDocument();
    });
});
