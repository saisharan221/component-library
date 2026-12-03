// @type date-range-picker
// @title Range picker
// @description DatePicker.RangePicker: start and end date inputs with a two-month dropdown.
// @doc https://ant.design/components/date-picker#date-picker-demo-range-picker
import { DatePicker, Flex, Typography } from "antd";
import dayjs from "dayjs";

export default function App() {
  return (
    <Flex vertical gap={8}>
      <Typography.Text>Trip dates</Typography.Text>
      <DatePicker.RangePicker defaultValue={[dayjs("2026-05-12"), dayjs("2026-05-19")]} />
    </Flex>
  );
}
