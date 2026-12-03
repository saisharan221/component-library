// @type chart
// @title Bar chart
// @description BarChart from @mantine/charts: monthly visitors by device, with legend and tooltip.
// @doc https://mantine.dev/charts/bar-chart/
import { BarChart } from "@mantine/charts";
import { Paper, Text } from "@mantine/core";

const data = [
  { month: "Jan", Desktop: 186, Mobile: 80 },
  { month: "Feb", Desktop: 305, Mobile: 200 },
  { month: "Mar", Desktop: 237, Mobile: 120 },
  { month: "Apr", Desktop: 73, Mobile: 190 },
  { month: "May", Desktop: 209, Mobile: 130 },
  { month: "Jun", Desktop: 214, Mobile: 140 },
];

export default function Demo() {
  return (
    <Paper withBorder radius="md" p="lg" w="100%" maw={560}>
      <Text fw={600}>Visitors</Text>
      <Text size="sm" c="dimmed" mb="md">
        January to June 2026
      </Text>
      <BarChart
        h={240}
        data={data}
        dataKey="month"
        withLegend
        series={[
          { name: "Desktop", color: "blue.6" },
          { name: "Mobile", color: "teal.6" },
        ]}
        tickLine="y"
      />
    </Paper>
  );
}
