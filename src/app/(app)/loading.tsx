import StateMessage from "@/components/StateMessage";

// Shown at once when a menu item is clicked, while the next screen is read from the server.
export default function Loading() {
  return <StateMessage kind="loading" text="Opening…" />;
}
