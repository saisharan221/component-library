// @type combobox
// @title ComboBox
// @description ComboBox with a text input and a filtered list box.
// @doc https://react-spectrum.adobe.com/react-aria/ComboBox.html
import {
  Button,
  ComboBox,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
} from "react-aria-components";

const animals = ["Aardvark", "Cat", "Dog", "Kangaroo", "Panda", "Snake"];

export default function Example() {
  return (
    <ComboBox className="flex w-[220px] flex-col gap-1">
      <Label className="text-sm text-zinc-700 dark:text-zinc-300">Favorite Animal</Label>
      <div className="flex rounded-lg border border-zinc-300 bg-white shadow-sm focus-within:outline-2 focus-within:outline-blue-600 dark:border-zinc-700 dark:bg-zinc-900">
        <Input className="w-full rounded-lg bg-transparent px-3 py-2 text-zinc-900 outline-none dark:text-zinc-100" />
        <Button className="px-3 text-zinc-600 dark:text-zinc-300">▾</Button>
      </div>
      <Popover className="w-(--trigger-width) rounded-lg border border-zinc-200 bg-white p-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
        <ListBox className="outline-none">
          {animals.map((a) => (
            <ListBoxItem
              key={a}
              className="cursor-default rounded-md px-3 py-1.5 text-sm text-zinc-900 outline-none data-focused:bg-blue-600 data-focused:text-white dark:text-zinc-100"
            >
              {a}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </ComboBox>
  );
}
