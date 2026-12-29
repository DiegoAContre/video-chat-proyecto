import type { ReactNode } from 'react';

interface ModalProps {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  fullscreen?: boolean;
}

export function Modal({ title, onClose, children, footer, fullscreen = false }: ModalProps) {
  return (
    <>
      <div
        className="modal fade show d-block"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          className={`modal-dialog modal-dialog-scrollable ${
            fullscreen ? 'modal-fullscreen' : 'modal-lg modal-fullscreen-sm-down'
          }`}
        >
          <div className="modal-content">
            <div className="modal-headerr text-dark">
              <img
                src="/assets/uvm-logo.png"
                style={{
                  maxHeight: 45,
                  maxWidth: 45,
                  border: '2px solid #860000',
                  backgroundColor: 'white',
                }}
                className="w-25 rounded-circle float-start"
                alt="Logo UVM"
              />
              <h4 className="modal-title">{title}</h4>
              <button type="button" className="btn-close" onClick={onClose} aria-label="Cerrar"></button>
            </div>
            <div className="modal-body text-dark">{children}</div>
            {footer ? <div className="modal-footer bg-light">{footer}</div> : null}
          </div>
        </div>
      </div>
      <div className="modal-backdrop fade show"></div>
    </>
  );
}
