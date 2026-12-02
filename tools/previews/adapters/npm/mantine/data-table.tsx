// @type data-table
// @title Table
// @description Team table with role and status badges, row hover and a horizontal scroll container.
// @doc https://mantine.dev/core/table/
import { Badge, Table, Text } from "@mantine/core";

const rows = [
  { name: "Olivia Martin", email: "olivia@acme.dev", role: "Owner", status: "Active" },
  { name: "Jackson Lee", email: "jackson@acme.dev", role: "Admin", status: "Active" },
  { name: "Isabella Nguyen", email: "isabella@acme.dev", role: "Member", status: "Invited" },
  { name: "William Kim", email: "will@acme.dev", role: "Viewer", status: "Suspended" },
] as const;

const statusColor = { Active: "teal", Invited: "blue", Suspended: "gray" } as const;

export default function Demo() {
  return (
    <Table.ScrollContainer minWidth={520} w="100%" maw={640}>
      <Table highlightOnHover withTableBorder verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Name</Table.Th>
            <Table.Th>Email</Table.Th>
            <Table.Th>Role</Table.Th>
            <Table.Th ta="right">Status</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((row) => (
            <Table.Tr key={row.email}>
              <Table.Td fw={500}>{row.name}</Table.Td>
              <Table.Td>
                <Text size="sm" c="dimmed">
                  {row.email}
                </Text>
              </Table.Td>
              <Table.Td>{row.role}</Table.Td>
              <Table.Td ta="right">
                <Badge variant="light" color={statusColor[row.status]} radius="sm">
                  {row.status}
                </Badge>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
