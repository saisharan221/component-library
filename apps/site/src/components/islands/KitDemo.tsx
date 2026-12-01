import { useState } from "react";
import { SegmentedControl } from "./SegmentedControl";
import { toast } from "@/lib/store";
import { button } from "@/lib/styles";

export default function KitDemo() {
  const [view, setView] = useState<"desktop" | "phone">("desktop");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentedControl label="Viewport" value={view} onChange={setView} options={[{ value: "desktop", label: "Desktop", icon: "desktop" }, { value: "phone", label: "Phone", icon: "phone" }]} />
      <button type="button" className={button("secondary")} onClick={() => toast("Saved to shortlist", "ok")}>Show toast</button>
    </div>
  );
}
