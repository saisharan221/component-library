// @type select
// @title Select
// @description Select with a button trigger and a list box popover.
// @doc https://react-spectrum.adobe.com/react-aria/Select.html
import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
} from "react-aria-components";

const animals = ["Aardvark", "Cat", "Dog", "Kangaroo", "Panda", "Snake"];

export default function Example() {
  return (
    <Select className="flex w-[220px] flex-col gap-1">
      <Label className="text-sm text-zinc-700 dark:text-zinc-300">Favorite Animal</Label>
      <Button className="flex items-center justify-between rounded-lg border border-zinc-300 bg-white px-3 py-2 text-left text-zinc-900 shadow-sm outline-none focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <SelectValue className="data-placeholder:text-zinc-400" />
        <span aria-hidden="true">▾</span>
      </Button>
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
    </Select>
  );
}
