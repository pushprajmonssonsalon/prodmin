export const approvedCoinPolicies = Object.freeze({ redemptionLimitUnit: "paise", mixedPaymentEarningPolicy: "proportional_net",
  disabledPolicy: "earning_only", onlineOutletPolicy: "associated_outlet_else_head_office", settlementMode: "manual_reference" });
export function minorUnits(value, label) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(String(value))) throw new Error(`${label} must have at most two decimal places.`);
  const [whole, fraction = ""] = String(value).split(".");
  // Parse the complete integer string, avoiding floating-point multiplication.
  const amount = Number(`${whole}${fraction.padEnd(2, "0")}`);
  if (!Number.isSafeInteger(amount)) throw new Error(`${label} is too large.`);
  return amount;
}
export function settingsForm(settings) {
  return { enabled: settings.enabled, earningPercentage: String(settings.earningBasisPoints / 100),
    coinValue: String(settings.coinValuePaise / 100), maximumRedemption: String(settings.maximumRedemption / 100),
    ...approvedCoinPolicies };
}
export function settingsPayload(form) {
  const coinValuePaise = minorUnits(form.coinValue, "Coin value");
  if (!coinValuePaise) throw new Error("Coin value must be greater than zero.");
  if (Object.entries(approvedCoinPolicies).some(([key, value]) => form[key] !== value)) throw new Error("Coin settings must follow the approved program policies.");
  return { enabled: form.enabled, earningBasisPoints: minorUnits(form.earningPercentage, "Earning percentage"),
    coinValuePaise, maximumRedemption: minorUnits(form.maximumRedemption, "Redemption limit"),
    ...approvedCoinPolicies };
}
