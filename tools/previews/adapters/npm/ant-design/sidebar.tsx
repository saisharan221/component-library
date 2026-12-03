// @type sidebar
// @title Layout with sider
// @description Layout.Sider with an inline Menu: workspace header, five pages and settings.
// @doc https://ant.design/components/layout#layout-demo-side
import { Avatar, Flex, Layout, Menu, type MenuProps, Typography, theme } from "antd";
import {
  Calendar,
  ChartColumn,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Settings,
} from "lucide-react";
import { useState } from "react";

const items: MenuProps["items"] = [
  {
    type: "group",
    label: "Platform",
    children: [
      { key: "Dashboard", label: "Dashboard", icon: <LayoutDashboard size={16} /> },
      { key: "Projects", label: "Projects", icon: <FolderKanban size={16} /> },
      { key: "Tasks", label: "Tasks", icon: <ListTodo size={16} /> },
      { key: "Calendar", label: "Calendar", icon: <Calendar size={16} /> },
      { key: "Reports", label: "Reports", icon: <ChartColumn size={16} /> },
    ],
  },
];

export default function App() {
  const [active, setActive] = useState("Dashboard");
  const { token } = theme.useToken();
  const menu = (menuItems: MenuProps["items"]) => (
    <Menu
      mode="inline"
      selectedKeys={[active]}
      items={menuItems}
      onClick={({ key }) => setActive(key)}
      style={{ borderInlineEnd: 0 }}
    />
  );
  return (
    <Layout
      style={{
        width: "100%",
        maxWidth: 720,
        height: 420,
        border: `1px solid ${token.colorBorderSecondary}`,
        borderRadius: token.borderRadiusLG,
        overflow: "hidden",
      }}
    >
      <Layout.Sider
        width={220}
        theme="light"
        style={{ borderInlineEnd: `1px solid ${token.colorBorderSecondary}` }}
      >
        <Flex vertical style={{ height: "100%" }}>
          <Flex align="center" gap={12} style={{ padding: "16px 20px 12px" }}>
            <Avatar shape="square" style={{ background: token.colorPrimary }}>
              A
            </Avatar>
            <div>
              <Typography.Text strong style={{ display: "block" }}>
                Acme Inc
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Enterprise
              </Typography.Text>
            </div>
          </Flex>
          <div style={{ flex: 1 }}>{menu(items)}</div>
          {menu([{ key: "Settings", label: "Settings", icon: <Settings size={16} /> }])}
        </Flex>
      </Layout.Sider>
      <Layout.Content style={{ padding: 24, minWidth: 0, background: token.colorBgContainer }}>
        <Typography.Title level={4} ellipsis style={{ marginTop: 0 }}>
          {active}
        </Typography.Title>
        <Typography.Text type="secondary">
          Welcome back. Here is what is happening across your projects.
        </Typography.Text>
      </Layout.Content>
    </Layout>
  );
}
