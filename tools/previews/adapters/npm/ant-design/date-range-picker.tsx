// @type date-range-picker
// @title Range picker
// @description DatePicker.RangePicker: start and end date inputs with a two-month dropdown.
// @doc https://ant.design/components/date-picker#date-picker-demo-range-picker
import { DatePicker, Flex, Typography } from "antd";
import dayjs from "dayjs";

export default function App() {
  return (
    // As wide as the two-month dropdown, so it opens below the field without running off the edge.
    <Flex vertical gap={8} style={{ width: 576, maxWidth: "100%" }}>
      <Typography.Text>Trip dates</Typography.Text>
      <DatePicker.RangePicker
        defaultValue={[dayjs("2026-05-12"), dayjs("2026-05-19")]}
        style={{ alignSelf: "flex-start" }}
      />
    </Flex>
  );
}
