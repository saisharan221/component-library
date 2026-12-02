// @type form
// @title Form
// @description Form with required TextFields, native constraint validation shown by FieldError, and a Checkbox.
// @doc https://react-spectrum.adobe.com/react-aria/Form.html
import { useState } from "react";
import {
  Button,
  Checkbox,
  FieldError,
  Form,
  Input,
  Label,
  Radio,
  RadioGroup,
  Text,
  TextField,
} from "react-aria-components";

const input =
  "rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 data-invalid:border-red-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";
const label = "text-sm font-medium text-zinc-800 dark:text-zinc-200";
const error = "text-xs text-red-600 dark:text-red-400";

export default function Example() {
  const [sent, setSent] = useState(false);
  return (
    <Form
      className="flex w-full max-w-[380px] flex-col gap-4 text-zinc-900 dark:text-zinc-100"
      onSubmit={(e) => {
        e.preventDefault();
        setSent(true);
      }}
      onReset={() => setSent(false)}
    >
      <div>
        <h2 className="text-lg font-semibold">Invite a teammate</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          They will get an email with a link to join the workspace.
        </p>
      </div>
      <TextField name="name" isRequired defaultValue="Ada Lovelace" className="flex flex-col gap-1">
        <Label className={label}>Full name</Label>
        <Input className={input} />
        <FieldError className={error} />
      </TextField>
      <TextField name="email" type="email" isRequired className="flex flex-col gap-1">
        <Label className={label}>Email</Label>
        <Input className={input} placeholder="ada@example.com" />
        <Text slot="description" className="text-xs text-zinc-500 dark:text-zinc-400">
          We will never share it.
        </Text>
        <FieldError className={error} />
      </TextField>
      <RadioGroup
        name="role"
        defaultValue="member"
        orientation="horizontal"
        className="flex flex-col gap-1.5"
      >
        <Label className={label}>Role</Label>
        <div className="flex gap-4">
          {["Admin", "Member", "Viewer"].map((role) => (
            <Radio
              key={role}
              value={role.toLowerCase()}
              className="group flex items-center gap-2 text-sm outline-none"
            >
              <span className="size-4 rounded-full border-2 border-zinc-400 transition-all group-data-selected:border-[5px] group-data-selected:border-blue-600 dark:border-zinc-500" />
              {role}
            </Radio>
          ))}
        </div>
      </RadioGroup>
      <Checkbox name="notify" defaultSelected className="group flex items-center gap-2 text-sm">
        <div className="flex size-5 items-center justify-center rounded border-2 border-zinc-400 group-data-selected:border-blue-600 group-data-selected:bg-blue-600">
          <svg
            viewBox="0 0 18 18"
            aria-hidden="true"
            className="hidden size-3.5 fill-none stroke-white stroke-[3px] group-data-selected:block"
          >
            <polyline points="1 9 7 14 15 4" />
          </svg>
        </div>
        Send me a copy of the invite
      </Checkbox>
      <div className="flex justify-end gap-2">
        <Button
          type="reset"
          className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium outline-none data-hovered:bg-zinc-50 dark:border-zinc-700 dark:data-hovered:bg-zinc-800"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white outline-none data-pressed:bg-blue-700"
        >
          {sent ? "Invite sent" : "Send invite"}
        </Button>
      </div>
    </Form>
  );
}
