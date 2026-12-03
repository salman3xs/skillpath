import { ImageResponse } from "next/og";
import { imageColors } from "@/lib/site";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 16,
          color: imageColors.ink,
          fontSize: 40,
          fontWeight: 800,
          background: imageColors.pear,
        }}
      >
        S
      </div>
    ),
    size,
  );
}
