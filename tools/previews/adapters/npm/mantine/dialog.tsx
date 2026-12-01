// @type dialog
// @title Modal
// @description Modal opened from a button with useDisclosure.
// @doc https://mantine.dev/core/modal/
import { Button, Modal } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";

export default function Demo() {
  const [opened, { open, close }] = useDisclosure(false);
  return (
    <>
      <Modal opened={opened} onClose={close} title="Authentication">
        Modal content: sign in to continue.
      </Modal>
      <Button variant="default" onClick={open}>
        Open modal
      </Button>
    </>
  );
}
