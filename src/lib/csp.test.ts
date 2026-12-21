import { describe, it, expect } from "vitest";
import config from "../../src-tauri/tauri.conf.json";

describe("tauri CSP connectivity origins", () => {
    it("allows the connectivity check endpoints in production CSP", () => {
        const csp = (config as any).app.security.csp as string;

        expect(csp).toContain("connect-src");
        expect(csp).toContain("https://1.1.1.1");
        expect(csp).toContain("https://8.8.8.8");
        expect(csp).toContain("https://www.google.com");
    });
});
