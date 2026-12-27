"use client";

import kit from "./Kit.module.css";

export interface SegOption<T extends string> {
  key: T;
  label: string;
  count?: number;
}

interface SegProps<T extends string> {
  // What the choice is about, read out by a screen reader.
  label: string;
  options: Array<SegOption<T>>;
  value: T;
  onChange: (key: T) => void;
  // seg: two to four views of one card. pills: a row of filters that may scroll sideways on a phone.
  look?: "seg" | "pills";
}

// One choice out of a few, as buttons in a row. Used for views, periods and filters on every screen.
export default function Seg<T extends string>({ label, options, value, onChange, look = "seg" }: SegProps<T>) {
  const pills = look === "pills";
  return (
    <div className={pills ? kit.pills : kit.seg} role="group" aria-label={label} data-scroll={pills ? "true" : undefined}>
      {options.map((option) => (
        <button key={option.key} type="button" className={pills ? kit.pill : kit.segItem} aria-pressed={option.key === value} onClick={() => onChange(option.key)}>
          {option.label}
          {option.count !== undefined ? <span className={kit.pillCount}>{option.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
