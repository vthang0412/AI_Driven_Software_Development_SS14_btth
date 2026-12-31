// Bang gia dung chung cho server (luu phieu) va giao dien (tam tinh)
const UNIT_PRICES = {wash: 15000, wash_dry: 20000, wash_iron: 30000};

export function calculateOrderTotal(service, weightKg, isExpress = false) {
  const unitPrice = UNIT_PRICES[service] || 0;
  let total = unitPrice * weightKg;
  if (weightKg >= 5) total = total * 0.9;
  if (isExpress) total = total * 1.3;
  return Math.round(total);
}
