import { encode } from "uqr";

/** A QR code drawn as SVG modules in the text colour. */
export function QrCode({ value, className, testId }: { value: string; className?: string; testId?: string }) {
  const { data, size } = encode(value, { ecc: "M", border: 2 });
  let path = "";
  data.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) path += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={className}
      data-testid={testId}
      role="img"
      aria-label={`QR code for ${value}`}
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} className="fill-background" />
      <path d={path} className="fill-foreground" />
    </svg>
  );
}
