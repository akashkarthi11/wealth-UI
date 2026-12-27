import styles from "./Mono.module.css";

const HUES = 360;

// A steady colour angle from a name, so a bank or a person keeps its colour on every screen.
export function hueOf(name: string): number {
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + letter.charCodeAt(0)) % 9973;
  return hash % HUES;
}

// Two letters: of the first two words for a person (AK), of the first word for anything else (HD).
export function lettersOf(name: string, person: boolean): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const text = person && words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return text.toUpperCase();
}

// The mark before a row: a bank, a merchant or a person as two letters on a quiet tint of its own colour.
export default function Mono({ name, person = false, small = false }: { name: string; person?: boolean; small?: boolean }) {
  return (
    <span className={styles.mono} data-round={person ? "true" : undefined} data-small={small ? "true" : undefined} style={{ ["--h" as string]: hueOf(name) }} aria-hidden="true">
      {lettersOf(name, person)}
    </span>
  );
}
