// @type dropdown-menu
// @title Dropdown
// @description Dropdown with a grouped menu, icons, keyboard hints, dividers and a danger item.
// @doc https://ant.design/components/dropdown
import { Button, Dropdown, type MenuProps, Space } from "antd";
import { ChevronDown, CreditCard, LogOut, Settings, User, UserPlus } from "lucide-react";

const items: MenuProps["items"] = [
  {
    type: "group",
    label: "My account",
    children: [
      { key: "profile", label: "Profile", icon: <User size={14} />, extra: "⌘P" },
      { key: "billing", label: "Billing", icon: <CreditCard size={14} />, extra: "⌘B" },
      { key: "settings", label: "Settings", icon: <Settings size={14} />, extra: "⌘S" },
    ],
  },
  { type: "divider" },
  { key: "invite", label: "Invite users", icon: <UserPlus size={14} /> },
  { type: "divider" },
  { key: "logout", label: "Log out", icon: <LogOut size={14} />, extra: "⇧⌘Q", danger: true },
];

export default function App() {
  return (
    <Dropdown menu={{ items, style: { width: 220 } }} trigger={["click"]}>
      <Button>
        <Space>
          Account
          <ChevronDown size={14} />
        </Space>
      </Button>
    </Dropdown>
  );
}
