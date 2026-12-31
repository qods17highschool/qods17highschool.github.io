// لینک پلی‌لیست یا چند لینک ویدیوی آپارات را به فهرست قسمت‌ها تبدیل می‌کند.
// مرورگر مستقیم نمی‌تواند API آپارات را بخواند (CORS ندارد)، این تابع واسطه است.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function playlistEpisodes(id: string) {
  const res = await fetch(`https://www.aparat.com/api/fa/v1/video/playlist/one/playlist_id/${id}`);
  if (!res.ok) throw new Error("پلی‌لیست آپارات پیدا نشد.");
  const data = await res.json();
  const order: string[] = (data?.data?.relationships?.video?.data || []).map((v: any) => String(v.id));
  const byId = new Map((data?.included || []).filter((x: any) => x.type === "Video")
    .map((x: any) => [String(x.id), x.attributes]));
  const episodes = order.map((vid) => byId.get(vid)).filter(Boolean).map((a: any) => ({
    hash: a.uid, title: a.title, duration: Number(a.duration || 0), poster: a.small_poster || a.big_poster || "",
  }));
  return { title: data?.data?.attributes?.title || "", episodes };
}

async function videoEpisode(hash: string) {
  const res = await fetch(`https://www.aparat.com/etc/api/video/videohash/${hash}`);
  if (!res.ok) throw new Error(`ویدیوی آپارات با شناسه ${hash} پیدا نشد.`);
  const v = (await res.json())?.video;
  if (!v?.uid) throw new Error(`ویدیوی آپارات با شناسه ${hash} پیدا نشد.`);
  return { hash: v.uid, title: v.title, duration: Number(v.duration || 0), poster: v.small_poster || v.big_poster || "" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { links } = await req.json();
    const lines: string[] = (Array.isArray(links) ? links : [links])
      .flatMap((l: string) => String(l || "").split(/\s+/)).map((l: string) => l.trim()).filter(Boolean);
    if (!lines.length) return json({ error: "لینکی داده نشده است." }, 400);
    let title = "";
    const episodes: any[] = [];
    for (const link of lines) {
      const playlist = link.match(/aparat\.com\/playlist\/(\d+)/) || link.match(/[?&]playlist=(\d+)/);
      if (playlist) {
        const result = await playlistEpisodes(playlist[1]);
        title = title || result.title;
        episodes.push(...result.episodes);
        continue;
      }
      const video = link.match(/aparat\.com\/v\/([A-Za-z0-9]+)/) ||
        link.match(/videohash\/([A-Za-z0-9]+)/) || link.match(/aparat\.com\/embed\/([A-Za-z0-9]+)/);
      if (video) { episodes.push(await videoEpisode(video[1])); continue; }
      return json({ error: `این لینک آپارات شناخته نشد: ${link}` }, 400);
    }
    const unique = [...new Map(episodes.map((e) => [e.hash, e])).values()];
    if (!unique.length) return json({ error: "قسمتی در این لینک پیدا نشد." }, 400);
    return json({ title, episodes: unique });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "خطا در خواندن آپارات" }, 400);
  }
});
