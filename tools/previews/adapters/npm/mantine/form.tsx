// @type form
// @title Form
// @description Workspace invite form with TextInput, Select and Checkbox, validated inline on submit.
// @doc https://mantine.dev/core/text-input/
import { Button, Checkbox, Group, Select, Stack, Text, TextInput, Title } from "@mantine/core";
import { type FormEvent, useState } from "react";

type Errors = { name?: string; email?: string };

export default function Demo() {
  const [name, setName] = useState("Ada Lovelace");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string | null>("member");
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next: Errors = {};
    if (!name.trim()) next.name = "Name is required";
    if (!/^\S+@\S+\.\S+$/.test(email)) next.email = "Enter a valid email address";
    setErrors(next);
    setSent(Object.keys(next).length === 0);
  };

  return (
    <form onSubmit={onSubmit} noValidate style={{ width: "100%", maxWidth: 380 }}>
      <Stack gap="sm">
        <div>
          <Title order={4}>Invite a teammate</Title>
          <Text size="sm" c="dimmed">
            They will get an email with a link to join the workspace.
          </Text>
        </div>
        <TextInput
          label="Full name"
          withAsterisk
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          error={errors.name}
        />
        <TextInput
          label="Email"
          type="email"
          withAsterisk
          placeholder="ada@example.com"
          value={email}
          onChange={(e) => setEmail(e.currentTarget.value)}
          error={errors.email}
        />
        <Select
          label="Role"
          data={[
            { value: "admin", label: "Admin" },
            { value: "member", label: "Member" },
            { value: "viewer", label: "Viewer" },
          ]}
          value={role}
          onChange={setRole}
          allowDeselect={false}
        />
        <Checkbox defaultChecked label="Send me a copy of the invite" />
        <Group justify="flex-end" mt="xs">
          <Button variant="default" onClick={() => setErrors({})}>
            Cancel
          </Button>
          <Button type="submit">{sent ? "Invite sent" : "Send invite"}</Button>
        </Group>
      </Stack>
    </form>
  );
}
