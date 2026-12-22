import { settingsForm, settingsPayload, minorUnits, approvedCoinPolicies } from "./monsoonCoinsForm";

const settings = { enabled: false, earningBasisPoints: 100, coinValuePaise: 100, maximumRedemption: 0,
  ...approvedCoinPolicies };
test("saving disabled settings preserves approved rules including redeemability", () => {
  expect(settingsPayload(settingsForm(settings))).toEqual(settings);
});
test("admin decimal values convert to precise coin and money minor units", () => {
  const form = { ...settingsForm(settings), coinValue: "1.55", earningPercentage: "2.75", maximumRedemption: "49.99" };
  expect(settingsPayload(form)).toMatchObject({ coinValuePaise: 155, earningBasisPoints: 275, maximumRedemption: 4999 });
});
test("policy overrides cannot disable existing coin redemption or change rupee caps", () => {
  expect(() => settingsPayload({ ...settingsForm(settings), disabledPolicy: "earning_and_redemption" })).toThrow(/approved program policies/);
  expect(settingsPayload({ ...settingsForm(settings), enabled: true })).toMatchObject({ enabled: true, disabledPolicy: "earning_only", redemptionLimitUnit: "paise" });
});
test("coin values must be positive, precise and safe", () => {
  for (const value of ["", "-1", "0.001", "1e3", "Infinity", "9007199254740992"]) expect(() => minorUnits(value, "Amount")).toThrow();
  expect(() => settingsPayload({ ...settingsForm(settings), coinValue: "0" })).toThrow(/greater than zero/);
});
