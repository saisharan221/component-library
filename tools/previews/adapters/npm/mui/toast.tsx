// @type toast
// @title Snackbar
// @description Snackbar at the top centre with an undo action and a close button.
// @doc https://mui.com/material-ui/react-snackbar/
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Snackbar, { type SnackbarCloseReason } from "@mui/material/Snackbar";
import { X } from "lucide-react";
import { type SyntheticEvent, useState } from "react";

export default function SimpleSnackbar() {
  // Open on load so the comparison has a toast to look at; the button shows it again.
  const [open, setOpen] = useState(true);
  const [autoHide, setAutoHide] = useState<number | null>(null);
  const handleClose = (_event?: SyntheticEvent | Event, reason?: SnackbarCloseReason) => {
    if (reason === "clickaway") return;
    setOpen(false);
  };
  return (
    <div style={{ paddingTop: 144 }}>
      <Button
        variant="outlined"
        onClick={() => {
          setAutoHide(4000);
          setOpen(true);
        }}
      >
        Show toast
      </Button>
      <Snackbar
        open={open}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        autoHideDuration={autoHide}
        onClose={handleClose}
        message={
          <>
            <strong>Event created</strong>
            <br />
            Sunday, May 17, 2026 at 9:00 AM
          </>
        }
        action={
          <>
            <Button color="secondary" size="small" onClick={() => handleClose()}>
              Undo
            </Button>
            <IconButton
              size="small"
              aria-label="close"
              color="inherit"
              onClick={() => handleClose()}
            >
              <X size={16} />
            </IconButton>
          </>
        }
      />
    </div>
  );
}
