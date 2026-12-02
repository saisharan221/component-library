// @type form
// @title Form
// @description Invite form with required TextFields, FieldError messages on submit, a RadioGroup and a Checkbox.
// @doc https://heroui.com/docs/react/components/form
import {
  Button,
  Checkbox,
  Description,
  FieldError,
  Form,
  Input,
  Label,
  Radio,
  RadioGroup,
  TextField,
} from "@heroui/react";
import { useState } from "react";

export default function Basic() {
  const [sent, setSent] = useState(false);
  return (
    <Form
      className="flex w-full max-w-[380px] flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setSent(true);
      }}
      onReset={() => setSent(false)}
    >
      <div>
        <h2 className="text-lg font-semibold text-foreground">Invite a teammate</h2>
        <p className="text-sm text-muted">
          They will get an email with a link to join the workspace.
        </p>
      </div>
      <TextField isRequired name="name" defaultValue="Ada Lovelace">
        <Label>Full name</Label>
        <Input />
        <FieldError />
      </TextField>
      <TextField
        isRequired
        name="email"
        type="email"
        validate={(value) => (/^\S+@\S+\.\S+$/.test(value) ? null : "Enter a valid email address")}
      >
        <Label>Email</Label>
        <Input placeholder="ada@example.com" />
        <Description>We will never share it.</Description>
        <FieldError />
      </TextField>
      <RadioGroup name="role" defaultValue="member" orientation="horizontal">
        <Label className="w-full">Role</Label>
        {["Admin", "Member", "Viewer"].map((role) => (
          <Radio key={role} value={role.toLowerCase()}>
            <Radio.Content>
              <Radio.Control>
                <Radio.Indicator />
              </Radio.Control>
              <Label>{role}</Label>
            </Radio.Content>
          </Radio>
        ))}
      </RadioGroup>
      <Checkbox name="notify" defaultSelected>
        <Checkbox.Content>
          <Checkbox.Control>
            <Checkbox.Indicator />
          </Checkbox.Control>
          <Label>Send me a copy of the invite</Label>
        </Checkbox.Content>
      </Checkbox>
      <div className="flex justify-end gap-2">
        <Button type="reset" variant="secondary">
          Cancel
        </Button>
        <Button type="submit">{sent ? "Invite sent" : "Send invite"}</Button>
      </div>
    </Form>
  );
}
