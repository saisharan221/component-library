// @type date-picker
// @title Date picker
// @description Basic DatePicker with the Day.js adapter.
// @doc https://mui.com/x/react-date-pickers/date-picker/
// @packages dayjs

import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";

export default function BasicDatePicker() {
  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <DatePicker label="Basic date picker" />
    </LocalizationProvider>
  );
}
