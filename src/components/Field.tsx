"use client";

import { useState, type ClipboardEvent, type ReactNode } from "react";

import styles from "./Field.module.css";
import { EyeIcon, EyeOffIcon } from "./icons";

interface FieldProps {
  id: string;
  label: ReactNode;
  type: "email" | "password" | "text";
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  inputMode?: "email" | "text" | "numeric";
  // Longest text the box accepts (for fixed-length values such as a PAN).
  maxLength?: number;
  placeholder?: string;
  // Selects the whole text when the box is focused, so a saved (masked) value is replaced by typing.
  selectOnFocus?: boolean;
  icon: ReactNode;
  autoFocus?: boolean;
  // Small text under the input, for a rule the user should know before typing.
  help?: string;
  // Called with the pasted text before it is typed into the box.
  onPaste?: (event: ClipboardEvent<HTMLInputElement>) => void;
}

// One labelled input with a leading icon. Every form uses this, so inputs look and behave the same.
// A password field gets the show / hide button here, so no screen builds its own.
export default function Field({ id, label, type, value, onChange, autoComplete, inputMode, maxLength, placeholder, selectOnFocus, icon, autoFocus, help, onPaste }: FieldProps) {
  const [revealed, setRevealed] = useState(false);
  const isPassword = type === "password";
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>{label}</label>
      <div className={styles.control}>
        <span className={styles.icon}>{icon}</span>
        <input
          id={id}
          className={styles.input}
          type={isPassword && revealed ? "text" : type}
          inputMode={inputMode}
          maxLength={maxLength}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required
          onPaste={onPaste}
          onFocus={selectOnFocus ? (event) => event.target.select() : undefined}
          aria-describedby={help ? `${id}-help` : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        {isPassword ? (
          <span className={styles.trailing}>
            <button
              className={styles.reveal}
              type="button"
              onClick={() => setRevealed((shown) => !shown)}
              aria-label={revealed ? "Hide password" : "Show password"}
              aria-pressed={revealed}
            >
              {revealed ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </span>
        ) : null}
      </div>
      {help ? <p id={`${id}-help`} className={styles.help}>{help}</p> : null}
    </div>
  );
}
