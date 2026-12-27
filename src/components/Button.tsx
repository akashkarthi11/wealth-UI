import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import kit from "./Kit.module.css";

export type ButtonLook = "plain" | "primary" | "quiet" | "danger";

const LOOK: Record<ButtonLook, string> = { plain: kit.btn, primary: kit.primary, quiet: kit.quiet, danger: kit.danger };

interface Shape {
  // primary: the one main action of a screen or form. danger: it removes or stops something.
  look?: ButtonLook;
  small?: boolean;
  wide?: boolean;
}

const classOf = ({ look = "plain", small, wide }: Shape, extra?: string): string =>
  [LOOK[look], small ? kit.small : "", wide ? kit.wide : "", extra ?? ""].filter(Boolean).join(" ");

// Every button of the app. The look is chosen by what the button does, not by the screen it is on.
export default function Button({ look, small, wide, type = "button", className, ...rest }: Shape & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={classOf({ look, small, wide }, className)} {...rest} />;
}

// The same look on a link that opens another screen.
export function LinkButton({ href, look, small, wide, newTab, children }: Shape & { href: string; newTab?: boolean; children: ReactNode }) {
  return <Link href={href} className={classOf({ look, small, wide })} target={newTab ? "_blank" : undefined} rel={newTab ? "noopener noreferrer" : undefined}>{children}</Link>;
}
