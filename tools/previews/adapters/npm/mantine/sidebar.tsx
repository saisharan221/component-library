// @type sidebar
// @title App shell navigation
// @description AppShell in static mode with a NavLink navbar: workspace header, five pages and settings.
// @doc https://mantine.dev/core/app-shell/
import { AppShell, Group, NavLink, Stack, Text, ThemeIcon, Title } from "@mantine/core";
import {
  Calendar,
  ChartColumn,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Settings,
} from "lucide-react";
import { useState } from "react";

const pages = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Projects", icon: FolderKanban },
  { label: "Tasks", icon: ListTodo },
  { label: "Calendar", icon: Calendar },
  { label: "Reports", icon: ChartColumn },
];

export default function Demo() {
  const [active, setActive] = useState("Dashboard");
  return (
    <AppShell
      mode="static"
      navbar={{ width: 220, breakpoint: 0 }}
      padding="lg"
      withBorder
      style={{
        width: "100%",
        maxWidth: 720,
        height: 420,
        border: "1px solid var(--mantine-color-default-border)",
        borderRadius: "var(--mantine-radius-md)",
        overflow: "hidden",
      }}
    >
      <AppShell.Navbar p="xs">
        <AppShell.Section>
          <Group gap="sm" p="xs" mb="xs" wrap="nowrap">
            <ThemeIcon size={32} radius="md">
              A
            </ThemeIcon>
            <div>
              <Text size="sm" fw={600}>
                Acme Inc
              </Text>
              <Text size="xs" c="dimmed">
                Enterprise
              </Text>
            </div>
          </Group>
        </AppShell.Section>
        <AppShell.Section grow>
          <Text size="xs" fw={500} c="dimmed" px="sm" py={6}>
            Platform
          </Text>
          {pages.map(({ label, icon: Icon }) => (
            <NavLink
              key={label}
              href="#"
              label={label}
              leftSection={<Icon size={16} />}
              active={active === label}
              onClick={(event) => {
                event.preventDefault();
                setActive(label);
              }}
            />
          ))}
        </AppShell.Section>
        <AppShell.Section>
          <NavLink
            href="#"
            label="Settings"
            leftSection={<Settings size={16} />}
            active={active === "Settings"}
            onClick={(event) => {
              event.preventDefault();
              setActive("Settings");
            }}
          />
        </AppShell.Section>
      </AppShell.Navbar>
      <AppShell.Main>
        <Stack gap={4}>
          <Title order={3} lineClamp={1}>
            {active}
          </Title>
          <Text size="sm" c="dimmed">
            Welcome back. Here is what is happening across your projects.
          </Text>
        </Stack>
      </AppShell.Main>
    </AppShell>
  );
}
