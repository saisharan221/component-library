// @type chart
// @title Bar chart
// @description Chart.Root with useChart from @chakra-ui/charts over a Recharts BarChart: visitors by device.
// @doc https://chakra-ui.com/docs/charts/bar-chart
import { Chart, useChart } from "@chakra-ui/charts";
import { Card } from "@chakra-ui/react";
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";

export default function BarChartBasic() {
  const chart = useChart({
    data: [
      { month: "Jan", desktop: 186, mobile: 80 },
      { month: "Feb", desktop: 305, mobile: 200 },
      { month: "Mar", desktop: 237, mobile: 120 },
      { month: "Apr", desktop: 73, mobile: 190 },
      { month: "May", desktop: 209, mobile: 130 },
      { month: "Jun", desktop: 214, mobile: 140 },
    ],
    series: [
      { name: "desktop", label: "Desktop", color: "blue.solid" },
      { name: "mobile", label: "Mobile", color: "teal.solid" },
    ],
  });
  return (
    <Card.Root width="100%" maxWidth="560px">
      <Card.Header>
        <Card.Title>Visitors</Card.Title>
        <Card.Description>January to June 2026</Card.Description>
      </Card.Header>
      <Card.Body>
        <Chart.Root height="260px" chart={chart}>
          <BarChart responsive data={chart.data}>
            <CartesianGrid stroke={chart.color("border.muted")} vertical={false} />
            <XAxis axisLine={false} tickLine={false} dataKey={chart.key("month")} />
            <YAxis axisLine={false} tickLine={false} width={36} />
            <Tooltip cursor={{ fill: chart.color("bg.muted") }} content={<Chart.Tooltip />} />
            <Legend content={<Chart.Legend />} />
            {chart.series.map((item) => (
              <Bar
                key={item.name}
                isAnimationActive={false}
                dataKey={chart.key(item.name)}
                fill={chart.color(item.color)}
                radius={[4, 4, 0, 0]}
              />
            ))}
          </BarChart>
        </Chart.Root>
      </Card.Body>
    </Card.Root>
  );
}
