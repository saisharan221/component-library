// @type form
// @title Form
// @description Invite form in a Card: TextFields with inline errors on submit, a Select, a Checkbox and actions.
// @doc https://www.radix-ui.com/themes/docs/components/text-field
import { Button, Card, Checkbox, Flex, Heading, Select, Text, TextField } from "@radix-ui/themes";
import { type FormEvent, useState } from "react";

type Errors = { name?: string; email?: string };

export default function Demo() {
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const next: Errors = {};
    if (!name) next.name = "Name is required.";
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = "Enter a valid email address.";
    setErrors(next);
    setSent(Object.keys(next).length === 0);
  };

  return (
    <Card size="3" style={{ width: "100%", maxWidth: 400 }}>
      <form onSubmit={onSubmit} onReset={() => setErrors({})} noValidate>
        <Flex direction="column" gap="4">
          <div>
            <Heading as="h2" size="4">
              Invite a teammate
            </Heading>
            <Text as="p" size="2" color="gray">
              They will get an email with a link to join the workspace.
            </Text>
          </div>
          <Flex direction="column" gap="1">
            <Text as="label" htmlFor="invite-name" size="2" weight="medium">
              Full name
            </Text>
            <TextField.Root
              id="invite-name"
              name="name"
              defaultValue="Ada Lovelace"
              color={errors.name ? "red" : undefined}
              aria-invalid={Boolean(errors.name)}
            />
            {errors.name && (
              <Text size="1" color="red">
                {errors.name}
              </Text>
            )}
          </Flex>
          <Flex direction="column" gap="1">
            <Text as="label" htmlFor="invite-email" size="2" weight="medium">
              Email
            </Text>
            <TextField.Root
              id="invite-email"
              name="email"
              type="email"
              placeholder="ada@example.com"
              color={errors.email ? "red" : undefined}
              aria-invalid={Boolean(errors.email)}
            />
            {errors.email && (
              <Text size="1" color="red">
                {errors.email}
              </Text>
            )}
          </Flex>
          <Flex direction="column" gap="1">
            <Text as="div" size="2" weight="medium">
              Role
            </Text>
            <Select.Root name="role" defaultValue="member">
              <Select.Trigger aria-label="Role" />
              <Select.Content>
                <Select.Item value="admin">Admin</Select.Item>
                <Select.Item value="member">Member</Select.Item>
                <Select.Item value="viewer">Viewer</Select.Item>
              </Select.Content>
            </Select.Root>
          </Flex>
          <Text as="label" size="2">
            <Flex gap="2" align="center">
              <Checkbox name="notify" defaultChecked />
              Send me a copy of the invite
            </Flex>
          </Text>
          <Flex gap="3" justify="end">
            <Button type="reset" variant="soft" color="gray">
              Cancel
            </Button>
            <Button type="submit">{sent ? "Invite sent" : "Send invite"}</Button>
          </Flex>
        </Flex>
      </form>
    </Card>
  );
}
