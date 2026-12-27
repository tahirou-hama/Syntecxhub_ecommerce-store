export const CURRENCIES = Object.freeze({
  XOF: Object.freeze({
    code: "XOF",
    name: "West African CFA franc",
    decimalPlaces: 0,
  }),

  USD: Object.freeze({
    code: "USD",
    name: "US dollar",
    decimalPlaces: 2,
  }),

  EUR: Object.freeze({
    code: "EUR",
    name: "Euro",
    decimalPlaces: 2,
  }),

  INR: Object.freeze({
    code: "INR",
    name: "Indian rupee",
    decimalPlaces: 2,
  }),

  KWD: Object.freeze({
    code: "KWD",
    name: "Kuwaiti dinar",
    decimalPlaces: 3,
  }),
});

export const CURRENCY_CODES = Object.freeze(
  Object.keys(CURRENCIES)
);

export const CURRENCY_DECIMAL_PLACES = Object.freeze(
  Object.fromEntries(
    Object.entries(CURRENCIES).map(([code, currency]) => [
      code,
      currency.decimalPlaces,
    ])
  )
);
