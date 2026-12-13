import type React from "react"
import type { Metadata } from "next"
import localFont from "next/font/local"
import "./globals.css"
import { AppToaster } from "@/components/design/app-toaster"

const poppins = localFont({
  src: [
    {
      path: "./fonts/poppins-300-latin.woff2",
      weight: "300",
      style: "normal",
    },
    {
      path: "./fonts/poppins-400-latin.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/poppins-500-latin.woff2",
      weight: "500",
      style: "normal",
    },
    {
      path: "./fonts/poppins-600-latin.woff2",
      weight: "600",
      style: "normal",
    },
    {
      path: "./fonts/poppins-700-latin.woff2",
      weight: "700",
      style: "normal",
    },
    {
      path: "./fonts/poppins-800-latin.woff2",
      weight: "800",
      style: "normal",
    },
  ],
  variable: "--font-poppins",
})

export const metadata: Metadata = {
  title: {
    default: "Pantheon Cloud",
    template: "%s · Pantheon Cloud",
  },
  description: "Office Management System",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`dark ${poppins.variable}`}>
      <body>
        {children}
        <AppToaster />
      </body>
    </html>
  )
}
