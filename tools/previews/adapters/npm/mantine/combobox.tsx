// @type combobox
// @title Autocomplete
// @description Autocomplete input with a list of suggestions.
// @doc https://mantine.dev/core/autocomplete/
import { Autocomplete } from "@mantine/core";

export default function Demo() {
  return (
    <Autocomplete
      label="Your favorite library"
      placeholder="Pick value or enter anything"
      data={["React", "Angular", "Vue", "Svelte"]}
      w={280}
    />
  );
}
