import { useEffect, useRef } from "react";

export default function ConfirmDialog({ message, onConfirm, onCancel }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);

  return (
    <dialog ref={ref} className="confirm-dialog" onCancel={onCancel}>
      <p>{message}</p>
      <button type="button" onClick={onCancel}>
        Annulla
      </button>
      <button type="button" onClick={onConfirm}>
        Elimina
      </button>
    </dialog>
  );
}
