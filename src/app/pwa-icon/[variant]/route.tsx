import { ImageResponse } from "next/og";
import { AppIcon } from "@/lib/app-icon";

// Manifest icons for Android/desktop installs: /pwa-icon/192, /pwa-icon/512,
// /pwa-icon/maskable (512px with the cross inside the safe zone).
const VARIANTS = {
  "192": { size: 192, padded: false },
  "512": { size: 512, padded: false },
  maskable: { size: 512, padded: true },
} as const;

export function generateStaticParams() {
  return Object.keys(VARIANTS).map((variant) => ({ variant }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  const v = VARIANTS[variant as keyof typeof VARIANTS];
  if (!v) return new Response("Not found", { status: 404 });
  return new ImageResponse(<AppIcon size={v.size} padded={v.padded} rounded={!v.padded} />, {
    width: v.size,
    height: v.size,
    headers: { "Cache-Control": "public, max-age=604800" },
  });
}
