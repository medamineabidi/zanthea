import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TitleBar } from "./TitleBar";

const minimize = vi.fn();
const toggleMaximize = vi.fn();
const close = vi.fn();
const isMaximized = vi.fn();

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    minimize,
    toggleMaximize,
    close,
    isMaximized,
    onResized: vi.fn().mockResolvedValue(() => {}),
  }),
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn().mockResolvedValue({}),
}));

describe("TitleBar", () => {
  beforeEach(() => {
    minimize.mockReset();
    toggleMaximize.mockReset();
    close.mockReset();
    isMaximized.mockReset().mockResolvedValue(false);
  });

  it("renders window controls", () => {
    render(<TitleBar />);
    expect(screen.getByLabelText("Minimize")).toBeTruthy();
    expect(screen.getByLabelText("Maximize")).toBeTruthy();
    expect(screen.getByLabelText("Close")).toBeTruthy();
  });

  it("minimizes on click", async () => {
    render(<TitleBar />);
    fireEvent.click(screen.getByLabelText("Minimize"));
    await vi.waitFor(() => expect(minimize).toHaveBeenCalled());
  });

  it("toggles maximize on click", async () => {
    render(<TitleBar />);
    fireEvent.click(screen.getByLabelText("Maximize"));
    await vi.waitFor(() => expect(toggleMaximize).toHaveBeenCalled());
  });

  it("closes on click", async () => {
    render(<TitleBar />);
    fireEvent.click(screen.getByLabelText("Close"));
    await vi.waitFor(() => expect(close).toHaveBeenCalled());
  });
});
