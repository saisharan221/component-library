// @type checkbox
// @title Checkbox
// @description Checkboxes with labels.
// @doc https://www.radix-ui.com/themes/docs/components/checkbox
import { Checkbox, Flex, Text } from "@radix-ui/themes";

export default function Demo() {
  return (
    <Flex direction="column" gap="2">
      <Text as="label" size="2">
        <Flex gap="2">
          <Checkbox defaultChecked />
          Agree to Terms and Conditions
        </Flex>
      </Text>
      <Text as="label" size="2">
        <Flex gap="2">
          <Checkbox />
          Subscribe to the newsletter
        </Flex>
      </Text>
    </Flex>
  );
}
