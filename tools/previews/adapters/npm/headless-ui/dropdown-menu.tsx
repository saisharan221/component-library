// @type dropdown-menu
// @title Menu
// @description Menu (dropdown) anchored below its button, with a heading, icons, shortcuts and separators.
// @doc https://headlessui.com/react/menu
import {
  Menu,
  MenuButton,
  MenuHeading,
  MenuItem,
  MenuItems,
  MenuSection,
  MenuSeparator,
} from "@headlessui/react";
import { ChevronDown, CreditCard, LogOut, Settings, User, UserPlus } from "lucide-react";

const account = [
  { label: "Profile", icon: User, keys: "⌘P" },
  { label: "Billing", icon: CreditCard, keys: "⌘B" },
  { label: "Settings", icon: Settings, keys: "⌘S" },
];
const row =
  "group flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-sm/6 data-focus:bg-zinc-100 dark:data-focus:bg-white/10";
const item = `${row} text-zinc-900 dark:text-white`;
const separator = "my-1 h-px bg-zinc-200 dark:bg-white/10";

export default function Example() {
  return (
    <Menu>
      <MenuButton className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm/6 font-semibold text-zinc-900 shadow-sm focus:outline-none data-focus:outline-2 data-focus:outline-blue-500 data-hover:bg-zinc-50 data-open:bg-zinc-50 dark:border-white/10 dark:bg-white/5 dark:text-white dark:data-hover:bg-white/10 dark:data-open:bg-white/10">
        Account
        <ChevronDown className="size-4 text-zinc-500 dark:text-white/60" />
      </MenuButton>
      <MenuItems
        anchor="bottom"
        transition
        className="w-56 origin-top rounded-xl border border-zinc-200 bg-white p-1 shadow-lg transition duration-100 ease-out [--anchor-gap:--spacing(1)] focus:outline-none data-closed:scale-95 data-closed:opacity-0 dark:border-white/5 dark:bg-zinc-900"
      >
        <MenuSection>
          <MenuHeading className="px-3 py-1 text-xs font-medium text-zinc-500 dark:text-white/50">
            My account
          </MenuHeading>
          {account.map(({ label, icon: Icon, keys }) => (
            <MenuItem key={label}>
              <button type="button" className={item}>
                <Icon className="size-4 text-zinc-500 dark:text-white/50" />
                {label}
                <kbd className="ml-auto font-sans text-xs text-zinc-400 group-data-focus:inline dark:text-white/50">
                  {keys}
                </kbd>
              </button>
            </MenuItem>
          ))}
        </MenuSection>
        <MenuSeparator className={separator} />
        <MenuItem>
          <button type="button" className={item}>
            <UserPlus className="size-4 text-zinc-500 dark:text-white/50" />
            Invite users
          </button>
        </MenuItem>
        <MenuSeparator className={separator} />
        <MenuItem>
          <button type="button" className={`${row} text-red-600 dark:text-red-400`}>
            <LogOut className="size-4" />
            Log out
            <kbd className="ml-auto font-sans text-xs text-zinc-400 dark:text-white/50">⇧⌘Q</kbd>
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}
