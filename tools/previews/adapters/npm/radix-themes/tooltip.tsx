// @type tooltip
// @title Tooltip
// @description Tooltip on a button.
// @doc https://www.radix-ui.com/themes/docs/components/tooltip
import { Button, Tooltip } from "@radix-ui/themes";

export default function Demo() {
  return (
    <Tooltip content="Add to library">
      <Button variant="soft">Hover me</Button>
    </Tooltip>
  );
}
