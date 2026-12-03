// @type dropdown-menu
// @title Menu
// @description Menu anchored to a button, with icons, keyboard hints, dividers and a log out item.
// @doc https://mui.com/material-ui/react-menu/
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import { ChevronDown, CreditCard, LogOut, Settings, User, UserPlus } from "lucide-react";
import { useState } from "react";

const items = [
  { label: "Profile", icon: User, keys: "⌘P" },
  { label: "Billing", icon: CreditCard, keys: "⌘B" },
  { label: "Settings", icon: Settings, keys: "⌘S" },
];

export default function AccountMenu() {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);
  const close = () => setAnchorEl(null);
  return (
    <div>
      <Button
        id="account-button"
        variant="outlined"
        endIcon={<ChevronDown size={16} />}
        aria-controls={open ? "account-menu" : undefined}
        aria-haspopup="true"
        aria-expanded={open ? "true" : undefined}
        onClick={(event) => setAnchorEl(event.currentTarget)}
      >
        Account
      </Button>
      <Menu
        id="account-menu"
        anchorEl={anchorEl}
        open={open}
        onClose={close}
        slotProps={{
          list: { "aria-labelledby": "account-button", dense: true, sx: { width: 220 } },
        }}
      >
        <ListSubheader sx={{ lineHeight: "32px" }}>My account</ListSubheader>
        {items.map(({ label, icon: Icon, keys }) => (
          <MenuItem key={label} onClick={close}>
            <ListItemIcon>
              <Icon size={16} />
            </ListItemIcon>
            <ListItemText>{label}</ListItemText>
            <Typography variant="body2" color="text.secondary">
              {keys}
            </Typography>
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={close}>
          <ListItemIcon>
            <UserPlus size={16} />
          </ListItemIcon>
          <ListItemText>Invite users</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem onClick={close}>
          <ListItemIcon>
            <LogOut size={16} />
          </ListItemIcon>
          <ListItemText>Log out</ListItemText>
          <Typography variant="body2" color="text.secondary">
            ⇧⌘Q
          </Typography>
        </MenuItem>
      </Menu>
    </div>
  );
}
