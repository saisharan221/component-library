// @type command-menu
// @title Command palette
// @description The docs' command palette: Autocomplete filtering a Menu inside a Modal, opened by a button or ⌘K.
// @doc https://react-spectrum.adobe.com/react-aria/Autocomplete.html
import { Calculator, Calendar, CreditCard, Search, Settings, Smile, User } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Autocomplete,
  Button,
  Dialog,
  DialogTrigger,
  Header,
  Input,
  Keyboard,
  Menu,
  MenuItem,
  MenuSection,
  Modal,
  ModalOverlay,
  SearchField,
  Separator,
  useFilter,
} from "react-aria-components";

const sections = [
  {
    title: "Suggestions",
    items: [
      { label: "Calendar", icon: Calendar },
      { label: "Search emoji", icon: Smile },
      { label: "Calculator", icon: Calculator },
    ],
  },
  {
    title: "Settings",
    items: [
      { label: "Profile", icon: User, keys: "⌘P" },
      { label: "Billing", icon: CreditCard, keys: "⌘B" },
      { label: "Settings", icon: Settings, keys: "⌘S" },
    ],
  },
];

export default function CommandPalette() {
  const [isOpen, setOpen] = useState(false);
  const { contains } = useFilter({ sensitivity: "base" });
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
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setOpen}>
      <Button className="flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-600 shadow-sm outline-none focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
        <Search className="size-4" />
        Search…
        <kbd className="ml-4 rounded border border-zinc-200 px-1.5 font-sans text-xs text-zinc-500 dark:border-zinc-700">
          ⌘K
        </kbd>
      </Button>
      <ModalOverlay
        isDismissable
        className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-[12vh]"
      >
        <Modal className="w-full max-w-lg overflow-hidden rounded-xl border border-zinc-200 bg-white text-zinc-900 shadow-2xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
          <Dialog aria-label="Command palette" className="outline-none">
            <Autocomplete filter={contains}>
              <SearchField
                autoFocus
                aria-label="Search commands"
                className="flex items-center gap-2 border-b border-zinc-200 px-3 dark:border-zinc-700"
              >
                <Search className="size-4 shrink-0 text-zinc-400" />
                <Input
                  placeholder="Type a command or search…"
                  className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-zinc-400 [&::-webkit-search-cancel-button]:hidden"
                />
              </SearchField>
              <Menu
                className="max-h-80 overflow-auto p-1 outline-none"
                renderEmptyState={() => (
                  <p className="py-6 text-center text-sm text-zinc-500">No results found.</p>
                )}
              >
                {sections.map((section, i) => (
                  <MenuSection key={section.title}>
                    {i > 0 && (
                      <Separator className="mx-2 my-1 border-zinc-200 dark:border-zinc-700" />
                    )}
                    <Header className="px-2 py-1.5 text-xs font-medium text-zinc-500">
                      {section.title}
                    </Header>
                    {section.items.map(({ label, icon: Icon, keys }) => (
                      <MenuItem
                        key={label}
                        textValue={label}
                        onAction={() => setOpen(false)}
                        className="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-focused:bg-zinc-100 dark:data-focused:bg-zinc-800"
                      >
                        <Icon className="size-4 text-zinc-500" />
                        <span className="flex-1">{label}</span>
                        {keys && <Keyboard className="text-xs text-zinc-500">{keys}</Keyboard>}
                      </MenuItem>
                    ))}
                  </MenuSection>
                ))}
              </Menu>
            </Autocomplete>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
