// @type slider
// @title Slider
// @description Slider with a label and value text.
// @doc https://chakra-ui.com/docs/components/slider
import { Slider } from "@chakra-ui/react";

export default function SliderBasic() {
  return (
    <Slider.Root width="250px" defaultValue={[40]}>
      <Slider.Label>Slider</Slider.Label>
      <Slider.Control>
        <Slider.Track>
          <Slider.Range />
        </Slider.Track>
        <Slider.Thumbs />
      </Slider.Control>
    </Slider.Root>
  );
}
