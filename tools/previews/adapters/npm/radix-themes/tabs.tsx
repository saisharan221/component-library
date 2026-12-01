// @type tabs
// @title Tabs
// @description Tabs with account, documents and settings panels.
// @doc https://www.radix-ui.com/themes/docs/components/tabs
import { Box, Tabs, Text } from "@radix-ui/themes";

export default function Demo() {
  return (
    <Tabs.Root defaultValue="account" style={{ width: 420 }}>
      <Tabs.List>
        <Tabs.Trigger value="account">Account</Tabs.Trigger>
        <Tabs.Trigger value="documents">Documents</Tabs.Trigger>
        <Tabs.Trigger value="settings">Settings</Tabs.Trigger>
      </Tabs.List>
      <Box pt="3">
        <Tabs.Content value="account">
          <Text size="2">Make changes to your account.</Text>
        </Tabs.Content>
        <Tabs.Content value="documents">
          <Text size="2">Access and update your documents.</Text>
        </Tabs.Content>
        <Tabs.Content value="settings">
          <Text size="2">Edit your profile or update contact information.</Text>
        </Tabs.Content>
      </Box>
    </Tabs.Root>
  );
}
