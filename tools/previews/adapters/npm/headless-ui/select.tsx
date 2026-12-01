// @type select
// @title Listbox
// @description Listbox (custom select) with a check on the selected person.
// @doc https://headlessui.com/react/listbox

import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/react";
import { useState } from "react";

const people = [
  { id: 1, name: "Tom Cook" },
  { id: 2, name: "Wade Cooper" },
  { id: 3, name: "Tanya Fox" },
  { id: 4, name: "Arlene Mccoy" },
  { id: 5, name: "Devon Webb" },
];

export default function Example() {
  const [selected, setSelected] = useState(people[1]);
  return (
    <div className="w-60">
      <Listbox value={selected} onChange={setSelected}>
        <ListboxButton className="relative block w-full rounded-lg border border-zinc-300 bg-white py-1.5 pr-8 pl-3 text-left text-sm/6 text-zinc-900 focus:outline-2 focus:outline-blue-500 dark:border-white/10 dark:bg-white/5 dark:text-white">
          {selected.name}
          <span className="pointer-events-none absolute top-1.5 right-2.5 text-zinc-500 dark:text-white/60">
            ▾
          </span>
        </ListboxButton>
        <ListboxOptions
          anchor="bottom"
          transition
          className="w-(--button-width) rounded-xl border border-zinc-200 bg-white p-1 [--anchor-gap:--spacing(1)] focus:outline-none dark:border-white/5 dark:bg-zinc-900"
        >
          {people.map((person) => (
            <ListboxOption
              key={person.id}
              value={person}
              className="group flex cursor-default items-center gap-2 rounded-lg px-3 py-1.5 select-none data-focus:bg-zinc-100 dark:data-focus:bg-white/10"
            >
              <span className="invisible text-blue-600 group-data-selected:visible">✓</span>
              <span className="text-sm/6 text-zinc-900 dark:text-white">{person.name}</span>
            </ListboxOption>
          ))}
        </ListboxOptions>
      </Listbox>
    </div>
  );
}
