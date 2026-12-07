const YMusic = require("ytmusic-api");
const axios = require("axios");

const ytmusic = new YMusic();
let initialized = false;
async function init() {
  if (!initialized) { await ytmusic.initialize(); initialized = true; }
}

// denethdev-ytmp3 - diload di dalam fungsi biar kalau dia crash, API gak ikut 500
async function getFromDeneth(ytUrl) {
  try {
    const ddownr = require("denethdev-ytmp3");
    const result = await ddownr.download(ytUrl, "mp3");

    // Bongkar semua kemungkinan bentuk return nya
    const url =
      result?.downloadUrl ||
      result?.download_url ||
      result?.download ||
      result?.url ||
      result?.link ||
      result?.result?.downloadUrl ||
      result?.result?.url ||
      null;

    return {
      url,
      error: url ? null : "deneth return tapi gak ada downloadUrl",
      raw: (() => { try { return JSON.stringify(result)?.slice(0, 2000); } catch (e) { return String(result)?.slice(0, 2000); } })()
    };
  } catch (e) {
    return { url: null, error: "deneth gagal: " + e.message, raw: null };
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

    // 1. denethdev-ytmp3 - ini yang utama, full
    const deneth = await getFromDeneth(ytUrl);
    let downloadUrl = deneth.url;
    let source = downloadUrl ? "deneth-full" : "deneth-gagal";

    // 2. Fallback Saavn kalau deneth gagal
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
      denethError: deneth.error || null,
      denethRaw: deneth.raw || null,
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
