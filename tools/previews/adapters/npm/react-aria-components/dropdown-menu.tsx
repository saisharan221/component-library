// @type dropdown-menu
// @title Menu
// @description MenuTrigger with a Menu in a Popover: a section header, icons, keyboard hints and separators.
// @doc https://react-spectrum.adobe.com/react-aria/Menu.html
import { ChevronDown, CreditCard, LogOut, Settings, User, UserPlus } from "lucide-react";
import {
  Button,
  Header,
  Keyboard,
  Menu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Separator,
} from "react-aria-components";

const item =
  "flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-focused:bg-zinc-100 dark:data-focused:bg-zinc-800";
const separator = "mx-1 my-1 border-zinc-200 dark:border-zinc-700";

export default function Example() {
  return (
    <MenuTrigger>
      <Button className="flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900 shadow-sm outline-none focus-visible:outline-2 focus-visible:outline-blue-600 data-pressed:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:data-pressed:bg-zinc-800">
        Account
        <ChevronDown className="size-4" />
      </Button>
      <Popover className="w-56 rounded-lg border border-zinc-200 bg-white p-1 text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <Menu className="outline-none">
          <MenuSection>
            <Header className="px-2 py-1.5 text-xs font-medium text-zinc-500">My account</Header>
            <MenuItem className={item} textValue="Profile">
              <User className="size-4 text-zinc-500" />
              <span className="flex-1">Profile</span>
              <Keyboard className="text-xs text-zinc-500">⌘P</Keyboard>
            </MenuItem>
            <MenuItem className={item} textValue="Billing">
              <CreditCard className="size-4 text-zinc-500" />
              <span className="flex-1">Billing</span>
              <Keyboard className="text-xs text-zinc-500">⌘B</Keyboard>
            </MenuItem>
            <MenuItem className={item} textValue="Settings">
              <Settings className="size-4 text-zinc-500" />
              <span className="flex-1">Settings</span>
              <Keyboard className="text-xs text-zinc-500">⌘S</Keyboard>
            </MenuItem>
          </MenuSection>
          <Separator className={separator} />
          <MenuItem className={item} textValue="Invite users">
            <UserPlus className="size-4 text-zinc-500" />
            Invite users
          </MenuItem>
          <Separator className={separator} />
          <MenuItem className={`${item} text-red-600 dark:text-red-400`} textValue="Log out">
            <LogOut className="size-4" />
            <span className="flex-1">Log out</span>
            <Keyboard className="text-xs text-zinc-500">⇧⌘Q</Keyboard>
          </MenuItem>
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
