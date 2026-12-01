// @type switch
// @title Switch
// @description Switch in three sizes.
// @doc https://www.radix-ui.com/themes/docs/components/switch
import { Flex, Switch } from "@radix-ui/themes";

export default function Demo() {
  return (
    <Flex align="center" gap="2">
      <Switch size="1" defaultChecked />
      <Switch size="2" defaultChecked />
      <Switch size="3" />
    </Flex>
  );
}
