const baseStyle =
  "w-6 h-6 rounded-full flex items-center justify-center text-white font-medium text-xs"

export function TransactionIcon({ type }: { type: string }) {
  switch (type) {
    case "DEPOSIT":
    case "deposit":
      return <div className={`${baseStyle} bg-gradient-to-br from-green-500 to-green-600`}>D</div>
    case "REDEEM":
    case "redeem":
      return <div className={`${baseStyle} bg-gradient-to-br from-red-500 to-red-600`}>R</div>
    case "FREEPLAY":
    case "freeplay":
      return <div className={`${baseStyle} bg-gradient-to-br from-purple-500 to-purple-600`}>F</div>
    default:
      return <div className={`${baseStyle} bg-gradient-to-br from-gray-500 to-gray-600`}>T</div>
  }
}
