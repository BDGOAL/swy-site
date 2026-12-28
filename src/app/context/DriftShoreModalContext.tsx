import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

interface DriftShoreModalContextValue {
  isOpen: boolean;
  openShoreModal: () => void;
  closeShoreModal: () => void;
}

const DriftShoreModalContext = createContext<DriftShoreModalContextValue | null>(
  null
);

export function DriftShoreModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const openShoreModal = useCallback(() => setIsOpen(true), []);
  const closeShoreModal = useCallback(() => setIsOpen(false), []);

  return (
    <DriftShoreModalContext.Provider
      value={{ isOpen, openShoreModal, closeShoreModal }}
    >
      {children}
    </DriftShoreModalContext.Provider>
  );
}

export function useDriftShoreModal() {
  const ctx = useContext(DriftShoreModalContext);
  if (!ctx) {
    throw new Error("useDriftShoreModal must be used within DriftShoreModalProvider");
  }
  return ctx;
}
