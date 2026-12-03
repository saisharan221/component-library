// @type dropdown-menu
// @title Menu
// @description Menu with an item group, icons, command hints, separators and a danger item.
// @doc https://chakra-ui.com/docs/components/menu
import { Button, Menu, Portal } from "@chakra-ui/react";
import { ChevronDown, CreditCard, LogOut, Settings, User, UserPlus } from "lucide-react";

export default function MenuDemo() {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Button variant="outline" size="sm">
          Account <ChevronDown />
        </Button>
      </Menu.Trigger>
      <Portal>
        <Menu.Positioner>
          <Menu.Content minW="14rem">
            <Menu.ItemGroup>
              <Menu.ItemGroupLabel>My account</Menu.ItemGroupLabel>
              <Menu.Item value="profile">
                <User size={14} /> Profile <Menu.ItemCommand>⌘P</Menu.ItemCommand>
              </Menu.Item>
              <Menu.Item value="billing">
                <CreditCard size={14} /> Billing <Menu.ItemCommand>⌘B</Menu.ItemCommand>
              </Menu.Item>
              <Menu.Item value="settings">
                <Settings size={14} /> Settings <Menu.ItemCommand>⌘S</Menu.ItemCommand>
              </Menu.Item>
            </Menu.ItemGroup>
            <Menu.Separator />
            <Menu.Item value="invite">
              <UserPlus size={14} /> Invite users
            </Menu.Item>
            <Menu.Separator />
            <Menu.Item
              value="logout"
              color="fg.error"
              _hover={{ bg: "bg.error", color: "fg.error" }}
            >
              <LogOut size={14} /> Log out <Menu.ItemCommand>⇧⌘Q</Menu.ItemCommand>
            </Menu.Item>
          </Menu.Content>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  );
}
