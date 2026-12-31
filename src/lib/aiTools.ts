// The calls of an AI key as MCP tools: one tool per call, same names, in the order of the work. The app behind them checks every input again.
export interface AiTool {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint: boolean };
}

const CHANNEL = { type: "string", description: "The channel's id, from start or channels." } as const;
const IDEA = { type: "string", description: "The idea's id, from ideas." } as const;
const NOTHING = { type: "object", additionalProperties: false } as const;

const tool = (name: string, title: string, description: string, properties: Record<string, unknown> | null, required: string[], readOnly: boolean): AiTool => ({
  name,
  title,
  description,
  inputSchema: properties ? { type: "object", properties, required, additionalProperties: false } : NOTHING,
  annotations: { readOnlyHint: readOnly },
});

export const AI_TOOLS: readonly AiTool[] = [
  tool("start", "Start", "Call this first. Says who the key is, which channels it may work for, the calls there are, the order of work and the fixed rules.", null, [], true),
  tool("channels", "Channels", "The channels this key may work for, with language, topic, description line, upload days and times, and the state of the YouTube sign-in the app keeps.", null, [], true),
  tool("guides", "Guides", "The guides of a channel as the owner wrote them: creator, seo, viewer_test, lessons, restrictions, and cartoon for a cartoon channel. Read them before making anything.",
    { channelId: CHANNEL, kind: { type: "string", enum: ["restrictions", "creator", "seo", "viewer_test", "lessons", "cartoon"], description: "For one guide only; leave out for all of them." } }, ["channelId"], true),
  tool("ideas", "Approved ideas", "The ideas the owner approved and that wait to be made, and what was made in the last 60 days so that nothing is repeated.", { channelId: CHANNEL }, ["channelId"], true),
  tool("report", "Numbers", "The channel's numbers: views, likes, comments, subscribers, by day and by search.", { channelId: CHANNEL }, ["channelId"], true),
  tool("lesson", "Add a lesson", "Adds one lesson learned to the channel's lessons guide, as a dated line. At most 10 a day.",
    { channelId: CHANNEL, text: { type: "string", minLength: 1, maxLength: 600, description: "The lesson in one or two plain sentences." } }, ["channelId", "text"], false),
  tool("claim", "Take an idea", "Takes one approved idea of the channel for you, so no other key makes it. Tells the public time the app will set. A claim nobody touches for 48 hours frees itself.",
    { channelId: CHANNEL, ideaId: IDEA }, ["channelId", "ideaId"], false),
  tool("seo-check", "Check the texts", "Checks the video's texts against the channel's fixed SEO rules and keeps them for the upload. The channel's description line is added when it is missing. "
    + "Nothing can be uploaded until this passes.",
    {
      channelId: CHANNEL,
      ideaId: IDEA,
      title: { type: "string", description: "The video's title in the language of the sound." },
      description: { type: "string", description: "The video's description in the language of the sound." },
      tags: { type: "array", items: { type: "string" }, description: "The tags." },
      thumbnailText: { type: "string", description: "The words on the thumbnail." },
      texts: {
        type: "object",
        description: "Title and description for each other language of the channel, by language code, for example {\"en\": {\"title\": \"…\", \"description\": \"…\"}}.",
        additionalProperties: { type: "object", properties: { title: { type: "string" }, description: { type: "string" } }, required: ["title", "description"] },
      },
    }, ["channelId", "ideaId", "title", "description", "tags", "thumbnailText"], false),
  tool("open-upload", "Open the upload", "Opens the upload on YouTube after a passed check: always Private, with the public time. Returns an address; send the video file there with PUT and no Authorization header. "
    + "The address is the permission, so keep it to yourself.",
    {
      channelId: CHANNEL,
      ideaId: IDEA,
      bytes: { type: "integer", minimum: 1, description: "The size of the file in bytes (optional)." },
      fileType: { type: "string", description: "The file's type (optional; video/mp4 when left out)." },
    }, ["channelId", "ideaId"], false),
  tool("finish", "Finish the upload", "After the file is sent: the app itself asks YouTube whether the video is there, Private, with the public time, and moves the idea to History. "
    + "Returns addresses for the thumbnail and the captions files, and puts the video in a playlist when one is named.",
    {
      channelId: CHANNEL,
      ideaId: IDEA,
      videoId: { type: "string", description: "The YouTube video id, only when the app cannot read it from the upload itself (optional)." },
      thumbnailType: { type: "string", enum: ["image/png", "image/jpeg", "none"], description: "The thumbnail file's type; none = no thumbnail." },
      captions: { type: "array", items: { type: "string" }, description: "Language codes of the captions files to send; the channel's languages when left out." },
      playlist: { type: "string", description: "The playlist's title (optional)." },
      playlistDescription: { type: "string", description: "The playlist's description, used when the playlist is new (optional)." },
      again: { type: "boolean", description: "true = new addresses for a video that is already recorded." },
    }, ["channelId", "ideaId"], false),
  tool("after-public", "After it is public", "Once the video is public: posts the first comment as the channel (one question to the viewer) and closes the work.",
    { channelId: CHANNEL, ideaId: IDEA, comment: { type: "string", minLength: 1, maxLength: 1000, description: "The first comment: one question to the viewer." } }, ["channelId", "ideaId", "comment"], false),
  tool("release", "Give the idea back", "Gives a claim up before its video is on YouTube; the idea is free again.", { channelId: CHANNEL, ideaId: IDEA }, ["channelId", "ideaId"], false),
  tool("blog-posts", "Blog posts", "The blog posts the app holds, without their text. Name one slug to get that post with its HTML.",
    { channelId: CHANNEL, slug: { type: "string", description: "The post's short name in its address: small letters, digits and hyphens." } }, ["channelId"], true),
  tool("blog-save", "Save a blog post", "Adds a blog post to the app, or changes the one with the same slug. The HTML is kept exactly as sent.",
    {
      channelId: CHANNEL,
      slug: { type: "string", description: "The post's short name in its address: small letters, digits and hyphens." },
      title: { type: "string", description: "The post's title, one line." },
      labels: { type: "array", items: { type: "string" }, description: "The post's labels, at most 20." },
      url: { type: "string", description: "The post's address on the blog." },
      videoId: { type: "string", description: "The YouTube id of the post's video (optional)." },
      videoTall: { type: "boolean", description: "true when that video is a Short." },
      onlineAt: { type: "string", description: "When the post goes online, as a time with its offset, for example 2027-01-05T17:00:00+05:30." },
      html: { type: "string", description: "The post's HTML, at most 80,000 bytes." },
    }, ["channelId", "slug", "title", "url", "html"], false),
  tool("blog-check", "Check a blog post", "For a channel whose blog is on (blog: on): checks the blog post of a video that is on YouTube against the fixed post rules and keeps it for blog-publish. "
    + "The channel's line is added at the end when it is missing.",
    {
      channelId: CHANNEL,
      ideaId: IDEA,
      title: { type: "string", description: "The post's title, one line, 70 letters at most." },
      html: { type: "string", description: "The post's HTML, with this video embedded once in an iframe to https://www.youtube.com/embed/<videoId>; 80,000 bytes at most." },
      labels: { type: "array", items: { type: "string" }, description: "1 to 3 topics, from the channel's blogTopics when it has any." },
    }, ["channelId", "ideaId", "title", "html", "labels"], false),
  tool("blog-publish", "Publish the blog post", "After a passed blog-check: the app itself puts the post on the channel's blog, timed 15 minutes after the video's public time, and adds the post's link to the video's description.",
    { channelId: CHANNEL, ideaId: IDEA }, ["channelId", "ideaId"], false),
  tool("blog-remove", "Remove a blog post", "Takes one blog post out of the app. The last post is never removed, and at most 5 a day.", { channelId: CHANNEL, slug: { type: "string", description: "The post's short name in its address: small letters, digits and hyphens." } }, ["channelId", "slug"], false),
];

// These go to the app as they are; every other argument of a tool travels in "data".
const TOP = new Set(["channelId", "ideaId", "kind", "text"]);

// A tool's arguments as the body the app expects; an id sent as a number goes on as text.
export function aiToolSent(args: Record<string, unknown>): Record<string, unknown> {
  const sent: Record<string, unknown> = {};
  const data: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(args)) {
    (TOP.has(name) ? sent : data)[name] = TOP.has(name) && typeof value === "number" && Number.isSafeInteger(value) ? String(value) : value;
  }
  return Object.keys(data).length > 0 ? { ...sent, data } : sent;
}
