// @type calendar
// @title Calendar
// @description Standalone Calendar with heading, month navigation and a selected date.
// @doc https://heroui.com/docs/react/components/calendar
// @packages @internationalized/date
import { Calendar } from "@heroui/react";
import { parseDate } from "@internationalized/date";

export default function Basic() {
  return (
    <Calendar aria-label="Event date" defaultValue={parseDate("2026-05-14")}>
      <Calendar.Header>
        <Calendar.Heading />
        <Calendar.NavButton slot="previous" />
        <Calendar.NavButton slot="next" />
      </Calendar.Header>
      <Calendar.Grid>
        <Calendar.GridHeader>
          {(day) => <Calendar.HeaderCell>{day}</Calendar.HeaderCell>}
        </Calendar.GridHeader>
        <Calendar.GridBody>{(date) => <Calendar.Cell date={date} />}</Calendar.GridBody>
      </Calendar.Grid>
    </Calendar>
  );
}
