// @type command-menu
// @title Spotlight
// @description Spotlight command palette opened from a search button or ⌘K, with grouped actions.
// @doc https://mantine.dev/x/spotlight/
import { Button, Kbd } from "@mantine/core";
import { Spotlight, type SpotlightActionGroupData, spotlight } from "@mantine/spotlight";
import { Calculator, Calendar, CreditCard, Search, Settings, Smile, User } from "lucide-react";

const actions: SpotlightActionGroupData[] = [
  {
    group: "Suggestions",
    actions: [
      { id: "calendar", label: "Calendar", leftSection: <Calendar size={16} /> },
      { id: "emoji", label: "Search emoji", leftSection: <Smile size={16} /> },
      { id: "calculator", label: "Calculator", leftSection: <Calculator size={16} /> },
    ],
  },
  {
    group: "Settings",
    actions: [
      {
        id: "profile",
        label: "Profile",
        leftSection: <User size={16} />,
        rightSection: <Kbd>⌘P</Kbd>,
      },
      {
        id: "billing",
        label: "Billing",
        leftSection: <CreditCard size={16} />,
        rightSection: <Kbd>⌘B</Kbd>,
      },
      {
        id: "settings",
        label: "Settings",
        leftSection: <Settings size={16} />,
        rightSection: <Kbd>⌘S</Kbd>,
      },
    ],
  },
];

export default function Demo() {
  return (
    <>
      <Button
        variant="default"
        leftSection={<Search size={16} />}
        rightSection={<Kbd size="xs">⌘K</Kbd>}
        onClick={spotlight.open}
      >
        Search…
      </Button>
      <Spotlight
        actions={actions}
        shortcut="mod + K"
        yOffset={48}
        // The list defaults to 100vh - 15rem, which scrolls in a short preview frame.
        styles={{ actionsList: { maxHeight: "none" } }}
        nothingFound="No results found."
        searchProps={{
          leftSection: <Search size={18} />,
          placeholder: "Type a command or search…",
        }}
      />
    </>
  );
}
