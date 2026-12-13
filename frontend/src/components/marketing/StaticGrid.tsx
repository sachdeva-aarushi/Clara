/**
 * Static fallback for the 3D grid: shown before WebGL loads, on devices
 * without WebGL, and never animated. Pure SVG, flat strokes only.
 */
const ROWS = 17;
const W = 1200;

function rowPath(i: number): string {
  const t = i / (ROWS - 1);
  const y = 300 + Math.pow(t, 1.7) * 420;
  const amp = 8 + t * 34;
  const pts: string[] = [];
  for (let x = 0; x <= W; x += 40) {
    const wy =
      y + Math.sin(x * 0.011 + i * 0.7) * amp * 0.6 + Math.cos(x * 0.006 - i) * amp * 0.4;
    pts.push(`${x === 0 ? "M" : "L"}${x} ${wy.toFixed(1)}`);
  }
  return pts.join(" ");
}

export function StaticGrid({ visible }: { visible: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${W} 760`}
      preserveAspectRatio="xMidYMax slice"
      className={`absolute inset-0 h-full w-full transition-opacity duration-1000 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {Array.from({ length: ROWS }, (_, i) => (
        <path
          key={i}
          d={rowPath(i)}
          fill="none"
          stroke={i === 11 ? "#C85B32" : "#B8B5AC"}
          strokeOpacity={i === 11 ? 0.9 : 0.14 + (i / ROWS) * 0.4}
          strokeWidth={1}
        />
      ))}
    </svg>
  );
}
