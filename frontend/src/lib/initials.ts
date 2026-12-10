/** Up to two letters for a person: the first and last word of a name, or of the start of an email. */
export function initials(name: string): string {
  const words = (name.includes("@") ? name.split("@")[0].split(/[._+-]/) : name.split(/\s/)).filter(Boolean);
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  // Array.from keeps a letter outside the basic alphabet whole.
  return ends.map((word) => Array.from(word)[0].toUpperCase()).join("") || "?";
}
