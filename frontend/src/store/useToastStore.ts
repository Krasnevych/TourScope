import { create } from 'zustand'

export type ToastTone = 'error' | 'success'

export interface AppToast {
  id: string
  message: string
  title: string
  tone: ToastTone
}

interface ToastState {
  dismissToast: (id: string) => void
  showToast: (toast: Omit<AppToast, 'id'>) => void
  toasts: AppToast[]
}

function createToastId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }

  return `toast-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export const useToastStore = create<ToastState>((set) => ({
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id),
    })),
  showToast: (toast) => {
    const id = createToastId()

    set((state) => ({
      toasts: [{ ...toast, id }, ...state.toasts].slice(0, 3),
    }))

    window.setTimeout(() => {
      useToastStore.getState().dismissToast(id)
    }, 4200)
  },
  toasts: [],
}))
