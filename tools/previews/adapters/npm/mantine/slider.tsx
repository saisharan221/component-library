// @type slider
// @title Slider
// @description Slider with marks.
// @doc https://mantine.dev/core/slider/
import { Slider } from "@mantine/core";

export default function Demo() {
  return (
    <Slider
      w={320}
      defaultValue={40}
      marks={[
        { value: 20, label: "20%" },
        { value: 50, label: "50%" },
        { value: 80, label: "80%" },
      ]}
    />
  );
}
