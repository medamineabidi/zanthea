import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { LoadingCircle } from "@/components/shared/LoadingCircle";
import { LoadingState } from "@/components/shared/LoadingState";

describe("LoadingCircle", () => {
    it("renders 8 spinner bars", () => {
        const { container } = render(<LoadingCircle />);
        const spans = container.querySelectorAll("span");
        expect(spans.length).toBe(8);
    });

    it("uses smooth-spin animation", () => {
        const { container } = render(<LoadingCircle />);
        const spinner = container.firstChild as HTMLElement;
        expect(spinner.style.animation).toContain("smooth-spin");
    });

    it("applies custom className", () => {
        const { container } = render(<LoadingCircle className="h-5 w-5" />);
        const spinner = container.firstChild as HTMLElement;
        expect(spinner.className).toContain("h-5 w-5");
    });

    it("applies custom barColor", () => {
        const { container } = render(<LoadingCircle barColor="bg-yellow-400" />);
        const spans = container.querySelectorAll("span");
        spans.forEach((span) => {
            expect(span.className).toContain("bg-yellow-400");
        });
    });
});

describe("LoadingState", () => {
    it("renders LoadingCircle inside", () => {
        const { container } = render(<LoadingState />);
        const spans = container.querySelectorAll("span");
        expect(spans.length).toBe(8);
    });

    it("renders Loading text", () => {
        const { container } = render(<LoadingState />);
        expect(container.textContent).toContain("Loading…");
    });

    it("root div is a flex column with centering classes", () => {
        const { container } = render(<LoadingState />);
        const root = container.firstChild as HTMLElement;
        expect(root.className).toContain("flex");
        expect(root.className).toContain("flex-col");
        expect(root.className).toContain("items-center");
        expect(root.className).toContain("justify-center");
        expect(root.className).toContain("h-full");
    });

    it("LoadingCircle is a direct child of the flex container", () => {
        const { container } = render(<LoadingState />);
        const root = container.firstChild as HTMLElement;
        const loadingCircle = root.querySelector("div");
        expect(loadingCircle).not.toBeNull();
        expect(loadingCircle?.parentElement).toBe(root);
    });
});
