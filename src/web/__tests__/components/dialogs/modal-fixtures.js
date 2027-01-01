import Modal from "@/components/ui/Modal";

export function Harness({ children, ...props }) {
  return (
    <div>
      <button type="button">Opener</button>
      <Modal title="Delete event" onClose={() => {}} {...props}>
        {children}
      </Modal>
    </div>
  );
}

export const restoreModalFixtures = () => {
  document.body.style.overflow = "";
};
