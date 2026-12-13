"use client"

import { Check, Info, LoaderCircle, TriangleAlert, X } from "lucide-react"
import { Toaster } from "sonner"

export function AppToaster() {
  return (
    <Toaster
      className="tp-toaster"
      closeButton
      duration={3500}
      expand
      gap={10}
      icons={{
        success: <Check className="h-4 w-4" />,
        error: <X className="h-4 w-4" />,
        info: <Info className="h-4 w-4" />,
        warning: <TriangleAlert className="h-4 w-4" />,
        loading: <LoaderCircle className="h-4 w-4 animate-spin" />,
        close: <X className="h-3.5 w-3.5" />,
      }}
      position="bottom-center"
      richColors={false}
      theme="dark"
      toastOptions={{
        classNames: {
          toast: "tp-toast",
          content: "tp-toast-content",
          title: "tp-toast-title",
          description: "tp-toast-description",
          icon: "tp-toast-icon",
          closeButton: "tp-toast-close",
          actionButton: "tp-toast-action",
          cancelButton: "tp-toast-cancel",
        },
      }}
      visibleToasts={4}
    />
  )
}
