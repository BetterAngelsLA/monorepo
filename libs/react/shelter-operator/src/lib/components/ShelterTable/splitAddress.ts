const COUNTRY = /^(?:USA|United States)(?:\s+(\d{5}(?:-\d{4})?))?$/;
const STATE = /^(CA|California)(?:\s+(\d{5}(?:-\d{4})?))?$/;

export type SplitAddress = {
  /** Street, or the whole address when it cannot be split. */
  primary: string;
  /** "City, CA 90001" when the address also has a street. */
  secondary?: string;
};

/**
 * Split a stored one-line address into a street line and a city line.
 *
 * Addresses are free text in several shapes: the ZIP may follow the state, the
 * country, or be missing, and many are only a city. Anything that does not end
 * in a recognizable state is returned whole rather than guessed at.
 */
export function splitAddress(address: string): SplitAddress {
  const parts = address
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  const country = parts.at(-1)?.match(COUNTRY);
  if (country) {
    parts.pop();
  }

  const state = parts.at(-1)?.match(STATE);
  if (!state || parts.length < 2) {
    return { primary: address };
  }
  parts.pop();

  const zip = state[2] ?? country?.[1];
  const city = parts.pop();
  const locality = [`${city}, CA`, zip].filter(Boolean).join(' ');

  if (parts.length === 0) {
    return { primary: locality };
  }

  return { primary: parts.join(', '), secondary: locality };
}
