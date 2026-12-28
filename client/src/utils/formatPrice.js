const CURRENCY_DECIMALS = {
  XOF: 0,
  USD: 2,
  EUR: 2,
  INR: 2,
  KWD: 3,
};

export const formatPrice = (amount, currency) => {
  if (
    !Number.isSafeInteger(amount) ||
    !Object.hasOwn(CURRENCY_DECIMALS, currency)
  ) {
    return "Price unavailable";
  }

  const decimalPlaces = CURRENCY_DECIMALS[currency];
  const majorUnitAmount = amount / 10 ** decimalPlaces;

  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
  }).format(majorUnitAmount);
};
