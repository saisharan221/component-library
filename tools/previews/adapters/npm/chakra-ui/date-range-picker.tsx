// @type date-range-picker
// @title Date range picker
// @description DatePicker with selectionMode="range": start and end inputs and a calendar dropdown.
// @doc https://chakra-ui.com/docs/components/date-picker
import { DatePicker, Portal, parseDate } from "@chakra-ui/react";
import { Calendar } from "lucide-react";

export default function DatePickerRange() {
  return (
    <DatePicker.Root
      selectionMode="range"
      defaultValue={[parseDate("2026-05-12"), parseDate("2026-05-19")]}
      maxWidth="20rem"
    >
      <DatePicker.Label>Trip dates</DatePicker.Label>
      <DatePicker.Control>
        <DatePicker.Input index={0} />
        <DatePicker.Input index={1} />
        <DatePicker.IndicatorGroup>
          <DatePicker.Trigger>
            <Calendar size={16} />
          </DatePicker.Trigger>
        </DatePicker.IndicatorGroup>
      </DatePicker.Control>
      <Portal>
        <DatePicker.Positioner>
          <DatePicker.Content>
            <DatePicker.View view="day">
              <DatePicker.Header />
              <DatePicker.DayTable />
            </DatePicker.View>
            <DatePicker.View view="month">
              <DatePicker.Header />
              <DatePicker.MonthTable />
            </DatePicker.View>
            <DatePicker.View view="year">
              <DatePicker.Header />
              <DatePicker.YearTable />
            </DatePicker.View>
          </DatePicker.Content>
        </DatePicker.Positioner>
      </Portal>
    </DatePicker.Root>
  );
}
