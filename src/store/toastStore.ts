import { create } from 'zustand';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastAction {
  label: string;
  onPress: () => void | Promise<void>;
}

interface ToastState {
  current: {
    id: number;
    message: string;
    tone: ToastTone;
    action?: ToastAction;
  } | null;
  show: (message: string, tone?: ToastTone, action?: ToastAction) => void;
  dismiss: () => void;
}

let toastSeq = 1;

export const useToastStore = create<ToastState>((set) => ({
  current: null,
  show: (message, tone = 'info', action) =>
    set({ current: { id: toastSeq++, message, tone, action } }),
  dismiss: () => set({ current: null }),
}));
