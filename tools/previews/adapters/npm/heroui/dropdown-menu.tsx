// @type dropdown-menu
// @title Dropdown
// @description Dropdown with a section header, icons, keyboard shortcuts, a separator and a danger item.
// @doc https://heroui.com/docs/react/components/dropdown
import { Button, Dropdown, Header, Kbd, Label, Separator } from "@heroui/react";
import { ChevronDown, CreditCard, LogOut, Settings, User, UserPlus } from "lucide-react";

const account = [
  { id: "profile", label: "Profile", icon: User, key: "P" },
  { id: "billing", label: "Billing", icon: CreditCard, key: "B" },
  { id: "settings", label: "Settings", icon: Settings, key: "S" },
];

export default function WithSections() {
  return (
    <Dropdown>
      <Button variant="secondary">
        Account
        <ChevronDown className="size-4" />
      </Button>
      <Dropdown.Popover className="min-w-56">
        <Dropdown.Menu>
          <Dropdown.Section>
            <Header>My account</Header>
            {account.map(({ id, label, icon: Icon, key }) => (
              <Dropdown.Item key={id} id={id} textValue={label}>
                <Icon className="size-4 shrink-0 text-muted" />
                <Label>{label}</Label>
                <Kbd className="ms-auto" slot="keyboard" variant="light">
                  <Kbd.Abbr keyValue="command" />
                  <Kbd.Content>{key}</Kbd.Content>
                </Kbd>
              </Dropdown.Item>
            ))}
          </Dropdown.Section>
          <Separator />
          <Dropdown.Item id="invite" textValue="Invite users">
            <UserPlus className="size-4 shrink-0 text-muted" />
            <Label>Invite users</Label>
          </Dropdown.Item>
          <Separator />
          <Dropdown.Item id="logout" textValue="Log out" variant="danger">
            <LogOut className="size-4 shrink-0 text-danger" />
            <Label>Log out</Label>
            <Kbd className="ms-auto" slot="keyboard" variant="light">
              <Kbd.Abbr keyValue="shift" />
              <Kbd.Abbr keyValue="command" />
              <Kbd.Content>Q</Kbd.Content>
            </Kbd>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}
