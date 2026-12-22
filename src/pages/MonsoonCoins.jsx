import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import Layout from "../components/Layout";
import TopBar from "../components/commoncomponents/TopBar";
import Wrapper from "../components/commoncomponents/Wrapper";
import SearchInput from "../components/commoncomponents/inputs/SearchInput";
import Pagination from "../components/pagination/Pagination";
import { handleError } from "../services/utils/errorHandler";
import { minorUnits, settingsForm, settingsPayload } from "../services/utils/monsoonCoinsForm";
import { getCoinSettings, saveCoinSettings, getCoinSettingsHistory, getCoinCustomers, getCoinCustomer, getCoinOutlets,
  getCoinSettlements, createCoinSettlement, markCoinSettlementPaid, adjustCoinCustomer, getCoinOutletTransactions } from "../services/crm/monsoonCoins.service";

const number = value => Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = value => `₹${number(value)}`;
const date = value => value ? new Date(value).toLocaleString("en-IN") : "—";
const inputClass = "border-2 outline-none border-gray-300 focus:ring-2 p-2 rounded-md w-full";
const buttonClass = "bg-black text-white rounded-md px-4 py-2 disabled:opacity-50 disabled:cursor-not-allowed";
const cardClass = "bg-white border p-4 sm:p-6 rounded-md shadow-md";
function operationKey(prefix = "coin-settlement") { return `${prefix}-${Array.from(window.crypto.getRandomValues(new Uint32Array(4))).join("-")}`; }
function Field({ label, children }) {
  return <label className="flex flex-col gap-2"><span className="font-medium text-gray-700">{label}</span>{children}</label>;
}
function DataTable({ columns, rows, empty = "No transactions yet." }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm text-left text-gray-500">
    <thead className="text-xs text-gray-700 uppercase bg-gray-50"><tr>{columns.map(column => <th key={column.key} className="px-4 py-3 whitespace-nowrap">{column.label}</th>)}</tr></thead>
    <tbody>{rows.map((row, index) => <tr key={row._id || row.outletId || index} className="bg-white border-b hover:bg-gray-50">{columns.map(column => <td key={column.key} className="px-4 py-4">{column.render ? column.render(row) : row[column.key] ?? "—"}</td>)}</tr>)}
      {!rows.length && <tr><td className="px-4 py-6 text-center" colSpan={columns.length}>{empty}</td></tr>}
    </tbody></table></div>;
}
function Pages({ data, page, onChange }) {
  return data.total > 0 ? <Pagination totalItems={data.total} itemsPerPage={20} currentPage={page} onPageChange={onChange} /> : null;
}
const historyColumns = [
  { key: "createdAt", label: "Date", render: row => date(row.createdAt) },
  { key: "type", label: "Transaction", render: row => row.isAdminAdjustment ? row.balanceChange < 0 ? "Admin debit" : "Admin credit" : row.type },
  { key: "coins", label: "Coins", render: row => number(row.coins) },
  { key: "rupeeValue", label: "Original value", render: row => money(row.rupeeValue) },
  { key: "outletName", label: "Outlet", render: row => row.outletName || row.outletId || "Not assigned" },
  { key: "billId", label: "Bill reference", render: row => row.isAdminAdjustment ? "Manual adjustment" : row.billId },
  { key: "balanceAfter", label: "Balance after", render: row => number(row.balanceAfter) },
  { key: "admin", label: "Administrator", render: row => row.adjustment?.actorId || "—" },
  { key: "reason", label: "Adjustment reason", render: row => row.adjustment?.reason || "—" },
];

export default function MonsoonCoins() {
  const authorized = localStorage.getItem("isAdmin") === "crm" && localStorage.getItem("role") === "admin";
  const [tab, setTab] = useState("settings");
  const [settings, setSettings] = useState(null);
  const [form, setForm] = useState(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], total: 0 });
  const [phone, setPhone] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [customer, setCustomer] = useState(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerError, setCustomerError] = useState("");
  const [outletActivity, setOutletActivity] = useState(null);
  const [outletPage, setOutletPage] = useState(1);
  const [outletRows, setOutletRows] = useState({ rows: [], total: 0 });
  const [outletLoading, setOutletLoading] = useState(false);
  const [outletError, setOutletError] = useState("");
  const [settlementFilter, setSettlementFilter] = useState("");
  const [settlementDraft, setSettlementDraft] = useState(null);
  const [settlementSaving, setSettlementSaving] = useState(false);
  const settlementLock = useRef(false);
  const [adjustmentDraft, setAdjustmentDraft] = useState(null);
  const [adjustmentSaving, setAdjustmentSaving] = useState(false);
  const [adjustmentSubmitted, setAdjustmentSubmitted] = useState(false);
  const [adjustmentError, setAdjustmentError] = useState("");
  const adjustmentLock = useRef(false);
  const adjustmentPayload = useRef(null);

  useEffect(() => {
    if (!authorized) return;
    let live = true;
    setLoading(true); setError("");
    const request = tab === "settings" ? getCoinSettings() : tab === "customers" ? getCoinCustomers(page, search) :
      tab === "outlets" ? getCoinOutlets(page) : tab === "settlements" ? getCoinSettlements(page, settlementFilter) : getCoinSettingsHistory(page);
    request.then(result => {
      if (!live) return;
      if (tab === "settings") { setSettings(result); setForm(settingsForm(result)); }
      else setData(result);
    }).catch(caught => { if (live) setError(caught.message || "Unable to load Monsoon Coins."); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [authorized, tab, page, search, refresh, settlementFilter]);

  useEffect(() => {
    if (!authorized || !selectedId || tab !== "customers") return;
    let live = true;
    setCustomerLoading(true); setCustomerError("");
    getCoinCustomer(selectedId, historyPage).then(result => { if (live) setCustomer(result); })
      .catch(caught => { if (live) setCustomerError(caught.message || "Unable to load customer history."); })
      .finally(() => { if (live) setCustomerLoading(false); });
    return () => { live = false; };
  }, [authorized, selectedId, historyPage, tab, refresh]);

  useEffect(() => {
    if (!authorized || tab !== "outlets" || !outletActivity) return;
    let live = true;
    setOutletLoading(true); setOutletError(""); setOutletRows({ rows: [], total: 0 });
    getCoinOutletTransactions(outletActivity.outletId, outletPage).then(result => { if (live) setOutletRows(result); })
      .catch(error => { if (live) setOutletError(error.message || "Unable to load outlet activity."); })
      .finally(() => { if (live) setOutletLoading(false); });
    return () => { live = false; };
  }, [authorized, tab, outletActivity, outletPage, refresh]);

  function closeAdjustment() { setAdjustmentDraft(null); setAdjustmentSubmitted(false); setAdjustmentError(""); adjustmentPayload.current = null; }
  function changeTab(next) { if (adjustmentLock.current || settlementLock.current) return; closeAdjustment(); setSettlementDraft(null); if (next === tab) setRefresh(value => value + 1); setTab(next); setPage(1); setData({ rows: [], total: 0 }); setError(""); setSelectedId(null); setCustomer(null); }
  function openCustomer(id) { if (adjustmentLock.current) return; closeAdjustment(); setSelectedId(id); setHistoryPage(1); setCustomer(null); }
  function openAdjustment() {
    if (!customer || !Number.isSafeInteger(customer.wallet.version)) { toast.error("Reload the customer wallet before adjusting it."); return; }
    adjustmentPayload.current = null; setAdjustmentSubmitted(false); setAdjustmentError("");
    setAdjustmentDraft({ customerId: customer.customer._id, operationKey: operationKey("coin-adjustment"), expectedVersion: customer.wallet.version,
      direction: "credit", coins: "", reason: "" });
  }
  async function saveAdjustment(event) {
    event.preventDefault();
    if (adjustmentLock.current || !adjustmentDraft) return;
    try {
      let payload = adjustmentPayload.current;
      if (!payload) {
        if (!minorUnits(adjustmentDraft.coins, "Coins")) throw new Error("Coins must be greater than zero.");
        if (!adjustmentDraft.reason.trim()) throw new Error("Enter a reason for the adjustment.");
        payload = { operationKey: adjustmentDraft.operationKey, expectedVersion: adjustmentDraft.expectedVersion,
          direction: adjustmentDraft.direction, coins: adjustmentDraft.coins, reason: adjustmentDraft.reason.trim() };
        adjustmentPayload.current = payload; setAdjustmentSubmitted(true);
      }
      adjustmentLock.current = true; setAdjustmentSaving(true); setAdjustmentError("");
      const result = await adjustCoinCustomer(adjustmentDraft.customerId, payload);
      setCustomer(value => value ? { ...value, wallet: result.wallet } : value);
      closeAdjustment(); setHistoryPage(1); setRefresh(value => value + 1);
      toast.success("Coin adjustment saved with an audit record.");
    } catch (caught) {
      setAdjustmentError(caught.message || "The adjustment could not be confirmed. Retry the same request or reload the wallet.");
      handleError(caught);
    } finally { adjustmentLock.current = false; setAdjustmentSaving(false); }
  }
  function change(event) { const { name, value, checked, type } = event.target; setForm(previous => ({ ...previous, [name]: type === "checkbox" ? checked : value })); }
  async function save(event) {
    event.preventDefault();
    if (saving) return;
    try {
      if (!reason.trim()) throw new Error("Enter a reason for this settings change.");
      const payload = settingsPayload(form);
      setSaving(true);
      const result = await saveCoinSettings({ expectedVersion: settings.version, settings: payload, reason: reason.trim() });
      setSettings(result); setForm(settingsForm(result)); setReason(""); toast.success("Monsoon Coins settings saved.");
    } catch (caught) { handleError(caught); }
    finally { setSaving(false); }
  }
  function searchCustomers(event) {
    event.preventDefault();
    if (adjustmentLock.current) return;
    if (phone && !/^\+?\d{1,15}$/.test(phone)) { toast.error("Enter a valid customer phone number."); return; }
    setPage(1); setSelectedId(null); setCustomer(null); setSearch(phone); setRefresh(previous => previous + 1);
  }
  function openSettlement(row, existing = false) {
    if (tab !== "settlements") changeTab("settlements");
    setSettlementDraft({ operationKey: operationKey(), paymentId: existing ? row._id : null,
      expectedVersion: row.version, outletId: row.outletId, outletName: row.outletName || row.outletId,
      amount: String(existing ? row.amount : row.outstandingRupees), status: existing ? "settled" : "pending",
      paymentReference: row.paymentReference || "", settlementDate: row.settlementDate || "" });
  }
  async function saveSettlement(event) {
    event.preventDefault();
    if (settlementLock.current) return;
    try {
      const amountPaise = minorUnits(settlementDraft.amount, "Settlement amount");
      if (!amountPaise) throw new Error("Settlement amount must be greater than zero.");
      const proof = { paymentReference: settlementDraft.paymentReference.trim() || null, settlementDate: settlementDraft.settlementDate || null };
      if (settlementDraft.status === "settled" && (!proof.paymentReference || !proof.settlementDate)) throw new Error("Enter the payment reference and settlement date.");
      settlementLock.current = true; setSettlementSaving(true);
      if (settlementDraft.paymentId) await markCoinSettlementPaid(settlementDraft.paymentId, {
        operationKey: settlementDraft.operationKey, expectedVersion: settlementDraft.expectedVersion, ...proof });
      else await createCoinSettlement({ operationKey: settlementDraft.operationKey, outletId: settlementDraft.outletId,
        amountPaise, status: settlementDraft.status, ...proof });
      setSettlementDraft(null); setRefresh(value => value + 1); toast.success("Settlement record saved. No funds were transferred.");
    } catch (caught) { handleError(caught); }
    finally { settlementLock.current = false; setSettlementSaving(false); }
  }
  const customerColumns = [
    { key: "name", label: "Customer" }, { key: "phoneNumber", label: "Phone" },
    { key: "available", label: "Available coins", render: row => number(row.available) },
    { key: "reserved", label: "Reserved coins", render: row => number(row.reserved) },
    { key: "balance", label: "Balance", render: row => number(row.balance) },
    { key: "history", label: "History", render: row => <button className="underline text-black" disabled={adjustmentSaving} onClick={() => openCustomer(row._id)}>View history</button> },
  ];
  const outletColumns = [
    { key: "outletName", label: "Outlet", render: row => row.outletName || row.outletId || "Not assigned" },
    ...["earned", "redeemed", "refunded", "reversed"].map(key => ({ key, label: `${key} coins`, render: row => number(row[key]) })),
    { key: "outstandingRupees", label: "Head office payable", render: row => money(row.outstandingRupees) },
    { key: "settledRupees", label: "Settled", render: row => money(row.settledRupees) },
    { key: "activity", label: "Customers & transactions", render: row => <button className="underline text-black" onClick={() => { setOutletActivity(row); setOutletPage(1); }}>View activity</button> },
    { key: "tracking", label: "Settlement", render: row => row.outletId && row.outstandingRupees > 0 ? <button className="underline text-black" onClick={() => openSettlement(row)}>Track settlement</button> : "—" },
  ];

  return <Layout><TopBar title="Monsoon Coins / Wallet Management" /><Wrapper>
    {!authorized ? <div className={cardClass} role="alert">This screen is available to the central admin account.</div> : <div className="space-y-5">
      <div className="flex flex-wrap gap-2" aria-label="Wallet management sections">{[["settings", "Reward settings"], ["customers", "Customer wallets"], ["outlets", "Outlet rewards & dues"], ["settlements", "Manual settlements"], ["audit", "Settings history"]].map(([key, label]) =>
        <button key={key} type="button" aria-pressed={tab === key} onClick={() => changeTab(key)} disabled={saving || settlementSaving || adjustmentSaving}
          className={tab === key ? buttonClass : "bg-white border text-gray-700 rounded-md px-4 py-2"}>{label}</button>)}</div>
      {loading ? <p role="status">Loading Monsoon Coins…</p> : error ? <div className={cardClass} role="alert"><p>{error}</p><button className={`${buttonClass} mt-3`} onClick={() => setRefresh(previous => previous + 1)}>Retry</button></div> : <>
        {tab === "settings" && form && <form className={`${cardClass} space-y-5`} onSubmit={save}>
          <div><h2 className="font-medium text-black text-xl mb-2">Reward program</h2><p className="text-sm text-gray-500">Manage shared Monsoon Coins independently of outlet cashback. Rule changes apply to new transactions; earlier transactions keep their original values.</p></div>
          <label className="flex gap-3 items-center"><input name="enabled" type="checkbox" checked={form.enabled} onChange={change} disabled={saving} /><span className="font-medium text-gray-700">Enable coin earning</span></label>
          <p className="text-sm text-gray-500">Turning earning off does not prevent customers from redeeming previously earned coins.</p>
          <fieldset disabled={saving} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Earning percentage (%)"><input className={inputClass} aria-label="Earning percentage" name="earningPercentage" type="number" min="0" step="0.01" required value={form.earningPercentage} onChange={change} /></Field>
            <Field label="Value of one coin (₹)"><input className={inputClass} aria-label="Value of one coin" name="coinValue" type="number" min="0.01" step="0.01" required value={form.coinValue} onChange={change} /></Field>
            <Field label="Maximum redemption per bill (₹; 0 = unlimited)"><input className={inputClass} aria-label="Maximum redemption per bill" name="maximumRedemption" type="number" min="0" step="0.01" required value={form.maximumRedemption} onChange={change} /></Field>
          </fieldset>
          <div className="text-sm text-gray-500 space-y-1"><p>No expiry. Coins support two decimal places. Cashback is applied first.</p><p>Refunds restore original payment sources proportionally. Reversed earnings may create a shortfall that future earnings clear.</p><p>Head office funds outlet coin redemptions. This screen does not initiate payouts.</p></div>
          <div className="text-sm text-gray-500 space-y-1"><p>Earning uses the proportional GST-exclusive cash/online payment, excluding cashback and coins.</p><p>Online orders are attributed to their associated outlet, or to Head Office if no outlet is associated.</p></div>
          <Field label="Reason for change"><textarea className={inputClass} name="reason" required maxLength={500} rows={2} value={reason} onChange={event => setReason(event.target.value)} disabled={saving} /></Field>
          <div className="flex items-center flex-wrap gap-4"><button type="submit" className={buttonClass} disabled={saving}>{saving ? "Saving…" : "Save settings"}</button><span className="text-sm text-gray-500">Settings version {settings.version}</span><button type="button" className="underline text-gray-700" disabled={saving} onClick={() => setRefresh(previous => previous + 1)}>Reload saved settings</button></div>
        </form>}
        {tab === "customers" && <>
          <section className={`${cardClass} space-y-4`}><h2 className="font-medium text-black text-xl">Customer wallets</h2>
            <form className="flex gap-3 flex-wrap" onSubmit={searchCustomers}><SearchInput name="customer-phone" placeholder="Search exact customer phone number" value={phone} onChange={event => setPhone(event.target.value)} /><button className={buttonClass} type="submit">Search</button><button type="button" className="underline text-gray-700" onClick={() => { setPhone(""); setSearch(""); setPage(1); setSelectedId(null); setCustomer(null); }}>Clear</button></form>
            <DataTable columns={customerColumns} rows={data.rows} empty="No matching customers." /><Pages data={data} page={page} onChange={setPage} /></section>
          {selectedId && <section className={`${cardClass} space-y-4`}><h2 className="font-medium text-black text-xl">Customer transaction history</h2>
            {customerLoading ? <p role="status">Loading history…</p> : customerError ? <p role="alert">{customerError}</p> : customer && <>
              <p className="text-sm text-gray-500">{customer.customer.name || customer.customer.phoneNumber} · Available: {number(customer.wallet.available)} coins · Reserved: {number(customer.wallet.reserved)} coins{customer.wallet.shortfall > 0 ? ` · Shortfall: ${number(customer.wallet.shortfall)} coins` : ""}</p>
              {!adjustmentDraft && <button type="button" className={buttonClass} onClick={openAdjustment}>Add / Remove Coins</button>}
              {adjustmentDraft && <form className="space-y-4 border rounded-md p-4" onSubmit={saveAdjustment}>
                <h3 className="font-medium text-gray-700">Manual coin adjustment</h3>
                <p className="text-sm text-gray-500">Adjustments are audited separately from earning and outlet settlements. Reserved checkout coins cannot be removed.</p>
                <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4" disabled={adjustmentSaving || adjustmentSubmitted}>
                  <Field label="Adjustment action"><select className={inputClass} value={adjustmentDraft.direction} onChange={event => setAdjustmentDraft(value => ({ ...value, direction: event.target.value }))}>
                    <option value="credit">Add coins</option><option value="debit">Remove coins</option>
                  </select></Field>
                  <Field label="Coins to adjust"><input className={inputClass} type="number" min="0.01" step="0.01" required value={adjustmentDraft.coins} onChange={event => setAdjustmentDraft(value => ({ ...value, coins: event.target.value }))} /></Field>
                  <Field label="Adjustment reason"><textarea className={inputClass} required maxLength={500} rows={2} value={adjustmentDraft.reason} onChange={event => setAdjustmentDraft(value => ({ ...value, reason: event.target.value }))} /></Field>
                </fieldset>
                {adjustmentError && <p role="alert" className="text-sm text-gray-700">{adjustmentError}</p>}
                {adjustmentSubmitted && !adjustmentSaving && <p className="text-sm text-gray-500">Retry sends this same request safely. To start a different adjustment, cancel and reload the wallet first.</p>}
                <div className="flex gap-4 flex-wrap"><button type="submit" className={buttonClass} disabled={adjustmentSaving}>{adjustmentSaving ? "Saving…" : adjustmentSubmitted ? "Retry adjustment" : "Save coin adjustment"}</button>
                  <button type="button" className="underline text-gray-700" disabled={adjustmentSaving} onClick={() => { closeAdjustment(); setRefresh(value => value + 1); }}>Cancel adjustment</button></div>
              </form>}
              <DataTable columns={historyColumns} rows={customer.history.rows} /><Pages data={customer.history} page={historyPage} onChange={setHistoryPage} />
            </>}
          </section>}
        </>}
        {tab === "outlets" && <section className={`${cardClass} space-y-4`}><h2 className="font-medium text-black text-xl">Outlet rewards & head office dues</h2><p className="text-sm text-gray-500">Original redeemed values, less refunded coin payments. These records are separate from royalty settlements.</p><DataTable columns={outletColumns} rows={data.rows} empty="No outlet coin activity yet." /><Pages data={data} page={page} onChange={setPage} />
          {outletActivity && <div className="border-t pt-4 space-y-4"><div className="flex justify-between gap-4"><h3 className="font-medium text-black">Customer activity — {outletActivity.outletName || outletActivity.outletId || "Monsoon Head Office"}</h3><button className="underline text-gray-700" onClick={() => setOutletActivity(null)}>Close activity</button></div>
            {outletLoading ? <p role="status">Loading outlet activity…</p> : outletError ? <div role="alert"><p>{outletError}</p><button className="underline text-black" onClick={() => setRefresh(value => value + 1)}>Retry activity</button></div> : <>
              <DataTable rows={outletRows.rows} empty="No customer coin transactions at this outlet." columns={[
                { key: "createdAt", label: "Date", render: row => date(row.createdAt) },
                { key: "customerName", label: "Customer", render: row => row.customerName || row.customerId },
                { key: "customerPhone", label: "Phone" }, { key: "type", label: "Transaction" },
                { key: "coins", label: "Coins", render: row => number(row.coins) },
                { key: "rupeeValue", label: "Original value", render: row => money(row.rupeeValue) },
                { key: "billId", label: "Booking / bill" },
              ]} /><Pages data={outletRows} page={outletPage} onChange={setOutletPage} /></>}
          </div>}
        </section>}
        {tab === "settlements" && <section className={`${cardClass} space-y-4`}><h2 className="font-medium text-black text-xl">Manual settlement tracking</h2>
          <p className="text-sm text-gray-500">Record external payments here. Pending records do not reduce the payable balance; only settled records do. Start a new record from Outlet rewards & dues.</p>
          <Field label="Show records"><select className={inputClass} value={settlementFilter} onChange={event => { setSettlementFilter(event.target.value); setPage(1); }}><option value="">All</option><option value="pending">Pending</option><option value="settled">Settled</option></select></Field>
          {settlementDraft && <form className="space-y-4 border rounded-md p-4" onSubmit={saveSettlement}>
            <h3 className="font-medium text-gray-700">{settlementDraft.paymentId ? "Mark settlement paid" : "Record settlement"} · {settlementDraft.outletName}</h3>
            <fieldset className="grid grid-cols-1 md:grid-cols-2 gap-4" disabled={settlementSaving}>
              <Field label="Amount (₹)"><input className={inputClass} type="number" min="0.01" step="0.01" required readOnly={!!settlementDraft.paymentId} value={settlementDraft.amount} onChange={event => setSettlementDraft(value => ({ ...value, amount: event.target.value }))} /></Field>
              <Field label="Status"><select className={inputClass} value={settlementDraft.status} disabled={!!settlementDraft.paymentId} onChange={event => setSettlementDraft(value => ({ ...value, status: event.target.value }))}><option value="pending">Pending</option><option value="settled">Settled</option></select></Field>
              <Field label="Payment reference"><input className={inputClass} maxLength={200} required={settlementDraft.status === "settled"} value={settlementDraft.paymentReference} onChange={event => setSettlementDraft(value => ({ ...value, paymentReference: event.target.value }))} /></Field>
              <Field label="Settlement date"><input className={inputClass} type="date" required={settlementDraft.status === "settled"} value={settlementDraft.settlementDate} onChange={event => setSettlementDraft(value => ({ ...value, settlementDate: event.target.value }))} /></Field>
            </fieldset><div className="flex gap-4"><button className={buttonClass} type="submit" disabled={settlementSaving}>{settlementSaving ? "Saving…" : "Save settlement record"}</button><button type="button" className="underline text-gray-700" disabled={settlementSaving} onClick={() => setSettlementDraft(null)}>Cancel</button></div>
          </form>}
          <DataTable rows={data.rows} empty="No manual settlement records yet." columns={[
            { key: "outletName", label: "Outlet", render: row => row.outletName || row.outletId },
            { key: "amount", label: "Amount", render: row => money(row.amount) }, { key: "status", label: "Status" },
            { key: "paymentReference", label: "Payment reference" }, { key: "settlementDate", label: "Settlement date" },
            { key: "createdAt", label: "Recorded", render: row => date(row.createdAt) },
            { key: "action", label: "Action", render: row => row.status === "pending" ? <button className="underline text-black" onClick={() => openSettlement(row, true)}>Mark settled</button> : "—" },
          ]} /><Pages data={data} page={page} onChange={setPage} />
        </section>}
        {tab === "audit" && <section className={`${cardClass} space-y-4`}><h2 className="font-medium text-black text-xl">Settings history</h2><DataTable rows={data.rows} empty="No settings changes yet." columns={[
          { key: "version", label: "Version" }, { key: "createdAt", label: "Date", render: row => date(row.createdAt) },
          { key: "actorId", label: "Admin" }, { key: "reason", label: "Reason" },
          { key: "rules", label: "Saved rules", render: row => `${row.after.enabled ? "Enabled" : "Disabled"}; ${number(row.after.earningBasisPoints / 100)}% earning; ${money(row.after.coinValuePaise / 100)}/coin` },
        ]} /><Pages data={data} page={page} onChange={setPage} /></section>}
      </>}
    </div>}
  </Wrapper></Layout>;
}
