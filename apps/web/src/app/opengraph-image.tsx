import { ImageResponse } from "next/og";
import { siteName, siteTagline } from "@/lib/site";

export const alt = `${siteName}: ${siteTagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 80,
          color: "white",
          background: "linear-gradient(135deg, #4338ca 0%, #6366f1 55%, #8b5cf6 100%)",
        }}
      >
        <div style={{ fontSize: 40, opacity: 0.85, display: "flex" }}>{siteName}</div>
        <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.1, marginTop: 24, display: "flex" }}>
          Learn the skills your next job asks for
        </div>
        <div style={{ fontSize: 38, marginTop: 28, opacity: 0.9, display: "flex" }}>
          Five minutes a day, from real job posts
        </div>
      </div>
    ),
    size,
  );
}
