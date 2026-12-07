const YMusic = require("ytmusic-api");
const axios = require("axios");

const ytmusic = new YMusic();
let initialized = false;
async function init() {
  if (!initialized) { await ytmusic.initialize(); initialized = true; }
}

async function tryJson(url, headers = {}) {
  try {
    const r = await axios.get(url, { headers: { "User-Agent": "Mozilla/5.0", ...headers }, timeout: 20000 });
    return r.data;
  } catch (e) { return null; }
}

// 1. COBALT - server luar, IP nya gak di-block YouTube, ini yang paling kuat buat full
async function getFromCobalt(ytUrl) {
  const instances = [
    "https://api.cobalt.tools/api/json",
    "https://cobalt.canine.tools/api/json",
    "https://cobalt.api.timelessnesses.me/api/json",
  ];
  for (const api of instances) {
    try {
      const r = await axios.post(api, {
        url: ytUrl,
        downloadMode: "audio",
        audioFormat: "mp3",
        filenameStyle: "basic"
      }, { headers: { "Content-Type": "application/json", "Accept": "application/json" }, timeout: 25000 });
      if (r.data?.url) return { url: r.data.url, from: api };
      if (r.data?.status === "stream" && r.data?.url) return { url: r.data.url, from: api };
    } catch (e) { continue; }
  }
  return { url: null, from: null };
}

// 2. SAAVN / JioSaavn - ini full, bukan dari YouTube, jadi gak kena block IP
async function getFromSaavn(q, artist) {
  const queries = [`${artist} ${q}`, q, `${q} ${artist}`];
  for (const query of queries) {
    try {
      const res = await axios.get(`https://saavn.dev/api/search/songs?query=${encodeURIComponent(query)}&limit=5`, {
        headers: { "User-Agent": "Mozilla/5.0" }, timeout: 15000
      });
      const list = res.data?.data?.results || [];
      for (const s of list) {
        const dl = s.downloadUrl || [];
        const best = dl.find(x => x.quality === "320kbps") || dl[dl.length - 1];
        if (best?.url) return best.url;
      }
    } catch (e) { continue; }
  }
  return null;
}

// 3. API downloader eksternal lain (backup kalau Cobalt down)
async function getFromExternalApi(ytUrl) {
  const apis = [
    `https://api.ryzendesu.vip/api/downloader/ytmp3?url=${encodeURIComponent(ytUrl)}`,
    `https://api.yanzbotz.my.id/api/downloader/ytmp3?url=${encodeURIComponent(ytUrl)}`,
    `https://api.vreden.my.id/api/ytmp3?url=${encodeURIComponent(ytUrl)}`,
  ];
  for (const api of apis) {
    const d = await tryJson(api);
    if (!d) continue;
    const url =
      d?.result?.download?.url ||
      d?.result?.downloadUrl ||
      d?.result?.url ||
      d?.download?.url ||
      d?.downloadUrl ||
      d?.url ||
      d?.data?.url ||
      null;
    // Pastikan bukan object error kayak vreden kemarin
    if (typeof url === "string" && url.startsWith("http")) return url;
  }
  return null;
}

module.exports = async (req, res) => {
  try {
    await init();
    const q = req.query.q || "mangu";
    const isDownload = req.query.download === "1" || req.query.mode === "download";

    const songs = await ytmusic.searchSongs(q);
    const song = songs[0];
    if (!song) return res.status(200).json({ status: false, query: q, message: "Lagu tidak ditemukan" });

    const ytUrl = `https://www.youtube.com/watch?v=${song.videoId}`;
    const artist = song.artist ? song.artist.name : "";

    // URUTAN BUAT FULL: Cobalt dulu -> Saavn -> API luar. JANGAN ADA yt-zmp / ytdl lagi.
    let downloadUrl = null;
    let source = "";

    const cobalt = await getFromCobalt(ytUrl);
    if (cobalt.url) { downloadUrl = cobalt.url; source = "cobalt-full"; }

    if (!downloadUrl) {
      downloadUrl = await getFromSaavn(q, artist);
      if (downloadUrl) source = "saavn-full";
    }

    if (!downloadUrl) {
      downloadUrl = await getFromExternalApi(ytUrl);
      if (downloadUrl) source = "external-full";
    }

    // Fallback PALING TERAKHIR, dan kita tandai jelas ini preview
    if (!downloadUrl) {
      try {
        const r = await axios.get(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=1`, { timeout: 10000 });
        downloadUrl = r.data?.results?.[0]?.previewUrl || null;
        if (downloadUrl) source = "itunes-preview-30detik";
      } catch (e) {}
    }

    if (isDownload && downloadUrl) {
      const filename = `${song.name} - ${artist}.mp3`.replace(/[\\/:*?"<>|]/g, "");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.redirect(302, downloadUrl);
    }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      isFull: source.includes("full"),
      // Kalau masih preview, kita kasih tau jujur, jangan dibohongin jadi full
      warning: source.includes("preview") ? "Masih preview 30 detik, semua server full lagi down / di-block. Coba lagi 1-2 menit." : null,
      directDownload: downloadUrl ? `https://${req.headers.host}/hady?q=${encodeURIComponent(q)}&download=1` : null,
      songs: [{
        videoId: song.videoId,
        name: song.name,
        title: song.name,
        artist: artist,
        duration: song.duration,
        thumbnail: song.thumbnails?.length ? song.thumbnails[song.thumbnails.length - 1].url : "",
        url: `https://music.youtube.com/watch?v=${song.videoId}`,
        downloadUrl: downloadUrl,
        audioUrl: downloadUrl,
        download: downloadUrl
      }]
    });
  } catch (err) {
    return res.status(200).json({ status: false, error: err.message });
  }
};
