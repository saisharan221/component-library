// @type data-table
// @title Table
// @description Team table with a row header column, status chips and a horizontal scroll container.
// @doc https://heroui.com/docs/react/components/table
import { Chip, Table } from "@heroui/react";

const rows = [
  {
    id: "olivia",
    name: "Olivia Martin",
    email: "olivia@acme.dev",
    role: "Owner",
    status: "Active",
  },
  {
    id: "jackson",
    name: "Jackson Lee",
    email: "jackson@acme.dev",
    role: "Admin",
    status: "Active",
  },
  {
    id: "isabella",
    name: "Isabella Nguyen",
    email: "isabella@acme.dev",
    role: "Member",
    status: "Invited",
  },
  {
    id: "william",
    name: "William Kim",
    email: "will@acme.dev",
    role: "Viewer",
    status: "Suspended",
  },
] as const;

const statusColor = { Active: "success", Invited: "accent", Suspended: "default" } as const;

export default function Basic() {
  return (
    <Table className="w-full max-w-[640px]">
      <Table.ScrollContainer>
        <Table.Content aria-label="Team members" className="min-w-[520px]">
          <Table.Header>
            <Table.Column isRowHeader>Name</Table.Column>
            <Table.Column>Email</Table.Column>
            <Table.Column>Role</Table.Column>
            <Table.Column className="text-end">Status</Table.Column>
          </Table.Header>
          <Table.Body>
            {rows.map((row) => (
              <Table.Row key={row.id} id={row.id}>
                <Table.Cell className="font-medium">{row.name}</Table.Cell>
                <Table.Cell className="text-muted">{row.email}</Table.Cell>
                <Table.Cell>{row.role}</Table.Cell>
                <Table.Cell className="text-end">
                  <Chip color={statusColor[row.status]} variant="soft" size="sm">
                    {row.status}
                  </Chip>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Content>
      </Table.ScrollContainer>
    </Table>
  );
}
