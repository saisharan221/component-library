// @type data-table
// @title Table
// @description Outlined team table with role and status badges in a scroll area.
// @doc https://chakra-ui.com/docs/components/table
import { Badge, Table } from "@chakra-ui/react";

const rows = [
  { name: "Olivia Martin", email: "olivia@acme.dev", role: "Owner", status: "Active" },
  { name: "Jackson Lee", email: "jackson@acme.dev", role: "Admin", status: "Active" },
  { name: "Isabella Nguyen", email: "isabella@acme.dev", role: "Member", status: "Invited" },
  { name: "William Kim", email: "will@acme.dev", role: "Viewer", status: "Suspended" },
] as const;

const statusPalette = { Active: "green", Invited: "blue", Suspended: "gray" } as const;

export default function TableDemo() {
  return (
    <Table.ScrollArea borderWidth="1px" rounded="md" width="100%" maxW="640px">
      <Table.Root size="sm" interactive>
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeader>Name</Table.ColumnHeader>
            <Table.ColumnHeader>Email</Table.ColumnHeader>
            <Table.ColumnHeader>Role</Table.ColumnHeader>
            <Table.ColumnHeader textAlign="end">Status</Table.ColumnHeader>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {rows.map((row) => (
            <Table.Row key={row.email}>
              <Table.Cell fontWeight="medium">{row.name}</Table.Cell>
              <Table.Cell color="fg.muted">{row.email}</Table.Cell>
              <Table.Cell>{row.role}</Table.Cell>
              <Table.Cell textAlign="end">
                <Badge colorPalette={statusPalette[row.status]} variant="subtle">
                  {row.status}
                </Badge>
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </Table.ScrollArea>
  );
}
