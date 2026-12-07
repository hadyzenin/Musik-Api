const YMusic = require("ytmusic-api");
const { Ytdl } = require("@distube/ytdl-core");
const axios = require("axios");

const ytmusic = new YMusic();
const ytdl = new Ytdl();
let initialized = false;
async function init() {
  if (!initialized) { await ytmusic.initialize(); initialized = true; }
}

// Ambil audio langsung dari YouTube, tanpa converter
async function getDirectAudio(ytUrl) {
  try {
    const info = await ytdl.getInfo(ytUrl);
    const formats = info.formats || info.formats?.filter ? info.formats : [];

    // Cari audio only, urutan terbaik: 251 (webm 160k) -> 140 (m4a 128k) -> 139 (m4a 48k)
    const pick = (itag) => formats.find(f => f.itag == itag && f.url);
    const best =
      pick(251) ||
      pick(140) ||
      pick(271) ||
      formats.find(f => f.hasAudio && !f.hasVideo && f.url) ||
      formats.find(f => f.hasAudio && f.url);

    if (!best?.url) return { url: null, error: "gak ada format audio, total format: " + formats.length };
    return { url: best.url, error: null, itag: best.itag, mime: best.mimeType };
  } catch (e) {
    return { url: null, error: "ytdl getInfo gagal: " + e.message };
  }
}

async function getFromSaavn(q) {
  try {
    const res = await axios.get(`https://saavn.dev/api/search/songs?query=${encodeURIComponent(q)}&limit=1`, {
      headers: { "User-Agent": "Mozilla/5.0" }, timeout: 15000
    });
    const s = res.data?.data?.results?.[0];
    if (!s) return null;
    const dl = s.downloadUrl || [];
    const best = dl.find(x => x.quality === "320kbps") || dl[dl.length - 1];
    return best?.url || null;
  } catch (e) { return null; }
}

module.exports = async (req, res) => {
  try {
    await init();
    const q = req.query.q || "mangu";
    const songs = await ytmusic.searchSongs(q);
    const song = songs[0];
    if (!song) return res.status(200).json({ status: false, query: q, message: "Lagu tidak ditemukan" });

    const ytUrl = `https://www.youtube.com/watch?v=${song.videoId}`;

    // 1. Coba direct audio YouTube dulu - ini full, tanpa convert
    const direct = await getDirectAudio(ytUrl);
    let downloadUrl = direct.url;
    let source = direct.url ? `ytdl-direct-full-itag${direct.itag}` : "ytdl-gagal";

    // 2. Kalau YouTube block IP Vercel, fallback Saavn
    if (!downloadUrl) {
      downloadUrl = await getFromSaavn(q);
      if (downloadUrl) source = "saavn-full";
    }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      isFull: !!downloadUrl,
      ytdlError: direct.error || null,
      ytdlMime: direct.mime || null,
      note: downloadUrl ? "Link ini audio full, bukan preview. Tapi link YouTube bisa expired dalam beberapa jam, jadi jangan di-cache lama." : null,
      songs: [{
        videoId: song.videoId,
        name: song.name,
        title: song.name,
        artist: song.artist ? song.artist.name : "",
        duration: song.duration,
        thumbnail: song.thumbnails?.length ? song.thumbnails[song.thumbnails.length - 1].url : "",
        url: `https://music.youtube.com/watch?v=${song.videoId}`,
        downloadUrl: downloadUrl,
        audioUrl: downloadUrl,
        download: downloadUrl
      }]
    });
  } catch (err) {
    return res.status(500).json({ status: false, error: err.message });
  }
};
