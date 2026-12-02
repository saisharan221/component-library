// @type date-picker
// @title Date picker
// @description DatePicker: segmented date field plus a calendar popover.
// @doc https://react-spectrum.adobe.com/react-aria/DatePicker.html
// @packages @internationalized/date
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  DateInput,
  DatePicker,
  DateSegment,
  Dialog,
  Group,
  Heading,
  Label,
  Popover,
} from "react-aria-components";

export default function Example() {
  return (
    <DatePicker className="group flex w-[220px] flex-col gap-1">
      <Label className="text-sm text-zinc-700 dark:text-zinc-300">Date</Label>
      <Group className="flex rounded-lg border border-zinc-300 bg-white pl-3 text-zinc-900 shadow-sm focus-within:outline-2 focus-within:outline-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <DateInput className="flex flex-1 py-2">
          {(segment) => (
            <DateSegment
              segment={segment}
              className="rounded-sm px-0.5 tabular-nums outline-none focus:bg-blue-600 focus:text-white data-placeholder:text-zinc-400"
            />
          )}
        </DateInput>
        <Button className="rounded-r-lg border-l border-zinc-300 px-3 text-zinc-600 outline-none data-pressed:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:data-pressed:bg-zinc-800">
          ▾
        </Button>
      </Group>
      <Popover className="rounded-lg border border-zinc-200 bg-white p-3 text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <Dialog className="outline-none">
          <Calendar>
            <header className="flex items-center gap-1 pb-3">
              <Button
                slot="previous"
                className="size-8 rounded-full outline-none data-hovered:bg-zinc-100 dark:data-hovered:bg-zinc-800"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="mx-auto size-4 fill-none stroke-current stroke-2"
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </Button>
              <Heading className="flex-1 text-center font-semibold" />
              <Button
                slot="next"
                className="size-8 rounded-full outline-none data-hovered:bg-zinc-100 dark:data-hovered:bg-zinc-800"
              >
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="mx-auto size-4 fill-none stroke-current stroke-2"
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </Button>
            </header>
            <CalendarGrid className="border-spacing-1">
              {(date) => (
                <CalendarCell
                  date={date}
                  className="flex size-9 cursor-default items-center justify-center rounded-full text-sm outline-none data-hovered:bg-zinc-100 data-outside-month:hidden data-selected:bg-blue-600 data-selected:text-white dark:data-hovered:bg-zinc-800"
                />
              )}
            </CalendarGrid>
          </Calendar>
        </Dialog>
      </Popover>
    </DatePicker>
  );
}
