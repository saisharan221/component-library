// @type slider
// @title Slider
// @description Basic slider and range slider.
// @doc https://ant.design/components/slider
import { Slider } from "antd";

export default function App() {
  return (
    <div style={{ width: 320 }}>
      <Slider defaultValue={30} />
      <Slider range defaultValue={[20, 50]} />
    </div>
  );
}
