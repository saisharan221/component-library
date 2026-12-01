// @type combobox
// @title Combobox
// @description Combobox filtering a list of people as you type.
// @doc https://headlessui.com/react/combobox

import {
  Combobox,
  ComboboxButton,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from "@headlessui/react";
import { useState } from "react";

const people = [
  { id: 1, name: "Tom Cook" },
  { id: 2, name: "Wade Cooper" },
  { id: 3, name: "Tanya Fox" },
  { id: 4, name: "Arlene Mccoy" },
  { id: 5, name: "Devon Webb" },
];

export default function Example() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<(typeof people)[number] | null>(people[1]);
  const filtered =
    query === ""
      ? people
      : people.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="w-60">
      <Combobox value={selected} onChange={setSelected} onClose={() => setQuery("")}>
        <div className="relative">
          <ComboboxInput
            className="w-full rounded-lg border border-zinc-300 bg-white py-1.5 pr-8 pl-3 text-sm/6 text-zinc-900 focus:outline-2 focus:outline-blue-500 dark:border-white/10 dark:bg-white/5 dark:text-white"
            displayValue={(p: (typeof people)[number] | null) => p?.name ?? ""}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ComboboxButton className="absolute inset-y-0 right-0 px-2.5 text-zinc-500 dark:text-white/60">
            ▾
          </ComboboxButton>
        </div>
        <ComboboxOptions
          anchor="bottom"
          transition
          className="w-(--input-width) rounded-xl border border-zinc-200 bg-white p-1 [--anchor-gap:--spacing(1)] empty:invisible dark:border-white/5 dark:bg-zinc-900"
        >
          {filtered.map((person) => (
            <ComboboxOption
              key={person.id}
              value={person}
              className="group flex cursor-default items-center gap-2 rounded-lg px-3 py-1.5 select-none data-focus:bg-zinc-100 dark:data-focus:bg-white/10"
            >
              <span className="invisible text-blue-600 group-data-selected:visible">✓</span>
              <span className="text-sm/6 text-zinc-900 dark:text-white">{person.name}</span>
            </ComboboxOption>
          ))}
        </ComboboxOptions>
      </Combobox>
    </div>
  );
}
