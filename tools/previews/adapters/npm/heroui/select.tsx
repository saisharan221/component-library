// @type select
// @title Select
// @description Select with a placeholder and a list of states.
// @doc https://heroui.com/docs/react/components/select
import { Label, ListBox, Select } from "@heroui/react";

const states = ["Florida", "Delaware", "California", "Texas", "New York", "Washington"];

export default function Default() {
  return (
    <Select className="w-[256px]" placeholder="Select one">
      <Label>State</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {states.map((s) => (
            <ListBox.Item key={s} id={s.toLowerCase().replace(" ", "-")} textValue={s}>
              {s}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
