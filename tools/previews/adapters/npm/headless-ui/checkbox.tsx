// @type checkbox
// @title Checkbox
// @description Checkbox with a label.
// @doc https://headlessui.com/react/checkbox

import { Checkbox, Field, Label } from "@headlessui/react";
import { useState } from "react";

export default function Example() {
  const [enabled, setEnabled] = useState(true);
  return (
    <Field className="flex items-center gap-2">
      <Checkbox
        checked={enabled}
        onChange={setEnabled}
        className="group size-6 rounded-md bg-zinc-200 p-1 ring-1 ring-zinc-300 ring-inset focus:outline-none data-checked:bg-zinc-900 dark:bg-white/10 dark:ring-white/15 dark:data-checked:bg-white"
      >
        {/* biome-ignore lint/a11y/noSvgWithoutTitle: decorative check mark inside a labelled checkbox */}
        <svg
          className="hidden size-4 fill-white group-data-checked:block dark:fill-black"
          viewBox="0 0 14 14"
          fill="none"
        >
          <path
            d="M3 8L6 11L11 3.5"
            strokeWidth={2}
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-white dark:stroke-black"
          />
        </svg>
      </Checkbox>
      <Label className="text-sm">Enable beta features</Label>
    </Field>
  );
}
