// @type command-menu
// @title Command palette
// @description Combobox inside a Dialog, the pattern Tailwind's command palettes are built on; opens from a button or ⌘K.
// @doc https://headlessui.com/react/combobox
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  Dialog,
  DialogBackdrop,
  DialogPanel,
} from "@headlessui/react";
import { Calculator, Calendar, CreditCard, Search, Settings, Smile, User } from "lucide-react";
import { useEffect, useState } from "react";

const commands = [
  { group: "Suggestions", label: "Calendar", icon: Calendar },
  { group: "Suggestions", label: "Search emoji", icon: Smile },
  { group: "Suggestions", label: "Calculator", icon: Calculator },
  { group: "Settings", label: "Profile", icon: User, keys: "⌘P" },
  { group: "Settings", label: "Billing", icon: CreditCard, keys: "⌘B" },
  { group: "Settings", label: "Settings", icon: Settings, keys: "⌘S" },
];
type Command = (typeof commands)[number];

export default function Example() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  const filtered = commands.filter((c) => c.label.toLowerCase().includes(query.toLowerCase()));
  const groups = [...new Set(filtered.map((c) => c.group))];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm/6 text-zinc-600 shadow-sm focus:outline-none focus-visible:outline-2 focus-visible:outline-blue-500 dark:border-white/10 dark:bg-white/5 dark:text-white/70"
      >
        <Search className="size-4" />
        Search…
        <kbd className="ml-4 rounded border border-zinc-200 px-1.5 font-sans text-xs text-zinc-500 dark:border-white/10 dark:text-white/50">
          ⌘K
        </kbd>
      </button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setQuery("");
        }}
        className="relative z-50"
      >
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-zinc-900/40 transition-opacity data-closed:opacity-0 data-enter:duration-200 data-leave:duration-150"
        />
        <div className="fixed inset-0 overflow-y-auto p-4 pt-[12vh]">
          <DialogPanel
            transition
            className="mx-auto max-w-lg overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl transition data-closed:scale-95 data-closed:opacity-0 data-enter:duration-200 data-leave:duration-150 dark:border-white/10 dark:bg-zinc-900"
          >
            <Combobox<Command | null>
              onChange={(command) => {
                if (command) setOpen(false);
              }}
            >
              <div className="flex items-center gap-2 border-b border-zinc-200 px-3 dark:border-white/10">
                <Search className="size-4 shrink-0 text-zinc-400" />
                <ComboboxInput
                  autoFocus
                  placeholder="Type a command or search…"
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full bg-transparent py-3 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-white"
                />
              </div>
              {filtered.length > 0 ? (
                <ComboboxOptions static className="max-h-80 overflow-y-auto p-1">
                  {groups.map((group) => (
                    <div key={group}>
                      <p className="px-2 pt-2 pb-1 text-xs font-medium text-zinc-500 dark:text-white/50">
                        {group}
                      </p>
                      {filtered
                        .filter((c) => c.group === group)
                        .map((command) => (
                          <ComboboxOption
                            key={command.label}
                            value={command}
                            className="flex cursor-default items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-zinc-900 select-none data-focus:bg-zinc-100 dark:text-white dark:data-focus:bg-white/10"
                          >
                            <command.icon className="size-4 text-zinc-500 dark:text-white/50" />
                            <span className="flex-1">{command.label}</span>
                            {command.keys && (
                              <kbd className="font-sans text-xs text-zinc-400 dark:text-white/50">
                                {command.keys}
                              </kbd>
                            )}
                          </ComboboxOption>
                        ))}
                    </div>
                  ))}
                </ComboboxOptions>
              ) : (
                <p className="py-6 text-center text-sm text-zinc-500">No results found.</p>
              )}
            </Combobox>
          </DialogPanel>
        </div>
      </Dialog>
    </>
  );
}
