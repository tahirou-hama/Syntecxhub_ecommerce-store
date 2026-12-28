export const CURRENCY_DECIMALS = {
  XOF: 0,
  USD: 2,
  EUR: 2,
  INR: 2,
  KWD: 3,
};

export const getPriceInputStep = (currency) => {
  const decimals = CURRENCY_DECIMALS[currency];

  return decimals === undefined ? "1" : String(1 / 10 ** decimals);
};

export const parsePriceInput = (value, currency) => {
  if (value === "") {
    return null;
  }

  const decimals = CURRENCY_DECIMALS[currency];

  if (decimals === undefined) {
    throw new RangeError("Choose a supported currency.");
  }

  const normalizedValue = String(value).trim();
  const match = normalizedValue.match(/^(\d*)(?:\.(\d*))?$/);

  if (
    !match ||
    (!match[1] && !match[2]) ||
    (match[2] || "").length > decimals
  ) {
    throw new RangeError(
      `Enter a valid price with no more than ${decimals} decimal places.`,
    );
  }

  const scale = 10n ** BigInt(decimals);
  const wholePart = BigInt(match[1] || "0");
  const fractionalPart = BigInt(
    (match[2] || "").padEnd(decimals, "0") || "0",
  );

  const smallestUnitAmount = wholePart * scale + fractionalPart;

  if (smallestUnitAmount > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("The price is too large.");
  }

  return Number(smallestUnitAmount);
};

export const formatPriceInput = (amount, currency) => {
  const decimals = CURRENCY_DECIMALS[currency];

  if (
    !Number.isSafeInteger(amount) ||
    amount < 0 ||
    decimals === undefined
  ) {
    return "";
  }

  const scale = 10n ** BigInt(decimals);
  const smallestUnitAmount = BigInt(amount);
  const wholePart = smallestUnitAmount / scale;
  const fractionalPart = smallestUnitAmount % scale;

  if (decimals === 0 || fractionalPart === 0n) {
    return wholePart.toString();
  }

  const fraction = fractionalPart
    .toString()
    .padStart(decimals, "0")
    .replace(/0+$/, "");

  return `${wholePart}.${fraction}`;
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
