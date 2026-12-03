// @type dropdown-menu
// @title Menu
// @description Menu with a label, icons, keyboard hints, dividers and a danger item.
// @doc https://mantine.dev/core/menu/
import { Button, Menu, Text } from "@mantine/core";
import { ChevronDown, CreditCard, LogOut, Settings, User, UserPlus } from "lucide-react";

const hint = (keys: string) => (
  <Text size="xs" c="dimmed">
    {keys}
  </Text>
);

export default function Demo() {
  return (
    <Menu shadow="md" width={220}>
      <Menu.Target>
        <Button variant="default" rightSection={<ChevronDown size={16} />}>
          Account
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>My account</Menu.Label>
        <Menu.Item leftSection={<User size={14} />} rightSection={hint("⌘P")}>
          Profile
        </Menu.Item>
        <Menu.Item leftSection={<CreditCard size={14} />} rightSection={hint("⌘B")}>
          Billing
        </Menu.Item>
        <Menu.Item leftSection={<Settings size={14} />} rightSection={hint("⌘S")}>
          Settings
        </Menu.Item>
        <Menu.Divider />
        <Menu.Item leftSection={<UserPlus size={14} />}>Invite users</Menu.Item>
        <Menu.Divider />
        <Menu.Item color="red" leftSection={<LogOut size={14} />} rightSection={hint("⇧⌘Q")}>
          Log out
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
