// @type select
// @title Select
// @description Basic Select with a disabled option.
// @doc https://ant.design/components/select
import { Select } from "antd";

export default function App() {
  return (
    <Select
      defaultValue="lucy"
      style={{ width: 160 }}
      options={[
        { value: "jack", label: "Jack" },
        { value: "lucy", label: "Lucy" },
        { value: "Yiminghe", label: "yiminghe" },
        { value: "disabled", label: "Disabled", disabled: true },
      ]}
    />
  );
}
