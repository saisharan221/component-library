// @type form
// @title Form
// @description Workspace invite form built from Field, Input, NativeSelect and Checkbox with inline errors.
// @doc https://chakra-ui.com/docs/components/field
import {
  Button,
  Checkbox,
  Field,
  Heading,
  HStack,
  Input,
  NativeSelect,
  Stack,
  Text,
} from "@chakra-ui/react";
import { type FormEvent, useState } from "react";

type Errors = { name?: string; email?: string };

export default function FormDemo() {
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
    <form onSubmit={onSubmit} noValidate style={{ width: "100%", maxWidth: 380 }}>
      <Stack gap="4">
        <Stack gap="1">
          <Heading size="md">Invite a teammate</Heading>
          <Text textStyle="sm" color="fg.muted">
            They will get an email with a link to join the workspace.
          </Text>
        </Stack>
        <Field.Root required invalid={Boolean(errors.name)}>
          <Field.Label>
            Full name <Field.RequiredIndicator />
          </Field.Label>
          <Input name="name" defaultValue="Ada Lovelace" />
          <Field.ErrorText>{errors.name}</Field.ErrorText>
        </Field.Root>
        <Field.Root required invalid={Boolean(errors.email)}>
          <Field.Label>
            Email <Field.RequiredIndicator />
          </Field.Label>
          <Input name="email" type="email" placeholder="ada@example.com" />
          <Field.ErrorText>{errors.email}</Field.ErrorText>
        </Field.Root>
        <Field.Root>
          <Field.Label>Role</Field.Label>
          <NativeSelect.Root>
            <NativeSelect.Field name="role" defaultValue="member">
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
        </Field.Root>
        <Checkbox.Root defaultChecked name="notify">
          <Checkbox.HiddenInput />
          <Checkbox.Control />
          <Checkbox.Label>Send me a copy of the invite</Checkbox.Label>
        </Checkbox.Root>
        <HStack justify="flex-end">
          <Button variant="outline" type="reset" onClick={() => setErrors({})}>
            Cancel
          </Button>
          <Button type="submit">{sent ? "Invite sent" : "Send invite"}</Button>
        </HStack>
      </Stack>
    </form>
  );
}
