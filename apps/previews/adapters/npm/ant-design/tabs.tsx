// @type tabs
// @title Tabs
// @description Basic tabs from an items array.
// @doc https://ant.design/components/tabs
import { Tabs } from "antd";

const items = [
  { key: "1", label: "Tab 1", children: "Content of Tab Pane 1" },
  { key: "2", label: "Tab 2", children: "Content of Tab Pane 2" },
  { key: "3", label: "Tab 3", children: "Content of Tab Pane 3" },
];

export default function App() {
  return <Tabs defaultActiveKey="1" items={items} style={{ width: 420 }} />;
}
