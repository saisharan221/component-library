// @type switch
// @title Switch
// @description Switch with a label.
// @doc https://chakra-ui.com/docs/components/switch
import { Switch } from "@chakra-ui/react";

export default function SwitchBasic() {
  return (
    <Switch.Root defaultChecked>
      <Switch.HiddenInput />
      <Switch.Control />
      <Switch.Label>Activate Chakra</Switch.Label>
    </Switch.Root>
  );
}
