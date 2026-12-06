export default function Logo({ size = 28 }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="1" y="1" width="8" height="8" fill="#f0553a" />
      <rect x="11" y="1" width="8" height="8" fill="#ffd23f" />
      <rect x="1" y="11" width="8" height="8" fill="#2a7de1" />
      <rect x="11.75" y="11.75" width="6.5" height="6.5" fill="none" stroke="#17181c" strokeWidth="1.5" strokeDasharray="2 1.5" />
    </svg>
  );
}
