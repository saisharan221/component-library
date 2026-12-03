// @type chart
// @title Column chart
// @description Grouped Column chart from Ant Design Charts (@ant-design/plots): monthly visitors by device.
// @doc https://ant-design-charts.antgroup.com/en/examples/statistics/column
import { Column } from "@ant-design/plots";
import { Card } from "antd";

const visitors = [
  ["Jan", 186, 80],
  ["Feb", 305, 200],
  ["Mar", 237, 120],
  ["Apr", 73, 190],
  ["May", 209, 130],
  ["Jun", 214, 140],
] as const;
const data = visitors.flatMap(([month, desktop, mobile]) => [
  { month, device: "Desktop", visitors: desktop },
  { month, device: "Mobile", visitors: mobile },
]);
const dark = document.documentElement.classList.contains("dark");

export default function DemoColumn() {
  return (
    <Card title="Visitors" extra="January to June 2026" style={{ width: "100%", maxWidth: 560 }}>
      <Column
        data={data}
        xField="month"
        yField="visitors"
        colorField="device"
        group
        height={260}
        theme={dark ? "classicDark" : "classic"}
        style={{ radiusTopLeft: 4, radiusTopRight: 4 }}
      />
    </Card>
  );
}
