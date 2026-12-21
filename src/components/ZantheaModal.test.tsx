import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ZantheaModal } from "@/components/ZantheaModal";

describe("ZantheaModal", () => {
  it("renders children when open", () => {
    render(
      <ZantheaModal isOpen={true} onClose={() => {}}>
        <div data-testid="child">Hello</div>
      </ZantheaModal>
    );
    expect(screen.getByTestId("child")).toBeTruthy();
  });

  it("does not render when closed", () => {
    render(
      <ZantheaModal isOpen={false} onClose={() => {}}>
        <div data-testid="child">Hello</div>
      </ZantheaModal>
    );
    expect(screen.queryByTestId("child")).toBeNull();
  });

  it("calls onClose when backdrop is clicked", async () => {
    const onClose = vi.fn();
    render(
      <ZantheaModal isOpen={true} onClose={onClose}>
        <div>Content</div>
      </ZantheaModal>
    );
    const backdrop = document.body.querySelector(".absolute.inset-0");
    fireEvent.click(backdrop!);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      await new Promise(r => setTimeout(r, 350));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose when Escape is pressed", async () => {
    const onClose = vi.fn();
    render(
      <ZantheaModal isOpen={true} onClose={onClose}>
        <div>Content</div>
      </ZantheaModal>
    );
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      await new Promise(r => setTimeout(r, 350));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not call onClose when Escape is pressed if closeDisabled is true", async () => {
    const onClose = vi.fn();
    render(
      <ZantheaModal isOpen={true} onClose={onClose} closeDisabled={true}>
        <div>Content</div>
      </ZantheaModal>
    );
    fireEvent.keyDown(window, { key: "Escape" });
    await act(async () => {
      await new Promise(r => setTimeout(r, 350));
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not call onClose when backdrop is clicked if closeDisabled is true", async () => {
    const onClose = vi.fn();
    render(
      <ZantheaModal isOpen={true} onClose={onClose} closeDisabled={true}>
        <div>Content</div>
      </ZantheaModal>
    );
    const backdrop = document.body.querySelector(".absolute.inset-0");
    fireEvent.click(backdrop!);
    await act(async () => {
      await new Promise(r => setTimeout(r, 350));
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stops propagation from dialog content to prevent backdrop close", async () => {
    const onClose = vi.fn();
    render(
      <ZantheaModal isOpen={true} onClose={onClose}>
        <button data-testid="inner">Inner</button>
      </ZantheaModal>
    );
    fireEvent.click(screen.getByTestId("inner"));
    await act(async () => {
      await new Promise(r => setTimeout(r, 350));
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});
