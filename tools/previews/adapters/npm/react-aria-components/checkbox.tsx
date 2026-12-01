// @type checkbox
// @title Checkbox
// @description Checkbox with a custom check mark.
// @doc https://react-spectrum.adobe.com/react-aria/Checkbox.html
import { Checkbox } from "react-aria-components";

export default function Example() {
  return (
    <Checkbox
      defaultSelected
      className="group flex items-center gap-2 text-sm text-zinc-900 dark:text-zinc-100"
    >
      <div className="flex size-5 items-center justify-center rounded border-2 border-zinc-400 group-data-selected:border-blue-600 group-data-selected:bg-blue-600">
        <svg
          viewBox="0 0 18 18"
          aria-hidden="true"
          className="hidden size-3.5 fill-none stroke-white stroke-[3px] group-data-selected:block"
        >
          <polyline points="1 9 7 14 15 4" />
        </svg>
      </div>
      Unsubscribe
    </Checkbox>
  );
}
