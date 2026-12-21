import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom";
import { installContextMenuSuppression } from "@/lib/contextMenu";

describe("context menu suppression", () => {
    let addSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        addSpy = vi.spyOn(document, "addEventListener");
    });

    afterEach(() => {
        addSpy.mockRestore();
    });

    it("registers a contextmenu listener on document", () => {
        installContextMenuSuppression();

        const contextmenuCall = addSpy.mock.calls.find(
            (call: any[]) => call[0] === "contextmenu" && typeof call[1] === "function",
        );

        expect(contextmenuCall).toBeDefined();
    });

    it("calls preventDefault on the contextmenu event", () => {
        installContextMenuSuppression();

        const listener = addSpy.mock.calls.find(
            (call: any[]) => call[0] === "contextmenu" && typeof call[1] === "function",
        )?.[1] as EventListener;

        expect(listener).toBeDefined();

        const event = new Event("contextmenu", { cancelable: true, bubbles: true });
        const preventDefaultSpy = vi.spyOn(event, "preventDefault");

        listener.call(document, event);

        expect(preventDefaultSpy).toHaveBeenCalledTimes(1);
    });

    it("does not register other event listeners (only contextmenu)", () => {
        installContextMenuSuppression();

        const otherListeners = addSpy.mock.calls.filter(
            (call: any[]) => call[0] !== "contextmenu",
        );

        expect(otherListeners).toHaveLength(0);
    });

    it("can be called multiple times without errors", () => {
        expect(() => {
            installContextMenuSuppression();
            installContextMenuSuppression();
            installContextMenuSuppression();
        }).not.toThrow();

        const contextmenuCalls = addSpy.mock.calls.filter(
            (call: any[]) => call[0] === "contextmenu",
        );

        expect(contextmenuCalls).toHaveLength(3);
    });
});
