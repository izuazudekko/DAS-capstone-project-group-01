import { randomInt, randomUUID } from 'node:crypto';

// Excludes visually/phonetically ambiguous characters (0, O, 1, I, L)
// so reservation codes are easy to read aloud at the studio desk.
const READABLE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Generates a cryptographically random UUID v4 identifier.
 * @returns {string}
 */
export function newId() {
  return randomUUID();
}

/**
 * Generates a short, human-readable reservation reference code (WK-XXXX-XXXX)
 * using node:crypto rather than Math.random.
 * @returns {string}
 */
export function newReference() {
  const randomChars = (length) => {
    let result = '';
    for (let i = 0; i < length; i += 1) {
      const index = randomInt(0, READABLE_ALPHABET.length);
      result += READABLE_ALPHABET[index];
    }
    return result;
  };

  return `WK-${randomChars(4)}-${randomChars(4)}`;
}
