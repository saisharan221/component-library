// @type tabs
// @title Tabs
// @description Default tabs with three panels.
// @doc https://mantine.dev/core/tabs/
import { Tabs } from "@mantine/core";

export default function Demo() {
  return (
    <Tabs defaultValue="gallery" w={420}>
      <Tabs.List>
        <Tabs.Tab value="gallery">Gallery</Tabs.Tab>
        <Tabs.Tab value="messages">Messages</Tabs.Tab>
        <Tabs.Tab value="settings">Settings</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="gallery" pt="md">
        Gallery tab content
      </Tabs.Panel>
      <Tabs.Panel value="messages" pt="md">
        Messages tab content
      </Tabs.Panel>
      <Tabs.Panel value="settings" pt="md">
        Settings tab content
      </Tabs.Panel>
    </Tabs>
  );
}
