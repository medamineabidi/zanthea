import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { NotificationToast } from "@/components/NotificationToast";

describe("NotificationToast", () => {
    it("renders nothing when notification is null", () => {
        const { container } = render(
            <NotificationToast notification={null} isExiting={false} />
        );
        expect(container.firstChild).toBeNull();
    });

    it("renders success notification", () => {
        render(
            <NotificationToast
                notification={{ id: 1, type: "success", message: "Operation succeeded" }}
                isExiting={false}
            />
        );
        expect(screen.getByText("Operation succeeded")).toBeTruthy();
    });

    it("renders loading notification", () => {
        render(
            <NotificationToast
                notification={{ id: 1, type: "loading", message: "Loading backup…" }}
                isExiting={false}
            />
        );
        expect(screen.getByText("Loading backup…")).toBeTruthy();
    });

    it("loading notification uses the same shared LoadingCircle as page loading", () => {
        const toastRender = render(
            <NotificationToast
                notification={{ id: 1, type: "loading", message: "Loading…" }}
                isExiting={false}
            />
        );
        // The spinner bars are spans with transform rotate in their style
        const allSpans = toastRender.container.querySelectorAll("span");
        // LoadingCircle renders 8 spinner bars, all with rotate transforms
        const spinnerBars = Array.from(allSpans).filter(
            (span) => (span as HTMLElement).style.transform && (span as HTMLElement).style.transform.includes("rotate")
        );
        expect(spinnerBars.length).toBe(8);
    });

    it("renders error notification", () => {
        render(
            <NotificationToast
                notification={{ id: 1, type: "error", message: "Failed to restore" }}
                isExiting={false}
            />
        );
        expect(screen.getByText("Failed to restore")).toBeTruthy();
    });

    it("renders info notification", () => {
        render(
            <NotificationToast
                notification={{ id: 1, type: "info", message: "Please restart app" }}
                isExiting={false}
            />
        );
        expect(screen.getByText("Please restart app")).toBeTruthy();
    });

    it("applies exit animation class when isExiting is true", () => {
        const { container } = render(
            <NotificationToast
                notification={{ id: 1, type: "success", message: "Done" }}
                isExiting={true}
            />
        );
        expect((container.firstChild as HTMLElement).className).toContain("notification-exit");
    });

    it("applies enter animation class when isExiting is false", () => {
        const { container } = render(
            <NotificationToast
                notification={{ id: 1, type: "success", message: "Done" }}
                isExiting={false}
            />
        );
        expect((container.firstChild as HTMLElement).className).toContain("notification-enter");
    });
});
