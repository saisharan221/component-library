// @type data-table
// @title Table
// @description Dense team table with role and status chips inside a scrollable Paper container.
// @doc https://mui.com/material-ui/react-table/

import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";

const rows = [
  { name: "Olivia Martin", email: "olivia@acme.dev", role: "Owner", status: "Active" },
  { name: "Jackson Lee", email: "jackson@acme.dev", role: "Admin", status: "Active" },
  { name: "Isabella Nguyen", email: "isabella@acme.dev", role: "Member", status: "Invited" },
  { name: "William Kim", email: "will@acme.dev", role: "Viewer", status: "Suspended" },
] as const;

const statusColor = { Active: "success", Invited: "info", Suspended: "default" } as const;

export default function TeamTable() {
  return (
    <TableContainer component={Paper} variant="outlined" sx={{ width: "100%", maxWidth: 640 }}>
      <Table size="small" aria-label="Team members">
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell>
            <TableCell>Email</TableCell>
            <TableCell>Role</TableCell>
            <TableCell align="right">Status</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.email} sx={{ "&:last-child td": { border: 0 } }}>
              <TableCell component="th" scope="row" sx={{ fontWeight: 500 }}>
                {row.name}
              </TableCell>
              <TableCell sx={{ color: "text.secondary" }}>{row.email}</TableCell>
              <TableCell>{row.role}</TableCell>
              <TableCell align="right">
                <Chip
                  label={row.status}
                  color={statusColor[row.status]}
                  size="small"
                  variant="outlined"
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
