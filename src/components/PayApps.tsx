"use client";

import { useEffect, useState } from "react";

import { type PayRequest, payApps } from "@/lib/upi";

import styles from "./PayApps.module.css";

// A button per well-known UPI app under the generic "Pay with UPI app" button, for phones that show no chooser. Each opens that app with the same details.
export default function PayApps({ request, onOpen }: { request: PayRequest; onOpen?: () => void }) {
  const [android, setAndroid] = useState(false);
  useEffect(() => setAndroid(/android/i.test(navigator.userAgent)), []);
  return (
    <div className={styles.box}>
      <p className={styles.lead}>Or open a specific app</p>
      <div className={styles.row}>
        {payApps(request, android).map((app) => (
          <a key={app.name} className={styles.app} href={app.href} onClick={onOpen}>{app.name}</a>
        ))}
      </div>
    </div>
  );
}
