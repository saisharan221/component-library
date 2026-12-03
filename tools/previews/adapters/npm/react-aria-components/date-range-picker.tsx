// @type date-range-picker
// @title Date range picker
// @description DateRangePicker: start and end segmented fields plus a RangeCalendar popover.
// @doc https://react-spectrum.adobe.com/react-aria/DateRangePicker.html
// @packages @internationalized/date
import { parseDate } from "@internationalized/date";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Button,
  CalendarCell,
  CalendarGrid,
  DateInput,
  DateRangePicker,
  DateSegment,
  Dialog,
  Group,
  Heading,
  Label,
  Popover,
  RangeCalendar,
} from "react-aria-components";

const segment =
  "rounded-sm px-0.5 tabular-nums outline-none focus:bg-blue-600 focus:text-white data-placeholder:text-zinc-400";

export default function Example() {
  return (
    <DateRangePicker
      className="group flex w-[280px] flex-col gap-1"
      defaultValue={{ start: parseDate("2026-05-12"), end: parseDate("2026-05-19") }}
    >
      <Label className="text-sm text-zinc-700 dark:text-zinc-300">Trip dates</Label>
      <Group className="flex rounded-lg border border-zinc-300 bg-white pl-3 text-zinc-900 shadow-sm focus-within:outline-2 focus-within:outline-blue-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <div className="flex flex-1 items-center py-2 text-sm">
          <DateInput slot="start" className="flex">
            {(s) => <DateSegment segment={s} className={segment} />}
          </DateInput>
          <span aria-hidden="true" className="px-1.5 text-zinc-400">
            –
          </span>
          <DateInput slot="end" className="flex">
            {(s) => <DateSegment segment={s} className={segment} />}
          </DateInput>
        </div>
        <Button className="rounded-r-lg border-l border-zinc-300 px-2.5 text-zinc-600 outline-none data-pressed:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:data-pressed:bg-zinc-800">
          <ChevronDown className="size-4" />
        </Button>
      </Group>
      <Popover className="rounded-lg border border-zinc-200 bg-white p-3 text-zinc-900 shadow-lg dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
        <Dialog className="outline-none">
          <RangeCalendar>
            <header className="flex items-center gap-1 pb-3">
              <Button
                slot="previous"
                className="flex size-8 items-center justify-center rounded-full outline-none data-hovered:bg-zinc-100 dark:data-hovered:bg-zinc-800"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Heading className="flex-1 text-center font-semibold" />
              <Button
                slot="next"
                className="flex size-8 items-center justify-center rounded-full outline-none data-hovered:bg-zinc-100 dark:data-hovered:bg-zinc-800"
              >
                <ChevronRight className="size-4" />
              </Button>
            </header>
            <CalendarGrid className="border-collapse">
              {(date) => (
                <CalendarCell
                  date={date}
                  className="flex size-9 cursor-default items-center justify-center text-sm outline-none data-hovered:bg-zinc-100 data-outside-month:hidden data-selected:bg-blue-100 data-selected:text-blue-900 data-selection-end:rounded-r-full data-selection-end:bg-blue-600 data-selection-end:text-white data-selection-start:rounded-l-full data-selection-start:bg-blue-600 data-selection-start:text-white dark:data-hovered:bg-zinc-800 dark:data-selected:bg-blue-900/50 dark:data-selected:text-blue-100"
                />
              )}
            </CalendarGrid>
          </RangeCalendar>
        </Dialog>
      </Popover>
    </DateRangePicker>
  );
}
