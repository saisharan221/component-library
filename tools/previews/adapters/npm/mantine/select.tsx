// @type select
// @title Select
// @description Select with a label and a fixed list of options.
// @doc https://mantine.dev/core/select/
import { Select } from "@mantine/core";

export default function Demo() {
  return (
    <Select
      label="Your favorite library"
      placeholder="Pick value"
      data={["React", "Angular", "Vue", "Svelte"]}
      w={280}
    />
  );
}
