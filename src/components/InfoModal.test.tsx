import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import type { ReactNode } from "react";
import { InfoModal } from "@/components/InfoModal";

vi.mock("@/components/shared/ZantheaTooltip", () => ({
    ZantheaTooltip: ({ children }: { children: ReactNode }) => children,
}));

vi.mock("lucide-react", async () => {
    const actual = await vi.importActual("lucide-react");
    return {
        ...actual,
        X: () => null,
        ChevronRight: () => null,
        ChevronDown: () => null,
    };
});

const renderOpen = () => {
    const onClose = vi.fn();
    render(<InfoModal isOpen={true} onClose={onClose} />);
    return { onClose };
};

describe("InfoModal", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("renders the FAQ heading", () => {
        renderOpen();
        expect(screen.getByText("FAQ")).toBeTruthy();
    });

    it("renders the new FAQ questions", () => {
        renderOpen();
        expect(screen.getByText("What is Zanthea?")).toBeTruthy();
        expect(screen.getByText("Where is my data stored?")).toBeTruthy();
        expect(screen.getByText("Does Zanthea have access to my investments?")).toBeTruthy();
        expect(screen.getByText("Is Zanthea a trading app?")).toBeTruthy();
        expect(screen.getByText("What happens when I lock the app?")).toBeTruthy();
    });

    it("does not render old vault-centric FAQ wording", () => {
        renderOpen();
        expect(screen.queryByText("Why should I use Zanthea?")).not.toBeTruthy();
        expect(screen.queryByText("How is my data managed in Zanthea?")).not.toBeTruthy();
    });

    it("does not mention vault in FAQ content", () => {
        renderOpen();
        const bodyText = document.body.textContent || "";
        expect(bodyText).not.match(/vault/i);
    });

    it("does not make auto-lock claims", () => {
        renderOpen();
        const bodyText = document.body.textContent || "";
        expect(bodyText).not.match(/auto-lock/i);
        expect(bodyText).not.match(/automatically lock/i);
    });

    it("clarifies that Zanthea is not a trading platform", async () => {
        renderOpen();
        const question = screen.getByText("Is Zanthea a trading app?");
        await userEvent.click(question);
        expect(screen.getByText(/not a trading platform/i)).toBeTruthy();
        expect(screen.getByText(/no order routing/i)).toBeTruthy();
    });

    it("expands an FAQ answer when its question is clicked", async () => {
        renderOpen();
        const question = screen.getByText("What is Zanthea?");
        await userEvent.click(question);
        await waitFor(() => {
            expect(screen.getByText(/private financial workstation/i)).toBeTruthy();
        });
    });

    it("renders a close button", () => {
        renderOpen();
        const closeButton = screen.getByRole("button", { name: "" });
        expect(closeButton).toBeTruthy();
    });

    it("renders the descriptive intro text", () => {
        renderOpen();
        expect(screen.getByText(/select a question below to learn more about how zanthea works/i)).toBeTruthy();
    });
});
