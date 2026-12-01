// @type slider
// @title Slider
// @description Slider with a label and output.
// @doc https://heroui.com/docs/react/components/slider
import { Label, Slider } from "@heroui/react";

export default function Default() {
  return (
    <Slider className="w-full max-w-xs" defaultValue={30}>
      <Label>Volume</Label>
      <Slider.Output />
      <Slider.Track>
        <Slider.Fill />
        <Slider.Thumb />
      </Slider.Track>
    </Slider>
  );
}
