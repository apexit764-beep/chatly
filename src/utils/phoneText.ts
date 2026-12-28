/** A phone number inside an Arabic sentence, isolated so its «+» stays on the left of the digits. */
export const ltr = (e164: string): string => `\u2066${e164}\u2069`;

/** The same for every phone number found in a stored text (balance movements, notes). */
export const isolatePhones = (text: string): string => text.replace(/\+\d{6,15}/g, (m) => ltr(m));
