import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ErrorBoundary } from "@/components/ErrorBoundary";

let throwError = true;

const ThrowingComponent = () => {
  if (throwError) {
    throw new Error("boom");
  }
  return <div>healthy content</div>;
};

describe("ErrorBoundary", () => {
  beforeEach(() => {
    throwError = true;
  });

  it("renders children normally", () => {
    const Normal = () => <div>normal content</div>;
    render(
      <ErrorBoundary>
        <Normal />
      </ErrorBoundary>,
    );
    expect(screen.getByText("normal content")).toBeTruthy();
  });

  it("catches a descendant rendering error and shows fallback", () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent />
      </ErrorBoundary>,
    );
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reload application" })).toBeTruthy();
  });

  it("resets and renders again after recovery", () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent />
      </ErrorBoundary>,
    );
    throwError = false;
    fireEvent.click(screen.getByRole("button", { name: "Reload application" }));
    expect(screen.getByText("healthy content")).toBeTruthy();
  });
});
