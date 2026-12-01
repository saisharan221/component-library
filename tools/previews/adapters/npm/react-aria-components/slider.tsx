// @type slider
// @title Slider
// @description Slider with a label and an output value.
// @doc https://react-spectrum.adobe.com/react-aria/Slider.html
import { Label, Slider, SliderOutput, SliderThumb, SliderTrack } from "react-aria-components";

export default function Example() {
  return (
    <Slider
      defaultValue={30}
      className="flex w-[260px] flex-col gap-2 text-zinc-900 dark:text-zinc-100"
    >
      <div className="flex justify-between text-sm">
        <Label>Opacity</Label>
        <SliderOutput />
      </div>
      <SliderTrack className="relative h-6 w-full">
        {({ state }) => (
          <>
            <div className="absolute top-1/2 h-1.5 w-full -translate-y-1/2 rounded-full bg-zinc-300 dark:bg-zinc-700" />
            <div
              className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-blue-600"
              style={{ width: `${state.getThumbPercent(0) * 100}%` }}
            />
            <SliderThumb className="top-1/2 size-5 rounded-full border border-zinc-300 bg-white shadow data-dragging:bg-zinc-100" />
          </>
        )}
      </SliderTrack>
    </Slider>
  );
}
