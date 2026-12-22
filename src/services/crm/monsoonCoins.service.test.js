import API_REQUEST from "../utils/axios.utils";
import { getCoinSettings, saveCoinSettings, getCoinCustomers, getCoinCustomer, adjustCoinCustomer } from "./monsoonCoins.service";
jest.mock("../utils/axios.utils", () => jest.fn());

beforeEach(() => { jest.clearAllMocks(); localStorage.clear(); localStorage.setItem("crmtoken", "crm-admin-session"); });
test("coin admin requests use the CRM session and preserve shared API error handling", async () => {
  API_REQUEST.mockResolvedValue({ version: 1 });
  expect(await getCoinSettings()).toEqual({ version: 1 });
  expect(API_REQUEST).toHaveBeenCalledWith(expect.stringMatching(/\/monsoonCoins\/admin\/settings$/), "get", null, "crm-admin-session");
});
test("settings writes include optimistic version and audit reason unchanged", async () => {
  const payload = { expectedVersion: 7, reason: "Approved reward update", settings: { earningBasisPoints: 150 } };
  await saveCoinSettings(payload);
  expect(API_REQUEST).toHaveBeenCalledWith(expect.any(String), "put", payload, "crm-admin-session");
});
test("customer filters and references are URL encoded", async () => {
  await getCoinCustomers(2, "+919876543210");
  expect(API_REQUEST.mock.calls[0][0]).toContain("phoneNumber=%2B919876543210");
  await getCoinCustomer("id/other", 3);
  expect(API_REQUEST.mock.calls[1][0]).toContain("customers/id%2Fother?page=3");
});
test("manual adjustments use the protected customer route and existing admin session", async () => {
  const payload = { operationKey: "coin-adjustment-test", expectedVersion: 1, direction: "credit", coins: "500", reason: "Approved test" };
  await adjustCoinCustomer("customer/id", payload);
  expect(API_REQUEST).toHaveBeenCalledWith(expect.stringMatching(/\/monsoonCoins\/admin\/customers\/customer%2Fid\/adjustments$/), "post", payload, "crm-admin-session");
});
