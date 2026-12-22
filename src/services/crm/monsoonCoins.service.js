import API_REQUEST from "../utils/axios.utils";

const baseUrl = process.env.REACT_APP_API_URL || "https://app.smartsalon.in";
function request(path, method = "get", data = null) {
  return API_REQUEST(
    `${baseUrl.replace(/\/+$/, "")}/monsoonCoins/admin/${path}`,
    method,
    data,
    localStorage.getItem("crmtoken"),
  );
}
export const getCoinSettings = () => request("settings");
export const saveCoinSettings = (payload) =>
  request("settings", "put", payload);
export const getCoinSettingsHistory = (page = 1) =>
  request(`settings/history?page=${page}&limit=20`);
export const getCoinCustomers = (page = 1, phoneNumber = "") =>
  request(
    `customers?page=${page}&limit=20${phoneNumber ? `&phoneNumber=${encodeURIComponent(phoneNumber)}` : ""}`,
  );
export const getCoinCustomer = (id, page = 1) =>
  request(`customers/${encodeURIComponent(id)}?page=${page}&limit=20`);
export const adjustCoinCustomer = (id, payload) =>
  request(`customers/${encodeURIComponent(id)}/adjustments`, "post", payload);
export const getCoinOutlets = (page = 1) =>
  request(`outlets?page=${page}&limit=20`);
export const getCoinOutletTransactions = (outletId, page = 1) =>
  request(
    `outlets/${encodeURIComponent(outletId || "head-office")}/transactions?page=${page}&limit=20`,
  );
export const getCoinSettlements = (page = 1, status = "") =>
  request(
    `settlements?page=${page}&limit=20${status ? `&status=${encodeURIComponent(status)}` : ""}`,
  );
export const createCoinSettlement = (payload) =>
  request("settlements", "post", payload);
export const markCoinSettlementPaid = (id, payload) =>
  request(`settlements/${encodeURIComponent(id)}/settle`, "post", payload);
