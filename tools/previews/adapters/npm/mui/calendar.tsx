// @type calendar
// @title Date calendar
// @description Inline DateCalendar with the Day.js adapter and a selected day.
// @doc https://mui.com/x/react-date-pickers/date-calendar/
// @packages @mui/x-date-pickers dayjs

import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DateCalendar } from "@mui/x-date-pickers/DateCalendar";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import dayjs, { type Dayjs } from "dayjs";
import { useState } from "react";

export default function BasicDateCalendar() {
  const [value, setValue] = useState<Dayjs | null>(dayjs("2026-05-14"));
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <DateCalendar value={value} onChange={(next) => setValue(next)} />
    </LocalizationProvider>
  );
}
