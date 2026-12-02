/** "1 add", "7 adds": the count with the word that fits it. */
export const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** "Eli's", "Theirs'": a name ending in s takes only the apostrophe. */
export function possessive(name: string): string {
  const n = name.trimEnd();
  if (n === "") return "";
  return /s$/i.test(n) ? `${n}'` : `${n}'s`;
}
