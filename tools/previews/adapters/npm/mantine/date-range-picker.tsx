// @type date-range-picker
// @title Date range picker
// @description DatePickerInput with type="range": pick a start and end date in one dropdown.
// @doc https://mantine.dev/dates/date-picker-input/
import { DatePickerInput } from "@mantine/dates";
import { useState } from "react";

export default function Demo() {
  const [value, setValue] = useState<[string | null, string | null]>(["2026-05-12", "2026-05-19"]);
  return (
    <DatePickerInput
      type="range"
      label="Trip dates"
      placeholder="Pick dates range"
      value={value}
      onChange={setValue}
      w={280}
    />
  );
}
