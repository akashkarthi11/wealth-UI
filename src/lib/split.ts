// The split maths, as the BSS does it (PeopleServiceImple.computeShares). Used only to show each part before saving: the server decides the real figures.

export interface SplitPart {
  // Paise before tax, and the tax paise on that part.
  base: number;
  tax: number;
}

// Paise spread over weights, the odd paise going to the biggest remainders, so the parts add up exactly.
function spread(paise: number, weights: number[]): number[] {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!(total > 0)) return weights.map(() => 0);
  const parts = weights.map((weight, index) => {
    const raw = (paise * weight) / total;
    return { index, whole: Math.floor(raw), rest: raw - Math.floor(raw) };
  });
  let left = paise - parts.reduce((sum, part) => sum + part.whole, 0);
  [...parts]
    .sort((a, b) => b.rest - a.rest || a.index - b.index)
    .forEach((part) => {
      if (left > 0) {
        part.whole += 1;
        left -= 1;
      }
    });
  return parts.map((part) => part.whole);
}

// The owner's part first (when in the split), then each person in order. null when the figures do not fit (shown as a hint, never thrown).
export function splitParts(totalPaise: number, taxPaise: number, mode: "equal" | "amounts", includeMe: boolean, given: number[]): SplitPart[] | { error: string } {
  if (!(totalPaise > 0)) return { error: "The bill has no amount." };
  if (!(taxPaise >= 0) || taxPaise > totalPaise) return { error: "GST must be between 0 and the bill total." };
  if (given.length === 0) return { error: "Add at least one person." };
  const sub = totalPaise - taxPaise;
  const count = given.length + (includeMe ? 1 : 0);
  let bases: number[];
  if (mode === "equal") {
    bases = spread(sub, new Array<number>(count).fill(1));
  } else {
    if (given.some((value) => !(value >= 0))) return { error: "Give every person an amount (0 or more)." };
    const others = given.reduce((sum, value) => sum + value, 0);
    if (others > sub) return { error: "The amounts are more than the bill before GST." };
    if (!includeMe && others !== sub) return { error: "The amounts must add up to the bill before GST when you are not in it." };
    bases = includeMe ? [sub - others, ...given] : given;
  }
  const taxes = mode === "equal" ? spread(taxPaise, new Array<number>(count).fill(1)) : spread(taxPaise, bases);
  return bases.map((base, index) => ({ base, tax: taxes[index] }));
}
