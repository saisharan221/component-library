// @type form
// @title Form
// @description Workspace invite form with text fields, a role select, a checkbox and inline validation on submit.
// @doc https://mui.com/material-ui/react-text-field/

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { type FormEvent, useState } from "react";

type Errors = { name?: string; email?: string };

export default function InviteForm() {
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
    <Box
      component="form"
      noValidate
      onSubmit={onSubmit}
      sx={{ width: "100%", maxWidth: 380, display: "flex", flexDirection: "column", gap: 2 }}
    >
      <div>
        <Typography variant="h6" component="h2">
          Invite a teammate
        </Typography>
        <Typography variant="body2" color="text.secondary">
          They will get an email with a link to join the workspace.
        </Typography>
      </div>
      <TextField
        name="name"
        label="Full name"
        size="small"
        defaultValue="Ada Lovelace"
        error={Boolean(errors.name)}
        helperText={errors.name}
      />
      <TextField
        name="email"
        label="Email"
        type="email"
        size="small"
        placeholder="ada@example.com"
        error={Boolean(errors.email)}
        helperText={errors.email}
      />
      <TextField name="role" label="Role" size="small" select defaultValue="member">
        <MenuItem value="admin">Admin</MenuItem>
        <MenuItem value="member">Member</MenuItem>
        <MenuItem value="viewer">Viewer</MenuItem>
      </TextField>
      <FormControlLabel
        control={<Checkbox name="notify" defaultChecked size="small" />}
        label="Send me a copy of the invite"
      />
      <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
        <Button type="reset" onClick={() => setErrors({})}>
          Cancel
        </Button>
        <Button type="submit" variant="contained">
          {sent ? "Invite sent" : "Send invite"}
        </Button>
      </Stack>
    </Box>
  );
}
