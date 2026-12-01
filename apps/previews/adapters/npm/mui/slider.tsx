// @type slider
// @title Slider
// @description Continuous slider, plus a disabled one.
// @doc https://mui.com/material-ui/react-slider/
import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";

export default function ContinuousSlider() {
  return (
    <Box sx={{ width: 300 }}>
      <Slider defaultValue={30} aria-label="Volume" />
      <Slider disabled defaultValue={30} aria-label="Disabled slider" />
    </Box>
  );
}
