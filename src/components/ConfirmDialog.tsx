import { createEffect, onCleanup, Show } from 'solid-js';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  createEffect(() => {
    if (!props.open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        props.onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    onCleanup(() => {
      window.removeEventListener('keydown', handleKeyDown);
    });
  });

  return (
    <Show when={props.open}>
      <div
        class="dialog-backdrop"
        role="presentation"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            props.onCancel();
          }
        }}
      >
        <div
          class="dialog-panel"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-desc"
        >
          <h2 id="confirm-dialog-title">{props.title}</h2>
          <p id="confirm-dialog-desc">{props.description}</p>
          <div class="dialog-actions">
            <button
              type="button"
              class="btn btn-secondary"
              onClick={() => props.onCancel()}
            >
              {props.cancelLabel ?? 'Cancel'}
            </button>
            <button
              type="button"
              class={`btn ${props.danger ? 'btn-danger' : 'btn-primary'}`}
              onClick={() => props.onConfirm()}
            >
              {props.confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
