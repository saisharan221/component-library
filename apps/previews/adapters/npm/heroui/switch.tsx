// @type switch
// @title Switch
// @description Switch with a label.
// @doc https://heroui.com/docs/react/components/switch
import { Switch } from "@heroui/react";

export default function Basic() {
  return (
    <Switch defaultSelected>
      <Switch.Content>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
        Enable notifications
      </Switch.Content>
    </Switch>
  );
}
