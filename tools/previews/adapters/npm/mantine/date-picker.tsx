// @type date-picker
// @title Date picker input
// @description DatePickerInput: an input that opens a calendar dropdown.
// @doc https://mantine.dev/dates/date-picker-input/
// @packages @mantine/dates dayjs

import { DatePickerInput } from "@mantine/dates";
import { useState } from "react";

export default function Demo() {
  const [value, setValue] = useState<string | null>(null);
  return (
    <DatePickerInput
      label="Pick date"
      placeholder="Pick date"
      value={value}
      onChange={setValue}
      w={260}
    />
  );
}
