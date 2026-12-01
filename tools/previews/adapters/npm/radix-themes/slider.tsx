// @type slider
// @title Slider
// @description Slider and range slider.
// @doc https://www.radix-ui.com/themes/docs/components/slider
import { Flex, Slider } from "@radix-ui/themes";

export default function Demo() {
  return (
    <Flex direction="column" gap="4" style={{ width: 300 }}>
      <Slider defaultValue={[50]} />
      <Slider defaultValue={[25, 75]} />
    </Flex>
  );
}
