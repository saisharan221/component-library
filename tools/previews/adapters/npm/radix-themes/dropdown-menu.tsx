// @type dropdown-menu
// @title Dropdown menu
// @description DropdownMenu with a label, icons, shortcuts, separators and a red log out item.
// @doc https://www.radix-ui.com/themes/docs/components/dropdown-menu
import { Button, DropdownMenu, Flex } from "@radix-ui/themes";
import { CreditCard, LogOut, Settings, User, UserPlus } from "lucide-react";

export default function Demo() {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        <Button variant="soft">
          Account
          <DropdownMenu.TriggerIcon />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Content style={{ minWidth: 220 }}>
        <DropdownMenu.Label>My account</DropdownMenu.Label>
        <DropdownMenu.Item shortcut="⌘ P">
          <Flex align="center" gap="2">
            <User size={14} /> Profile
          </Flex>
        </DropdownMenu.Item>
        <DropdownMenu.Item shortcut="⌘ B">
          <Flex align="center" gap="2">
            <CreditCard size={14} /> Billing
          </Flex>
        </DropdownMenu.Item>
        <DropdownMenu.Item shortcut="⌘ S">
          <Flex align="center" gap="2">
            <Settings size={14} /> Settings
          </Flex>
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item>
          <Flex align="center" gap="2">
            <UserPlus size={14} /> Invite users
          </Flex>
        </DropdownMenu.Item>
        <DropdownMenu.Separator />
        <DropdownMenu.Item shortcut="⇧ ⌘ Q" color="red">
          <Flex align="center" gap="2">
            <LogOut size={14} /> Log out
          </Flex>
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}
