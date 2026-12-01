// @type tabs
// @title Tabs
// @description Basic tabs with three panels.
// @doc https://mui.com/material-ui/react-tabs/

import Box from "@mui/material/Box";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import { useState } from "react";

export default function BasicTabs() {
  const [value, setValue] = useState(0);
  return (
    <Box sx={{ width: "100%", maxWidth: 480 }}>
      <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Tabs value={value} onChange={(_, v) => setValue(v)} aria-label="basic tabs example">
          <Tab label="Item One" />
          <Tab label="Item Two" />
          <Tab label="Item Three" />
        </Tabs>
      </Box>
      <Box sx={{ p: 3 }}>{["Item One", "Item Two", "Item Three"][value]}</Box>
    </Box>
  );
}
