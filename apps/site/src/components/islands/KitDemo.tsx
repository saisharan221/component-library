import { useState } from "react";
import { toast } from "@/lib/store";
import { button, buttonRow, iconButton, toggle } from "@/lib/styles";
import { Icon } from "./Icon";

/** Live toggles for the kit page: a two-state toggle (instead of a segmented control) and a toast. */
export default function KitDemo() {
  const [phone, setPhone] = useState(false);
  const [dark, setDark] = useState(false);
  return (
    <div className={buttonRow}>
      <button type="button" className={toggle(phone)} aria-pressed={phone} onClick={() => setPhone(!phone)} data-tip="Preview at 390px">
        <Icon name="phone" size={15} />
        Phone
      </button>
      <button type="button" className={iconButton(dark ? "primary" : "secondary", "md")} aria-pressed={dark} aria-label="Dark preview" data-tip="Dark preview" onClick={() => setDark(!dark)}>
        <Icon name="moon" size={16} />
      </button>
      <button type="button" className={button("secondary")} onClick={() => toast("Saved to shortlist", "ok")}>Show toast</button>
    </div>
  );
}
