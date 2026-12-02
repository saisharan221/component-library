// @type calendar
// @title Date picker (inline)
// @description Inline DatePicker calendar with a selected day and month navigation.
// @doc https://mantine.dev/dates/date-picker/
// @packages @mantine/dates dayjs
import { DatePicker } from "@mantine/dates";
import { useState } from "react";

export default function Demo() {
  const [value, setValue] = useState<string | null>("2026-05-14");
  return <DatePicker value={value} onChange={setValue} defaultDate="2026-05-01" />;
}
