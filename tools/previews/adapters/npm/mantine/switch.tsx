// @type switch
// @title Switch
// @description Switch with a label, on by default.
// @doc https://mantine.dev/core/switch/
import { Stack, Switch } from "@mantine/core";

export default function Demo() {
  return (
    <Stack>
      <Switch defaultChecked label="I agree to sell my privacy" />
      <Switch label="Email notifications" />
    </Stack>
  );
}
