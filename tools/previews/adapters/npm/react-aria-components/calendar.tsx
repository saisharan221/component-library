// @type calendar
// @title Calendar
// @description Standalone Calendar with month navigation and a selected date.
// @doc https://react-spectrum.adobe.com/react-aria/Calendar.html
// @packages @internationalized/date
import { parseDate } from "@internationalized/date";
import {
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  Heading,
} from "react-aria-components";

export default function Example() {
  return (
    <Calendar
      aria-label="Appointment date"
      defaultValue={parseDate("2026-05-14")}
      className="rounded-xl border border-zinc-200 bg-white p-4 text-zinc-900 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
    >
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
        <CalendarGridHeader>
          {(day) => (
            <CalendarHeaderCell className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {day}
            </CalendarHeaderCell>
          )}
        </CalendarGridHeader>
        <CalendarGridBody>
          {(date) => (
            <CalendarCell
              date={date}
              className="flex size-9 cursor-default items-center justify-center rounded-full text-sm outline-none data-hovered:bg-zinc-100 data-outside-month:text-zinc-300 data-selected:bg-blue-600 data-selected:text-white data-focus-visible:ring-2 data-focus-visible:ring-blue-600 dark:data-hovered:bg-zinc-800 dark:data-outside-month:text-zinc-600"
            />
          )}
        </CalendarGridBody>
      </CalendarGrid>
    </Calendar>
  );
}
