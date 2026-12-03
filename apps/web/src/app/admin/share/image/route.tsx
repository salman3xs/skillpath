import { ImageResponse } from "next/og";
import { requireAdmin } from "@/lib/admin";
import { imageColors as colors, siteName, siteTagline, siteUrl } from "@/lib/site";
import { readSocial, SIZES } from "@/lib/social-query";

/** Smaller type for longer text, so that it stays inside the card. */
const fit = (text: string, large: number) =>
  Math.round(
    large * (text.length > 220 ? 0.62 : text.length > 130 ? 0.74 : text.length > 70 ? 0.86 : 1),
  );

export async function GET(request: Request) {
  await requireAdmin();
  const query = new URL(request.url).searchParams;
  const { post, type, size, answer } = await readSocial((name) => query.get(name) ?? undefined);
  if (!post) return new Response("There are no lessons yet.", { status: 404 });
  const { width, height } = SIZES[size];
  const quiz = type === "quiz" ? post.question : null;
  // A square has the least room.
  const scale = size === "square" ? 0.84 : 1;
  const px = (n: number) => Math.round(n * scale);

  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: px(72),
        // Stories are covered by the app's own buttons at the top and bottom.
        paddingTop: size === "story" ? 220 : px(72),
        paddingBottom: size === "story" ? 260 : px(72),
        color: colors.ink,
        background: colors.pear,
      }}
    >
      <div style={{ display: "flex", alignItems: "center" }}>
        <svg width={px(76)} height={px(76)} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="12" fill={colors.ink} />
          <path
            d="M6 17c3 0 2.5-5 6-5s2.5-5 6-5"
            stroke={colors.pear}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="18" cy="7" r="1.8" fill={colors.pear} />
        </svg>
        <div style={{ display: "flex", marginLeft: 22, fontSize: px(46), fontWeight: 700 }}>
          {siteName}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div style={{ display: "flex", fontSize: px(34) }}>
          {quiz ? (answer ? "The answer" : "Can you answer this?") : "Today's lesson"} ·{" "}
          {post.skill}
        </div>
        <div
          style={{
            display: "flex",
            marginTop: px(24),
            fontSize: px(fit(quiz ? quiz.question : post.title, quiz ? 58 : 78)),
            fontWeight: 700,
            lineHeight: 1.15,
          }}
        >
          {quiz ? quiz.question : post.title}
        </div>

        {quiz ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: px(36) }}>
            {quiz.options.map((option, i) => {
              const right = answer && i === quiz.correctIndex;
              return (
                <div
                  key={option}
                  style={{
                    display: "flex",
                    marginTop: px(18),
                    padding: `${px(22)}px ${px(30)}px`,
                    borderRadius: 28,
                    background: right ? colors.ink : colors.card,
                    color: right ? colors.card : colors.ink,
                    fontSize: px(fit(option, 34)),
                    lineHeight: 1.3,
                  }}
                >
                  <div style={{ display: "flex", fontWeight: 700, marginRight: 20 }}>
                    {"ABCD"[i]}
                  </div>
                  <div style={{ display: "flex", flex: 1 }}>{option}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: px(48),
              padding: px(48),
              borderRadius: 40,
              background: colors.card,
            }}
          >
            <div style={{ display: "flex", fontSize: px(30), fontWeight: 700 }}>The main point</div>
            <div
              style={{
                display: "flex",
                marginTop: 18,
                fontSize: px(fit(post.takeaway, 50)),
                lineHeight: 1.35,
              }}
            >
              {post.takeaway}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", marginTop: px(32) }}>
        <div style={{ display: "flex", fontSize: px(32), fontWeight: 700 }}>{siteTagline}</div>
        <div style={{ display: "flex", marginTop: 8, fontSize: px(30) }}>{siteUrl().host}</div>
      </div>
    </div>,
    { width, height },
  );
  // Drawn completely before answering: a failure while streaming reaches the browser as a
  // broken download, and the log says only "failed to pipe response".
  try {
    return new Response(await image.arrayBuffer(), {
      headers: { "content-type": "image/png", "cache-control": "no-store" },
    });
  } catch (error) {
    console.error("The social picture could not be drawn:", error);
    return new Response((error as Error).message, { status: 500 });
  }
}
