// @type sidebar
// @title Permanent drawer
// @description Permanent Drawer with a List of ListItemButtons: workspace header, five pages and settings.
// @doc https://mui.com/material-ui/react-drawer/#permanent-drawer
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Typography from "@mui/material/Typography";
import {
  Calendar,
  ChartColumn,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Settings,
} from "lucide-react";
import { useState } from "react";

const pages = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Projects", icon: FolderKanban },
  { label: "Tasks", icon: ListTodo },
  { label: "Calendar", icon: Calendar },
  { label: "Reports", icon: ChartColumn },
];
const width = 220;

export default function PermanentDrawer() {
  const [active, setActive] = useState("Dashboard");
  const item = (label: string, Icon: typeof Settings) => (
    <ListItem key={label} disablePadding>
      <ListItemButton selected={active === label} onClick={() => setActive(label)}>
        <ListItemIcon sx={{ minWidth: 36 }}>
          <Icon size={18} />
        </ListItemIcon>
        <ListItemText primary={label} />
      </ListItemButton>
    </ListItem>
  );
  return (
    <Box
      sx={{
        display: "flex",
        width: "100%",
        maxWidth: 720,
        height: 420,
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        overflow: "hidden",
      }}
    >
      <Drawer
        variant="permanent"
        sx={{
          width,
          flexShrink: 0,
          "& .MuiDrawer-paper": { width, position: "relative", boxSizing: "border-box" },
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1.5 }}>
          <Avatar variant="rounded" sx={{ width: 32, height: 32, bgcolor: "primary.main" }}>
            A
          </Avatar>
          <div>
            <Typography variant="subtitle2">Acme Inc</Typography>
            <Typography variant="caption" color="text.secondary">
              Enterprise
            </Typography>
          </div>
        </Box>
        <Divider />
        <List
          sx={{ flexGrow: 1 }}
          subheader={<ListSubheader sx={{ lineHeight: "32px" }}>Platform</ListSubheader>}
        >
          {pages.map(({ label, icon }) => item(label, icon))}
        </List>
        <Divider />
        <List>{item("Settings", Settings)}</List>
      </Drawer>
      <Box component="main" sx={{ flexGrow: 1, minWidth: 0, p: 3 }}>
        <Typography variant="h6" noWrap>
          {active}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Welcome back. Here is what is happening across your projects.
        </Typography>
      </Box>
    </Box>
  );
}
