import type { ReactNode } from "react";

import cardStyles from "./ConnectionCard.module.css";
import shared from "./ConnectionShared.module.css";
import { UnplugIcon } from "./icons";

// The footer buttons of a broker card: Disconnect asks first (Keep / Yes, remove); other buttons show while not asking.
export default function DisconnectControls({ confirming, onAsk, onKeep, onRemove, removing, canRemove, disabled, children }: {
  confirming: boolean;
  onAsk: () => void;
  onKeep: () => void;
  onRemove: () => void;
  removing: boolean;
  canRemove: boolean;
  disabled: boolean;
  children?: ReactNode;
}) {
  if (confirming) {
    return (
      <>
        <button type="button" className={cardStyles.secondary} onClick={onKeep} disabled={disabled}>Keep</button>
        <button type="button" className={shared.danger} onClick={onRemove} disabled={disabled}><UnplugIcon /> {removing ? "Removing…" : "Yes, remove"}</button>
      </>
    );
  }
  return (
    <>
      {canRemove ? <button type="button" className={shared.danger} onClick={onAsk} disabled={disabled}><UnplugIcon /> Disconnect</button> : null}
      {children}
    </>
  );
}
