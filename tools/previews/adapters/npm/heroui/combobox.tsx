// @type combobox
// @title ComboBox
// @description ComboBox with a search input and a list box of animals.
// @doc https://heroui.com/docs/react/components/combo-box
import { ComboBox, Input, Label, ListBox } from "@heroui/react";

const animals = ["Aardvark", "Cat", "Dog", "Kangaroo", "Panda", "Snake"];

export default function Default() {
  return (
    <ComboBox className="w-[256px]">
      <Label>Favorite Animal</Label>
      <ComboBox.InputGroup>
        <Input placeholder="Search animals..." />
        <ComboBox.Trigger />
      </ComboBox.InputGroup>
      <ComboBox.Popover>
        <ListBox>
          {animals.map((a) => (
            <ListBox.Item key={a} id={a.toLowerCase()} textValue={a}>
              {a}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </ComboBox.Popover>
    </ComboBox>
  );
}
