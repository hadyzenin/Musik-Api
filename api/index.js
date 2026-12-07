const YMusic = require("ytmusic-api");
const axios = require("axios");

const ytmusic = new YMusic();
let initialized = false;
async function init() {
  if (!initialized) { await ytmusic.initialize(); initialized = true; }
}

// yt-downld - diload di dalam fungsi biar kalau dia crash, API gak ikut 500
async function getFromYtDownld(ytUrl) {
  try {
    const { ytmp3 } = require("yt-downld");
    const result = await ytmp3(ytUrl);

    // Bongkar semua kemungkinan bentuk return nya
    const url =
      result?.url ||
      result?.download ||
      result?.downloadUrl ||
      result?.link ||
      result?.result?.url ||
      result?.result?.download ||
      result?.data?.url ||
      null;

    return {
      url,
      title: result?.title || result?.result?.title || null,
      error: url ? null : "yt-downld return tapi gak ada url",
      raw: (() => { try { return JSON.stringify(result)?.slice(0, 2000); } catch (e) { return String(result)?.slice(0, 2000); } })()
    };
  } catch (e) {
    return { url: null, title: null, error: "yt-downld gagal: " + e.message, raw: null };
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

    // 1. yt-downld ytmp3 - ini yang utama, full
    const downld = await getFromYtDownld(ytUrl);
    let downloadUrl = downld.url;
    let source = downloadUrl ? "yt-downld-full" : "yt-downld-gagal";

    // 2. Fallback Saavn kalau yt-downld gagal
    if (!downloadUrl) {
      downloadUrl = await getFromSaavn(q);
      if (downloadUrl) source = "saavn-full";
    }

    // 3. Terakhir iTunes preview biar gak kosong
    if (!downloadUrl) {
      try {
        const r = await axios.get(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=1`, { timeout: 10000 });
        downloadUrl = r.data?.results?.[0]?.previewUrl || null;
        if (downloadUrl) source = "itunes-preview-30detik";
      } catch (e) {}
    }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      isFull: source.includes("full"),
      downldError: downld.error || null,
      downldRaw: downld.raw || null,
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
    return res.status(200).json({ status: false, error: err.message });
  }
};
