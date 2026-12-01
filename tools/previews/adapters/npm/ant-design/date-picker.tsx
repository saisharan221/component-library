// @type date-picker
// @title Date picker
// @description Basic DatePicker and RangePicker.
// @doc https://ant.design/components/date-picker
import { DatePicker, Space } from "antd";

export default function App() {
  return (
    <Space direction="vertical" size={12}>
      <DatePicker />
      <DatePicker.RangePicker />
    </Space>
  );
}
