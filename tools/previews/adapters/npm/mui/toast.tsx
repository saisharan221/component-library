// @type toast
// @title Snackbar
// @description Simple snackbar with an undo action and a close button.
// @doc https://mui.com/material-ui/react-snackbar/

import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Snackbar from "@mui/material/Snackbar";
import { useState } from "react";

export default function SimpleSnackbar() {
  const [open, setOpen] = useState(false);
  const handleClose = () => setOpen(false);
  return (
    <div>
      <Button variant="outlined" onClick={() => setOpen(true)}>
        Open Snackbar
      </Button>
      <Snackbar
        open={open}
        autoHideDuration={6000}
        onClose={handleClose}
        message="Note archived"
        action={
          <>
            <Button color="secondary" size="small" onClick={handleClose}>
              UNDO
            </Button>
            <IconButton size="small" aria-label="close" color="inherit" onClick={handleClose}>
              ×
            </IconButton>
          </>
        }
      />
    </div>
  );
}
