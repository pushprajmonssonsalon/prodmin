import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import MonsoonCoins from "./MonsoonCoins";
import { getCoinSettings, getCoinCustomers, getCoinCustomer, getCoinOutlets, getCoinSettlements, createCoinSettlement, markCoinSettlementPaid, adjustCoinCustomer, getCoinOutletTransactions } from "../services/crm/monsoonCoins.service";
jest.mock("../components/Layout", () => ({ children }) => <div>{children}</div>);
jest.mock("../components/commoncomponents/Wrapper", () => ({ children }) => <div>{children}</div>);
jest.mock("../components/commoncomponents/TopBar", () => ({ title }) => <h1>{title}</h1>);
jest.mock("../services/utils/errorHandler", () => ({ handleError: jest.fn() }));
jest.mock("../services/crm/monsoonCoins.service", () => ({
  getCoinSettings: jest.fn(), saveCoinSettings: jest.fn(), getCoinCustomers: jest.fn(),
  getCoinCustomer: jest.fn(), getCoinOutlets: jest.fn(), getCoinSettingsHistory: jest.fn(),
  getCoinSettlements: jest.fn(), createCoinSettlement: jest.fn(), markCoinSettlementPaid: jest.fn(),
  adjustCoinCustomer: jest.fn(), getCoinOutletTransactions: jest.fn(),
}));
beforeEach(() => {
  localStorage.clear(); jest.clearAllMocks();
  // jsdom in this repository does not expose the browser Web Crypto API.
  Object.defineProperty(window, "crypto", { configurable: true, value: { getRandomValues: values => values.fill(1) } });
});
test("finance users do not request privileged coin data", () => {
  localStorage.setItem("isAdmin", "crm"); localStorage.setItem("role", "finance");
  render(<MonsoonCoins />);
  expect(screen.getByRole("alert")).toHaveTextContent("central admin");
  expect(getCoinSettings).not.toHaveBeenCalled();
});
test("failed settings reads display an error rather than fabricated defaults", async () => {
  localStorage.setItem("isAdmin", "crm"); localStorage.setItem("role", "admin");
  getCoinSettings.mockRejectedValue(new Error("Unable to load saved settings"));
  render(<MonsoonCoins />);
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Unable to load saved settings"));
  expect(screen.queryByRole("button", { name: "Save settings" })).not.toBeInTheDocument();
});
test("customer wallets distinguish a real zero balance from a failed request", async () => {
  localStorage.setItem("isAdmin", "crm"); localStorage.setItem("role", "admin");
  getCoinSettings.mockResolvedValue({ enabled: false, version: 0, earningBasisPoints: 100, coinValuePaise: 100, maximumRedemption: 0 });
  getCoinCustomers.mockResolvedValue({ rows: [{ _id: "customer", name: "Test Customer", phoneNumber: "9876543210", available: 0, balance: 0, reserved: 0 }], total: 1 });
  render(<MonsoonCoins />);
  await screen.findByRole("button", { name: "Save settings" });
  fireEvent.click(screen.getByRole("button", { name: "Customer wallets" }));
  expect(await screen.findByText("Test Customer")).toBeInTheDocument();
  expect(screen.getAllByText("0.00")).toHaveLength(3);
});

function adminSettings() {
  localStorage.setItem("isAdmin", "crm"); localStorage.setItem("role", "admin");
  getCoinSettings.mockResolvedValue({ enabled: false, version: 1, earningBasisPoints: 100, coinValuePaise: 100, maximumRedemption: 0 });
}

const manualCustomer = { customer: { _id: "customer", name: "Manual Test Customer", phoneNumber: "9876543210" },
  wallet: { available: 500, balance: 500, reserved: 0, shortfall: 0, version: 1 }, history: { rows: [], total: 0, page: 1, totalPages: 0 } };
async function openManualAdjustment() {
  adminSettings();
  getCoinCustomers.mockResolvedValue({ rows: [{ ...manualCustomer.customer, ...manualCustomer.wallet }], total: 1 });
  getCoinCustomer.mockResolvedValue(manualCustomer);
  render(<MonsoonCoins />);
  await screen.findByRole("button", { name: "Save settings" });
  fireEvent.click(screen.getByRole("button", { name: "Customer wallets" }));
  fireEvent.click(await screen.findByRole("button", { name: "View history" }));
  fireEvent.click(await screen.findByRole("button", { name: "Add / Remove Coins" }));
}
test("manual credit submits an audited coin quantity and displays the updated audit history", async () => {
  await openManualAdjustment();
  const wallet = { ...manualCustomer.wallet, available: 1000, balance: 1000, version: 2 };
  adjustCoinCustomer.mockImplementation(async () => {
    getCoinCustomer.mockResolvedValue({ ...manualCustomer, wallet, history: { rows: [{ _id: "adjustment", type: "adjusted", isAdminAdjustment: true,
      coins: 500, balanceChange: 500, balanceAfter: 1000, createdAt: "2026-12-17T00:00:00Z", outletName: "Monsoon Head Office",
      adjustment: { actorId: "admin-id", reason: "Approved test credit" } }], total: 1, page: 1, totalPages: 1 } });
    return { wallet };
  });
  fireEvent.change(screen.getByLabelText("Coins to adjust"), { target: { value: "500" } });
  fireEvent.change(screen.getByLabelText("Adjustment reason"), { target: { value: " Approved test credit " } });
  fireEvent.click(screen.getByRole("button", { name: "Save coin adjustment" }));
  await waitFor(() => expect(adjustCoinCustomer).toHaveBeenCalledWith("customer", {
    operationKey: expect.stringMatching(/^coin-adjustment-/), expectedVersion: 1, direction: "credit", coins: "500", reason: "Approved test credit",
  }));
  expect(await screen.findByText("Admin credit")).toBeInTheDocument();
  expect(screen.getByText("admin-id")).toBeInTheDocument();
  expect(screen.getByText("Approved test credit")).toBeInTheDocument();
});
test("manual removal sends a positive decimal quantity with debit direction", async () => {
  await openManualAdjustment();
  adjustCoinCustomer.mockResolvedValue({ wallet: { ...manualCustomer.wallet, balance: 498.45, available: 498.45, version: 2 } });
  fireEvent.change(screen.getByLabelText("Adjustment action"), { target: { value: "debit" } });
  fireEvent.change(screen.getByLabelText("Coins to adjust"), { target: { value: "1.55" } });
  fireEvent.change(screen.getByLabelText("Adjustment reason"), { target: { value: "Correct duplicate credit" } });
  fireEvent.click(screen.getByRole("button", { name: "Save coin adjustment" }));
  await waitFor(() => expect(adjustCoinCustomer).toHaveBeenCalledWith("customer", expect.objectContaining({ direction: "debit", coins: "1.55", expectedVersion: 1 })));
});
test("missing reasons and zero quantities never submit an adjustment", async () => {
  await openManualAdjustment();
  const button = screen.getByRole("button", { name: "Save coin adjustment" });
  fireEvent.change(screen.getByLabelText("Coins to adjust"), { target: { value: "0" } });
  fireEvent.submit(button.closest("form"));
  expect(await screen.findByRole("alert")).toHaveTextContent("greater than zero");
  fireEvent.change(screen.getByLabelText("Coins to adjust"), { target: { value: "5" } });
  fireEvent.submit(button.closest("form"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Enter a reason");
  expect(adjustCoinCustomer).not.toHaveBeenCalled();
});
test("an unconfirmed request retries the identical payload and disables duplicate clicks", async () => {
  await openManualAdjustment();
  adjustCoinCustomer.mockRejectedValueOnce(new Error("Request could not be confirmed"))
    .mockResolvedValueOnce({ wallet: { ...manualCustomer.wallet, available: 505, balance: 505, version: 2 } });
  fireEvent.change(screen.getByLabelText("Coins to adjust"), { target: { value: "5" } });
  fireEvent.change(screen.getByLabelText("Adjustment reason"), { target: { value: "Test retry" } });
  fireEvent.click(screen.getByRole("button", { name: "Save coin adjustment" }));
  const retry = await screen.findByRole("button", { name: "Retry adjustment" });
  expect(screen.getByLabelText("Coins to adjust")).toBeDisabled();
  fireEvent.click(retry);
  await waitFor(() => expect(adjustCoinCustomer).toHaveBeenCalledTimes(2));
  expect(adjustCoinCustomer.mock.calls[1]).toEqual(adjustCoinCustomer.mock.calls[0]);
});

test("an outlet settlement draft sends exact paise and does not mark it paid", async () => {
  adminSettings();
  getCoinOutlets.mockResolvedValue({ rows: [{ outletId: "outlet", outletName: "Monsoon Test", outstandingRupees: 100, settledRupees: 0 }], total: 1 });
  getCoinSettlements.mockResolvedValue({ rows: [], total: 0 });
  createCoinSettlement.mockResolvedValue({ _id: "draft", status: "pending" });
  render(<MonsoonCoins />);
  await screen.findByRole("button", { name: "Save settings" });
  fireEvent.click(screen.getByRole("button", { name: "Outlet rewards & dues" }));
  fireEvent.click(await screen.findByRole("button", { name: "Track settlement" }));
  await screen.findByRole("button", { name: "Save settlement record" });
  fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "24.55" } });
  fireEvent.click(screen.getByRole("button", { name: "Save settlement record" }));
  await waitFor(() => expect(createCoinSettlement).toHaveBeenCalledWith({
    operationKey: expect.any(String), outletId: "outlet", amountPaise: 2455, status: "pending", paymentReference: null, settlementDate: null,
  }));
  expect(markCoinSettlementPaid).not.toHaveBeenCalled();
});

test("outlet activity identifies the customer, transaction and booking inside the existing screen", async () => {
  adminSettings();
  getCoinOutlets.mockResolvedValue({rows: [{outletId: "outlet", outletName: "Test Outlet", earned: 14.29, redeemed: 390, outstandingRupees: 390}], total: 1});
  getCoinOutletTransactions.mockResolvedValue({rows: [{_id: "entry", customerId: "user", customerName: "Test Coin Customer", customerPhone: "9876543210", type: "redeemed", coins: 390, rupeeValue: 390, billId: "booking-390", createdAt: "2026-12-21T06:00:00Z"}], total: 1});
  render(<MonsoonCoins />); await screen.findByRole("button", {name: "Save settings"});
  fireEvent.click(screen.getByRole("button", {name: "Outlet rewards & dues"}));
  fireEvent.click(await screen.findByRole("button", {name: "View activity"}));
  expect(await screen.findByText("Test Coin Customer")).toBeInTheDocument();
  expect(screen.getByText("9876543210")).toBeInTheDocument(); expect(screen.getByText("booking-390")).toBeInTheDocument();
  expect(getCoinOutletTransactions).toHaveBeenCalledWith("outlet", 1);
});

test("marking a draft settled retains its amount and sends payment proof plus its original version", async () => {
  adminSettings();
  getCoinSettlements.mockResolvedValue({ rows: [{ _id: "draft", outletId: "outlet", outletName: "Monsoon Test", amount: 24.55, status: "pending", version: 7 }], total: 1 });
  markCoinSettlementPaid.mockResolvedValue({ _id: "draft", status: "settled", version: 8 });
  render(<MonsoonCoins />);
  await screen.findByRole("button", { name: "Save settings" });
  fireEvent.click(screen.getByRole("button", { name: "Manual settlements" }));
  fireEvent.click(await screen.findByRole("button", { name: "Mark settled" }));
  expect(screen.getByLabelText(/Amount/)).toHaveAttribute("readonly");
  expect(screen.getByLabelText("Payment reference")).toBeRequired();
  expect(screen.getByLabelText("Settlement date")).toBeRequired();
  fireEvent.change(screen.getByLabelText("Payment reference"), { target: { value: " UTR-12345 " } });
  fireEvent.change(screen.getByLabelText("Settlement date"), { target: { value: "2026-12-17" } });
  fireEvent.click(screen.getByRole("button", { name: "Save settlement record" }));
  await waitFor(() => expect(markCoinSettlementPaid).toHaveBeenCalledWith("draft", {
    operationKey: expect.any(String), expectedVersion: 7, paymentReference: "UTR-12345", settlementDate: "2026-12-17",
  }));
  expect(createCoinSettlement).not.toHaveBeenCalled();
});

async function openPendingSettlementList() {
  adminSettings();
  getCoinSettlements.mockResolvedValue({ rows: [{ _id: "draft", outletId: "outlet", outletName: "Monsoon Pending Outlet", amount: 24.55, status: "pending", version: 7 }], total: 1 });
  render(<MonsoonCoins />);
  await screen.findByRole("button", { name: "Save settings" });
  fireEvent.click(screen.getByRole("button", { name: "Manual settlements" }));
  await screen.findByRole("button", { name: "Mark settled" });
}

test("opening and cancelling an existing settlement preserves the loaded table", async () => {
  await openPendingSettlementList();
  fireEvent.click(screen.getByRole("button", { name: "Mark settled" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByRole("button", { name: "Mark settled" })).toBeInTheDocument();
  expect(screen.getByText("Monsoon Pending Outlet")).toBeInTheDocument();
});

test("selecting the active tab reloads its rows instead of leaving an empty table", async () => {
  await openPendingSettlementList();
  fireEvent.click(screen.getByRole("button", { name: "Manual settlements" }));
  expect(await screen.findByRole("button", { name: "Mark settled" })).toBeInTheDocument();
  expect(getCoinSettlements).toHaveBeenCalledTimes(2);
});

test("settlement confirmation blocks duplicate submissions while the request is pending", async () => {
  await openPendingSettlementList();
  let resolve;
  markCoinSettlementPaid.mockReturnValue(new Promise(done => { resolve = done; }));
  fireEvent.click(screen.getByRole("button", { name: "Mark settled" }));
  fireEvent.change(screen.getByLabelText("Payment reference"), { target: { value: "BANK-ONE" } });
  fireEvent.change(screen.getByLabelText("Settlement date"), { target: { value: "2026-12-17" } });
  const button = screen.getByRole("button", { name: "Save settlement record" });
  fireEvent.submit(button.closest("form")); fireEvent.submit(button.closest("form"));
  expect(markCoinSettlementPaid).toHaveBeenCalledTimes(1);
  resolve({ _id: "draft", status: "settled" });
  await waitFor(() => expect(screen.queryByRole("button", { name: "Save settlement record" })).not.toBeInTheDocument());
});
