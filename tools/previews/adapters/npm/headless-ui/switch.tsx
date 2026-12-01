// @type switch
// @title Switch
// @description Switch with a sliding knob.
// @doc https://headlessui.com/react/switch

import { Switch } from "@headlessui/react";
import { useState } from "react";

export default function Example() {
  const [enabled, setEnabled] = useState(true);
  return (
    <Switch
      checked={enabled}
      onChange={setEnabled}
      className="group relative flex h-7 w-14 cursor-pointer rounded-full bg-zinc-200 p-1 ease-in-out focus:outline-none data-checked:bg-zinc-900 dark:bg-white/10 dark:data-checked:bg-white/40"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none inline-block size-5 translate-x-0 rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out group-data-checked:translate-x-7"
      />
    </Switch>
  );
}
