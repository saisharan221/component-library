// @type chart
// @title Bar chart
// @description BarChart from @mui/x-charts: monthly visitors by device on a band axis, with legend.
// @doc https://mui.com/x/react-charts/bars/
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import { BarChart } from "@mui/x-charts/BarChart";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

export default function BarsDemo() {
  return (
    <Card variant="outlined" sx={{ width: "100%", maxWidth: 560 }}>
      <CardContent>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          Visitors
        </Typography>
        <Typography variant="body2" color="text.secondary">
          January to June 2026
        </Typography>
        <BarChart
          height={260}
          xAxis={[{ scaleType: "band", data: months }]}
          series={[
            { data: [186, 305, 237, 73, 209, 214], label: "Desktop" },
            { data: [80, 200, 120, 190, 130, 140], label: "Mobile" },
          ]}
        />
      </CardContent>
    </Card>
  );
}
