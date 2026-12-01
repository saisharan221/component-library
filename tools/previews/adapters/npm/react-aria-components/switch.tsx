// @type switch
// @title Switch
// @description Switch with a label.
// @doc https://react-spectrum.adobe.com/react-aria/Switch.html
import { Switch } from "react-aria-components";

export default function Example() {
  return (
    <Switch
      defaultSelected
      className="group flex items-center gap-2 text-sm text-zinc-900 dark:text-zinc-100"
    >
      <div className="flex h-6 w-11 shrink-0 cursor-default rounded-full bg-zinc-300 p-0.5 transition group-data-selected:bg-blue-600 dark:bg-zinc-700">
        <span className="size-5 rounded-full bg-white shadow transition group-data-selected:translate-x-5" />
      </div>
      Low power mode
    </Switch>
  );
}
