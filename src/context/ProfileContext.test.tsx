import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { ProfileProvider, useProfile } from "@/context/ProfileContext";

vi.mock("@/api/profile", () => ({
  getProfile: vi.fn().mockResolvedValue({ username: "user", avatar: "avatar.webp" }),
  updateUsername: vi.fn(),
  uploadAvatar: vi.fn(),
  removeAvatar: vi.fn(),
}));

vi.mock("@/api/client", () => ({
  api: {
    get: vi.fn(),
    getRaw: vi.fn().mockResolvedValue({
      blob: () => Promise.resolve(new Blob(["x"], { type: "image/webp" })),
    }),
    postForm: vi.fn(),
    delete: vi.fn(),
  },
  API_BASE_URL: "http://127.0.0.1:3000",
}));

vi.mock("@/lib/authToken", () => ({
  getAuthToken: vi.fn().mockResolvedValue("token"),
  getAuthTokenSync: vi.fn().mockReturnValue("token"),
}));

function Consumer() {
  const { profile, avatarUrl, refreshProfile } = useProfile();
  return (
    <div>
      <button onClick={refreshProfile}>refresh</button>
      <span data-testid="username">{profile?.username ?? "none"}</span>
      <span data-testid="avatar">{avatarUrl ?? "none"}</span>
    </div>
  );
}

describe("ProfileContext", () => {
  beforeEach(() => vi.clearAllMocks());

  it("fetches avatar from profile endpoint", async () => {
    render(
      <ProfileProvider>
        <Consumer />
      </ProfileProvider>,
    );

    screen.getByText("refresh").click();

    await waitFor(() => {
      expect(screen.getByTestId("username").textContent).toBe("user");
    });

    await waitFor(() => {
      expect(screen.getByTestId("avatar").textContent).not.toBe("none");
    });
  });
});
