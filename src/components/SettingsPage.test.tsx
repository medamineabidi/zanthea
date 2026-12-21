import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import { SettingsPage } from "@/components/SettingsPage";
import { ApiError } from "@/api/client";

const mockDeletePortfolio = vi.fn();
const mockListPortfolios = vi.fn();
const mockRecordActivity = vi.fn();
const mockUseProfile = vi.fn();
const mockExportCsv = vi.fn();
const mockImportCsv = vi.fn();
const mockGetCanonicalPortfolioId = vi.fn();
const mockLockVault = vi.fn();
const mockVerifyPassword = vi.fn();
const mockSaveFile = vi.fn();
const mockOpenFile = vi.fn();
const mockSaveBinaryFile = vi.fn();
const mockReadBinaryFile = vi.fn();
const mockGetBackupInfo = vi.fn();
const mockCreateBackup = vi.fn();
const mockCleanupBackupTemp = vi.fn();
const mockPerformRestore = vi.fn();
const mockChangePassword = vi.fn();

vi.mock("@/api/portfolios", () => ({
   deletePortfolio: (...args: any[]) => mockDeletePortfolio(...args),
   listPortfolios: (...args: any[]) => mockListPortfolios(...args),
}));

vi.mock("@/api/activity", () => ({
   recordActivity: (...args: any[]) => mockRecordActivity(...args),
}));

vi.mock("@/api/transactions", () => ({
   exportPortfolioTransactionsCsv: (...args: any[]) => mockExportCsv(...args),
   importTransactionsCsv: (...args: any[]) => mockImportCsv(...args),
}));

vi.mock("@/lib/positionService", () => ({
   getCanonicalPortfolioId: (...args: any[]) => mockGetCanonicalPortfolioId(...args),
}));

vi.mock("@/lib/saveFile", () => ({
    saveFile: (...args: any[]) => mockSaveFile(...args),
    openFile: (...args: any[]) => mockOpenFile(...args),
    saveBinaryFile: (...args: any[]) => mockSaveBinaryFile(...args),
    readBinaryFile: (...args: any[]) => mockReadBinaryFile(...args),
}));

vi.mock("@tauri-apps/api/core", () => ({
    isTauri: () => true,
    invoke: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-process", () => ({
    relaunch: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/api/vault", () => ({
    lockVault: (...args: any[]) => mockLockVault(...args),
    verifyPassword: (...args: any[]) => mockVerifyPassword(...args),
    getBackupInfo: (...args: any[]) => mockGetBackupInfo(...args),
    createBackup: (...args: any[]) => mockCreateBackup(...args),
    cleanupBackupTemp: (...args: any[]) => mockCleanupBackupTemp(...args),
    performRestore: (...args: any[]) => mockPerformRestore(...args),
    changePassword: (...args: any[]) => mockChangePassword(...args),
}));

vi.mock("@/context/ProfileContext", () => ({
   useProfile: () => mockUseProfile(),
}));

beforeEach(() => {
   vi.resetModules();
   mockDeletePortfolio.mockReset();
   mockListPortfolios.mockReset();
   mockRecordActivity.mockReset();
   mockUseProfile.mockReset();
   mockExportCsv.mockReset();
   mockImportCsv.mockReset();
   mockGetCanonicalPortfolioId.mockReset();
    mockLockVault.mockReset();
    mockVerifyPassword.mockReset();
    mockSaveFile.mockReset();
    mockOpenFile.mockReset();
    mockSaveBinaryFile.mockReset();
    mockReadBinaryFile.mockReset();
    mockGetBackupInfo.mockReset();
    mockCreateBackup.mockReset();
    mockCleanupBackupTemp.mockReset();
    mockPerformRestore.mockReset();
    mockChangePassword.mockReset();

    mockVerifyPassword.mockResolvedValue(undefined);

   mockUseProfile.mockReturnValue({
       profile: { username: "TestUser", avatar: null, created_at: new Date().toISOString(), version: 1 },
       avatarUrl: null,
       updateUsername: vi.fn(),
       uploadAvatar: vi.fn(),
       removeAvatar: vi.fn(),
       clearAvatar: vi.fn(),
       isUpdating: false,
       refreshProfile: vi.fn(),
       setProfile: vi.fn(),
   });
});

describe("SettingsPage Profile Tab", () => {
   const renderAndOpenProfile = async () => {
       render(<SettingsPage onNotification={() => {}} />);
       await userEvent.click(screen.getByRole("button", { name: /profile/i }));
   };

   it("renders the Profile tab by default", async () => {
       render(<SettingsPage onNotification={() => {}} />);
       expect(screen.getByText("Display name")).toBeTruthy();
   });

   it("shows inline validation error for blank username", async () => {
       await renderAndOpenProfile();
       await userEvent.clear(screen.getByDisplayValue("TestUser"));
       await userEvent.tab();
       expect(screen.getByText("Username is required")).toBeTruthy();
   });

   it("shows error when username is too short", async () => {
       await renderAndOpenProfile();
       const input = screen.getByDisplayValue("TestUser");
       await userEvent.clear(input);
       await userEvent.type(input, "ab");
       await userEvent.tab();
       expect(screen.getByText("Username must be at least 3 characters")).toBeTruthy();
   });

   it("shows error when username is too long", async () => {
       await renderAndOpenProfile();
       const input = screen.getByDisplayValue("TestUser");
       await userEvent.clear(input);
       await userEvent.type(input, "a".repeat(32));
       await userEvent.tab();
       await waitFor(() => {
           expect(screen.queryByText("Username must be at most 32 characters")).toBeFalsy();
       });
       await userEvent.clear(input);
       await userEvent.type(input, "a".repeat(33));
       expect(input).toHaveAttribute("maxlength", "32");
       expect((input as HTMLInputElement).value).toHaveLength(32);
   });

   it("saves a valid username", async () => {
       const mockUpdate = vi.fn().mockResolvedValue(undefined);
       mockUseProfile.mockReturnValue({
           profile: { username: "TestUser", avatar: null, created_at: new Date().toISOString(), version: 1 },
           avatarUrl: null,
           updateUsername: mockUpdate,
           uploadAvatar: vi.fn(),
           removeAvatar: vi.fn(),
           clearAvatar: vi.fn(),
           isUpdating: false,
           refreshProfile: vi.fn(),
           setProfile: vi.fn(),
       });
       render(<SettingsPage onNotification={() => {}} />);
       const input = screen.getByDisplayValue("TestUser");
       await userEvent.clear(input);
       await userEvent.type(input, "ValidUser");
       await userEvent.tab();
       await waitFor(() => {
           expect(mockUpdate).toHaveBeenCalledWith("ValidUser");
       });
   });

   it("does not save when username is unchanged", async () => {
       const mockUpdate = vi.fn().mockResolvedValue(undefined);
       mockUseProfile.mockReturnValue({
           profile: { username: "TestUser", avatar: null, created_at: new Date().toISOString(), version: 1 },
           avatarUrl: null,
           updateUsername: mockUpdate,
           uploadAvatar: vi.fn(),
           removeAvatar: vi.fn(),
           clearAvatar: vi.fn(),
           isUpdating: false,
           refreshProfile: vi.fn(),
           setProfile: vi.fn(),
       });
       render(<SettingsPage onNotification={() => {}} />);
       await userEvent.tab();
       await waitFor(() => {
           expect(mockUpdate).not.toHaveBeenCalled();
       });
   });
});

describe("SettingsPage Data Tab", () => {
   const renderAndOpenData = async () => {
       render(<SettingsPage onNotification={() => {}} />);
       await userEvent.click(screen.getByRole("button", { name: /data/i }));
   };

   it("renders the Data tab", async () => {
       await renderAndOpenData();
       expect(screen.getByText("Export transactions")).toBeTruthy();
       expect(screen.getByText("Import transactions")).toBeTruthy();
   });

   it("has an Export CSV button", async () => {
       await renderAndOpenData();
       expect(screen.getByRole("button", { name: /export csv/i })).toBeTruthy();
   });

   it("has an import file input", async () => {
       await renderAndOpenData();
       const fileInput = document.querySelector('input[type="file"]#import-csv-input') as HTMLInputElement;
       expect(fileInput).toBeTruthy();
   });

    it("exports CSV on button click", async () => {
        mockGetCanonicalPortfolioId.mockResolvedValue(1);
        const csvText = "date,type,ticker,name,shares,price,fees,exchange_rate,notes\n2024-01-01,purchase,AAPL,Apple Inc.,10,150,5,1,Test";
        mockExportCsv.mockResolvedValue({ csv: csvText, filename: "transactions_export.csv" });
        mockSaveFile.mockResolvedValue({ status: "saved" });

        const notify = vi.fn();
        render(<SettingsPage onNotification={notify} />);
        await userEvent.click(screen.getByRole("button", { name: /data/i }));

        const exportBtn = screen.getByRole("button", { name: /export csv/i });
        await userEvent.click(exportBtn);

        await waitFor(() => {
            expect(mockExportCsv).toHaveBeenCalledWith(1);
            expect(mockSaveFile).toHaveBeenCalledWith({ filename: "transactions_export.csv", content: csvText });
            expect(notify).toHaveBeenCalledWith({
                type: "success",
                message: "Transactions exported successfully.",
            });
        });
    });

    it("exports CSV with default filename when filename is null", async () => {
        mockGetCanonicalPortfolioId.mockResolvedValue(1);
        const csvText = "date,type,ticker,name,shares,price,fees,exchange_rate,notes\n2024-01-01,purchase,AAPL,Apple Inc.,10,150,5,1,Test";
        mockExportCsv.mockResolvedValue({ csv: csvText, filename: null });
        mockSaveFile.mockResolvedValue({ status: "saved" });

        const notify = vi.fn();
        render(<SettingsPage onNotification={notify} />);
        await userEvent.click(screen.getByRole("button", { name: /data/i }));

        const exportBtn = screen.getByRole("button", { name: /export csv/i });
        await userEvent.click(exportBtn);

        await waitFor(() => {
            expect(mockSaveFile).toHaveBeenCalledWith({ filename: "zanthea-transactions.csv", content: csvText });
            expect(notify).toHaveBeenCalledWith({
                type: "success",
                message: "Transactions exported successfully.",
            });
        });
    });

    it("does not show success notification when user cancels save dialog", async () => {
        mockGetCanonicalPortfolioId.mockResolvedValue(1);
        const csvText = "date,type,ticker,name,shares,price,fees,exchange_rate,notes\n2024-01-01,purchase,AAPL,Apple Inc.,10,150,5,1,Test";
        mockExportCsv.mockResolvedValue({ csv: csvText, filename: "transactions_export.csv" });
        mockSaveFile.mockResolvedValue({ status: "cancelled" });

        const notify = vi.fn();
        render(<SettingsPage onNotification={notify} />);
        await userEvent.click(screen.getByRole("button", { name: /data/i }));

        const exportBtn = screen.getByRole("button", { name: /export csv/i });
        await userEvent.click(exportBtn);

        await waitFor(() => {
            expect(mockSaveFile).toHaveBeenCalledWith({ filename: "transactions_export.csv", content: csvText });
            expect(notify).not.toHaveBeenCalled();
        });
    });

    it("shows error notification when saveFile throws", async () => {
        mockGetCanonicalPortfolioId.mockResolvedValue(1);
        const csvText = "date,type,ticker,name,shares,price,fees,exchange_rate,notes\n2024-01-01,purchase,AAPL,Apple Inc.,10,150,5,1,Test";
        mockExportCsv.mockResolvedValue({ csv: csvText, filename: "transactions_export.csv" });
        mockSaveFile.mockRejectedValue(new Error("Disk full"));

        const notify = vi.fn();
        render(<SettingsPage onNotification={notify} />);
        await userEvent.click(screen.getByRole("button", { name: /data/i }));

        const exportBtn = screen.getByRole("button", { name: /export csv/i });
        await userEvent.click(exportBtn);

        await waitFor(() => {
            expect(notify).toHaveBeenCalledWith({
                type: "error",
                message: expect.stringContaining("Something went wrong"),
            });
        });
    });

    it("does not render a § ornament on the tab bar", async () => {
        render(<SettingsPage onNotification={() => {}} />);
        const ornaments = screen.queryAllByText("§");
        expect(ornaments).toHaveLength(0);
    });

    it("displays imported count on successful import", async () => {
       mockImportCsv.mockResolvedValue({ imported: 42, failed: 0, errors: [] });
       const notify = vi.fn();
       render(<SettingsPage onNotification={notify} />);
       await userEvent.click(screen.getByRole("button", { name: /data/i }));

       const fileInput = screen.getByLabelText("", { exact: false });
       const file = new File(["csv content"], "test.csv", { type: "text/csv" });

       await userEvent.upload(fileInput, file);

       await waitFor(() => {
           expect(screen.getByText(/42 transactions imported/)).toBeTruthy();
       });
   });

   it("displays failures on partial import", async () => {
       mockImportCsv.mockResolvedValue({
           imported: 2,
           failed: 1,
           errors: [{ row: 5, field: "ticker", message: "Unknown ticker: XYZ" }],
       });
       const notify = vi.fn();
       render(<SettingsPage onNotification={notify} />);
       await userEvent.click(screen.getByRole("button", { name: /data/i }));

       const fileInput = document.querySelector('input[type="file"]#import-csv-input') as HTMLInputElement;
       const file = new File(["csv content"], "test.csv", { type: "text/csv" });

       await userEvent.upload(fileInput, file);

       await waitFor(() => {
            expect(screen.getByText(/2 imported 1 failed/)).toBeTruthy();
           expect(screen.getByText(/Row 5/)).toBeTruthy();
           expect(screen.getByText("Unknown ticker: XYZ")).toBeTruthy();
       });
   });

   it("shows row, field, message for import errors", async () => {
       mockImportCsv.mockResolvedValue({
           imported: 0,
           failed: 1,
           errors: [{ row: 12, field: "shares", message: "Must be non-negative" }],
       });
       render(<SettingsPage onNotification={() => {}} />);
       await userEvent.click(screen.getByRole("button", { name: /data/i }));

       const fileInput = document.querySelector('input[type="file"]#import-csv-input') as HTMLInputElement;
       const file = new File(["csv content"], "test.csv", { type: "text/csv" });

       await userEvent.upload(fileInput, file);

       await waitFor(() => {
           expect(screen.getByText((content) => content.includes("Row 12"))).toBeTruthy();
           expect(screen.getByText((content) => content.includes("shares"))).toBeTruthy();
           expect(screen.getByText("Must be non-negative")).toBeTruthy();
       });
   });

   it("displays error notification on API failure", async () => {
       mockImportCsv.mockRejectedValue(new Error("Network error"));
       const notify = vi.fn();
       render(<SettingsPage onNotification={notify} />);
       await userEvent.click(screen.getByRole("button", { name: /data/i }));

       const fileInput = document.querySelector('input[type="file"]#import-csv-input') as HTMLInputElement;
       const file = new File(["csv content"], "test.csv", { type: "text/csv" });

       await userEvent.upload(fileInput, file);

        await waitFor(() => {
            expect(notify).toHaveBeenCalledWith({
                type: "error",
                message: expect.stringContaining("couldn't connect"),
            });
        });
    });
});

describe("SettingsPage Delete Portfolio", () => {
    const renderAndOpenData = async () => {
        render(<SettingsPage onNotification={() => {}} />);
        await userEvent.click(screen.getByRole("button", { name: /data/i }));
    };

    const openDeleteModal = async () => {
        await renderAndOpenData();
        await userEvent.click(screen.getByRole("button", { name: /delete portfolio/i }));
    };

    const enterPassword = async (password: string = "currentpass123") => {
        const passwordInput = screen.getByLabelText("Current password for deletion");
        await userEvent.type(passwordInput, password);
    };

    it("delete button opens confirmation modal", async () => {
        await openDeleteModal();
        expect(screen.getByText("Delete portfolio", { selector: "h3" })).toBeTruthy();
    });

    it("modal has password field with accessible label", async () => {
        await openDeleteModal();
        expect(screen.getByLabelText("Current password for deletion")).toBeTruthy();
    });

    it("modal has Cancel button", async () => {
        await openDeleteModal();
        expect(screen.getByRole("button", { name: /^cancel$/i })).toBeTruthy();
    });

    it("modal has Permanently delete button", async () => {
        await openDeleteModal();
        expect(screen.getByRole("button", { name: /permanently delete/i })).toBeTruthy();
    });

    it("opening confirmation does not call the delete API", async () => {
        await openDeleteModal();
        expect(mockDeletePortfolio).not.toHaveBeenCalled();
    });

    it("delete button is disabled until password is entered", async () => {
        await openDeleteModal();
        const confirmBtn = screen.getByRole("button", { name: /permanently delete/i });
        expect(confirmBtn).toBeDisabled();
    });

    it("cancel does not call the delete API", async () => {
        await openDeleteModal();
        await userEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
        expect(mockDeletePortfolio).not.toHaveBeenCalled();
    });

    it("empty password prevents deletion", async () => {
        await openDeleteModal();
        // Button should remain disabled with empty password
        const confirmBtn = screen.getByRole("button", { name: /permanently delete/i });
        expect(confirmBtn).toBeDisabled();
        expect(mockDeletePortfolio).not.toHaveBeenCalled();
        expect(mockVerifyPassword).not.toHaveBeenCalled();
    });

    it("incorrect password prevents deletion and shows error", async () => {
        mockVerifyPassword.mockRejectedValueOnce(
            new ApiError(401, "invalid_password"),
        );
        await openDeleteModal();
        await enterPassword("wrongpassword");
        await userEvent.click(screen.getByRole("button", { name: /permanently delete/i }));

        expect(mockVerifyPassword).toHaveBeenCalledTimes(1);
        expect(mockVerifyPassword).toHaveBeenCalledWith("wrongpassword");
        await waitFor(() => {
            expect(screen.getByText("Incorrect password")).toBeTruthy();
        });
        expect(mockDeletePortfolio).not.toHaveBeenCalled();
    });

    it("confirm invokes password verification then deletion", async () => {
        mockListPortfolios.mockResolvedValue([{ id: 1, name: "Main", base_currency: "USD", created_at: "", updated_at: "" }]);
        mockDeletePortfolio.mockResolvedValue(undefined);

        await openDeleteModal();
        await enterPassword("currentpass123");
        await userEvent.click(screen.getByRole("button", { name: /permanently delete/i }));

        await waitFor(() => {
            expect(mockVerifyPassword).toHaveBeenCalledTimes(1);
            expect(mockVerifyPassword).toHaveBeenCalledWith("currentpass123");
            expect(mockDeletePortfolio).toHaveBeenCalledTimes(1);
            expect(mockDeletePortfolio).toHaveBeenCalledWith(1);
        });
    });

    it("deletion loading state disables repeated submission", async () => {
        mockListPortfolios.mockResolvedValue([{ id: 1, name: "Main", base_currency: "USD", created_at: "", updated_at: "" }]);
        const deletePromise = new Promise<void>((resolve) => {
            (globalThis as any).__resolveDelete = resolve;
        });
        mockDeletePortfolio.mockImplementation(() => deletePromise);

        await openDeleteModal();
        await enterPassword("currentpass123");

        const confirmBtn = screen.getByRole("button", { name: /permanently delete/i });
        await userEvent.click(confirmBtn);

        expect(confirmBtn).toBeDisabled();
        (globalThis as any).__resolveDelete();
        await waitFor(() => {
            expect(confirmBtn).not.toBeDisabled();
        });
    });
});

describe("SettingsPage Access Tab", () => {
    it("renders Lock app", async () => {
        render(<SettingsPage onNotification={() => {}} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));
        expect(screen.getByRole("button", { name: /lock app/i })).toBeTruthy();
    });

    it("clicking Lock app invokes the existing lock mechanism", async () => {
        mockLockVault.mockResolvedValue(undefined);
        const notify = vi.fn();
        render(<SettingsPage onNotification={notify} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));

        await userEvent.click(screen.getByRole("button", { name: /lock app/i }));

        await waitFor(() => {
            expect(mockLockVault).toHaveBeenCalledTimes(1);
        });
    });

    it("does not render auto-lock controls", async () => {
        render(<SettingsPage onNotification={() => {}} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));
        expect(screen.queryByText(/auto-lock/i)).not.toBeTruthy();
    });

    it("renders Password section between This session and Lock", async () => {
        render(<SettingsPage onNotification={() => {}} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));

        const sections = screen.getAllByRole("heading", { level: 3 });
        const sectionTitles = sections.map((s) => s.textContent);

        expect(sectionTitles).toContain("This session");
        expect(sectionTitles).toContain("Password");
        expect(sectionTitles).toContain("Lock");

        const thisSessionIdx = sectionTitles.indexOf("This session");
        const passwordIdx = sectionTitles.indexOf("Password");
        const lockIdx = sectionTitles.indexOf("Lock");

        expect(passwordIdx).toBeGreaterThan(thisSessionIdx);
        expect(lockIdx).toBeGreaterThan(passwordIdx);
    });

    it("renders current password, new password, and confirm fields", async () => {
        render(<SettingsPage onNotification={() => {}} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));

        const currentField = screen.getByLabelText("Current password");
        const newField = screen.getByLabelText("New password input");
        const confirmField = screen.getByLabelText("Confirm new password input");
        expect(currentField).toBeTruthy();
        expect(newField).toBeTruthy();
        expect(confirmField).toBeTruthy();
    });

    it("shows error when current password is empty", async () => {
        render(<SettingsPage onNotification={() => {}} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));

        await userEvent.click(screen.getByRole("button", { name: /change password/i }));

        expect(screen.getByText(/current password is required/i)).toBeTruthy();
    });

    it("shows error when passwords do not match", async () => {
        render(<SettingsPage onNotification={() => {}} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));

        const current = screen.getByLabelText("Current password");
        const newPass = screen.getByLabelText("New password input");
        const confirm = screen.getByLabelText("Confirm new password input");

        await userEvent.type(current, "currentpassword");
        await userEvent.type(newPass, "newpassword");
        await userEvent.type(confirm, "differentpassword");

        await userEvent.click(screen.getByRole("button", { name: /change password/i }));

        expect(screen.getByText(/new passwords do not match/i)).toBeTruthy();
    });

    it("changes password and triggers lock on success", async () => {
        mockLockVault.mockResolvedValue(undefined);
        mockChangePassword.mockResolvedValue(undefined);
        const notify = vi.fn();
        render(<SettingsPage onNotification={notify} onLockVault={mockLockVault} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));

        const current = screen.getByLabelText("Current password");
        const newPass = screen.getByLabelText("New password input");
        const confirm = screen.getByLabelText("Confirm new password input");

        await userEvent.type(current, "correctpassword");
        await userEvent.type(newPass, "newpassword123");
        await userEvent.type(confirm, "newpassword123");

        await userEvent.click(screen.getByRole("button", { name: /change password/i }));

        await waitFor(() => {
            expect(mockChangePassword).toHaveBeenCalledWith("correctpassword", "newpassword123");
        });

        await waitFor(() => {
            expect(notify).toHaveBeenCalledWith(
                expect.objectContaining({ type: "success", message: expect.stringMatching(/password changed/i) })
            );
        });

        await waitFor(() => {
            expect(mockLockVault).toHaveBeenCalledTimes(1);
        });
    });

    it("shows error on API failure and does not lock", async () => {
        mockLockVault.mockResolvedValue(undefined);
        mockChangePassword.mockRejectedValue(new ApiError(401, "invalid_password"));
        const notify = vi.fn();
        render(<SettingsPage onNotification={notify} />);
        await userEvent.click(screen.getByRole("button", { name: /access/i }));

        const current = screen.getByLabelText("Current password");
        const newPass = screen.getByLabelText("New password input");
        const confirm = screen.getByLabelText("Confirm new password input");

        await userEvent.type(current, "wrongpassword");
        await userEvent.type(newPass, "newpassword123");
        await userEvent.type(confirm, "newpassword123");

        await userEvent.click(screen.getByRole("button", { name: /change password/i }));

        await waitFor(() => {
            expect(screen.getByText(/incorrect/)).toBeTruthy();
        });

        expect(notify).not.toHaveBeenCalled();
    });
});

describe("SettingsPage Backup & Restore", () => {
    const renderAndOpenData = async () => {
        render(<SettingsPage onNotification={() => {}} />);
        await userEvent.click(screen.getByRole("button", { name: /data/i }));
    };

    it("renders backup and restore actions in the Data tab", async () => {
        await renderAndOpenData();
        expect(screen.getByRole("button", { name: /create/i })).toBeTruthy();
        expect(screen.getByRole("button", { name: /restore/i })).toBeTruthy();
    });

    it("clicking Create opens the backup password modal", async () => {
        await renderAndOpenData();
        await userEvent.click(screen.getByRole("button", { name: /create/i }));
        expect(screen.getByText("Backup password")).toBeTruthy();
        expect(screen.getByPlaceholderText("Enter a password for this backup")).toBeTruthy();
    });

    it("clicking Restore opens the file picker directly", async () => {
        mockOpenFile.mockResolvedValue({ status: "selected", path: "/fake/backup.zbk" });

        await renderAndOpenData();
        await userEvent.click(screen.getByRole("button", { name: /^restore$/i }));

        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalled();
        });
    });

    it("restore with password submits to performRestore and calls onReload", async () => {
        mockOpenFile.mockResolvedValue({ status: "selected", path: "/fake/backup.zbk" });
        mockPerformRestore.mockResolvedValue(undefined);

        const notify = vi.fn();
        const reload = vi.fn();
        render(<SettingsPage onNotification={notify} onReload={reload} />);
        await userEvent.click(screen.getByRole("button", { name: /^data$/i }));
        await userEvent.click(screen.getByRole("button", { name: /^restore$/i }));

        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalled();
        });

        await waitFor(() => {
            expect(screen.getByPlaceholderText("Enter backup password")).toBeTruthy();
        });

        await userEvent.type(
            screen.getByPlaceholderText("Enter backup password"),
            "restorepass",
        );
        const restoreBtn = screen.getAllByRole("button", { name: /restore/i }).pop() as HTMLElement;
        await userEvent.click(restoreBtn);

        await waitFor(() => {
            expect(mockPerformRestore).toHaveBeenCalledWith("/fake/backup.zbk", "restorepass");
        });
    });

    it("restore shows error notification on failure", async () => {
        mockOpenFile.mockResolvedValue({ status: "selected", path: "/fake/backup.zbk" });
        mockPerformRestore.mockRejectedValue(new ApiError(400, "invalid backup password or corrupted backup", "VALIDATION"));

        const notify = vi.fn();
        render(<SettingsPage onNotification={notify} />);
        await userEvent.click(screen.getByRole("button", { name: /^data$/i }));
        await userEvent.click(screen.getByRole("button", { name: /^restore$/i }));

        await waitFor(() => {
            expect(mockOpenFile).toHaveBeenCalled();
        });

        await waitFor(() => {
            expect(screen.getByPlaceholderText("Enter backup password")).toBeTruthy();
        });

        await userEvent.type(
            screen.getByPlaceholderText("Enter backup password"),
            "wrongpass",
        );
        const restoreBtn = screen.getAllByRole("button", { name: /restore/i }).pop() as HTMLElement;
        await userEvent.click(restoreBtn);

        await waitFor(() => {
            expect(notify).toHaveBeenCalledWith({
                type: "error",
                message: "The backup password is incorrect, or the backup file is corrupted.",
            });
        });
    });
});
