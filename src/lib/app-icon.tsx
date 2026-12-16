// Generic home-screen icon: white medical cross on teal. Deliberately carries
// no clinic name (see no-identifying-info rule). Rendered with next/og.
export const ICON_BG = "#0f766e";

/**
 * @param size   pixel size of the square image
 * @param padded maskable icons: keep the cross inside the central safe zone
 *               (Android may crop to a circle) and fill the whole square
 */
export function AppIcon({ size, padded = false, rounded = false }: { size: number; padded?: boolean; rounded?: boolean }) {
  const arm = Math.round(size * (padded ? 0.36 : 0.5)); // cross length
  const bar = Math.round(arm * 0.34); // cross thickness
  return (
    <div
      style={{
        width: size,
        height: size,
        background: ICON_BG,
        borderRadius: rounded ? Math.round(size * 0.22) : 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
      }}
    >
      <div style={{ position: "absolute", width: arm, height: bar, background: "white", borderRadius: bar * 0.25 }} />
      <div style={{ position: "absolute", width: bar, height: arm, background: "white", borderRadius: bar * 0.25 }} />
    </div>
  );
}
