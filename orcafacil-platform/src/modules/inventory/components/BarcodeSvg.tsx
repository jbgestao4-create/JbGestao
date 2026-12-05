import { encodeCode128B } from '../domain/barcode'

interface BarcodeSvgProps {
  value: string
  height?: number
  showText?: boolean
  className?: string
}

/**
 * Renders a high-contrast Code 128B SVG barcode with proper quiet zones
 * so physical USB/laser barcode scanners read it reliably.
 */
export function BarcodeSvg({
  value,
  height = 52,
  showText = true,
  className = '',
}: BarcodeSvgProps) {
  const encoded = encodeCode128B(value)
  if (!encoded) return null

  return (
    <div
      className={`inline-flex flex-col items-center rounded-lg bg-white px-3 py-2 text-black ${className}`}
    >
      <svg
        role="img"
        aria-label={`Código de barras Code 128: ${encoded.value}`}
        viewBox={`0 0 ${String(encoded.totalModules)} ${String(height)}`}
        className="h-12 w-full max-w-[260px]"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
      >
        <rect x={0} y={0} width={encoded.totalModules} height={height} fill="#ffffff" />
        {encoded.bars.map((bar, index) => (
          <rect
            key={`${String(bar.x)}-${String(index)}`}
            x={bar.x}
            y={0}
            width={bar.width}
            height={height}
            fill="#000000"
          />
        ))}
      </svg>
      {showText && (
        <span className="mt-1 font-mono text-xs font-semibold tracking-wider text-gray-900 select-all">
          {encoded.value}
        </span>
      )}
    </div>
  )
}
