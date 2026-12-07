const YMusic = require("ytmusic-api");
const axios = require("axios");

const ytmusic = new YMusic();
let initialized = false;

async function init() {
  if (!initialized) {
    await ytmusic.initialize();
    initialized = true;
  }
}

async function getFromSaavn(q) {
  try {
    const res = await axios.get(`https://saavn.dev/api/search/songs?query=${encodeURIComponent(q)}&limit=1`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      timeout: 15000
    });
    const s = res.data?.data?.results?.[0];
    if (!s) return null;
    const dl = s.downloadUrl || [];
    const best = dl.find(x => x.quality === "320kbps") || dl[dl.length - 1];
    if (!best?.url) return null;
    return best.url;
  } catch (e) { return null; }
}

async function getFromItunes(q) {
  try {
    const res = await axios.get(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=1`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      timeout: 15000
    });
    const s = res.data?.results?.[0];
    if (!s?.previewUrl) return null;
    return s.previewUrl;
  } catch (e) { return null; }
}

// ytsave diload di dalam sini, dibungkus try/catch biar gak bikin 500
async function getFromYtsave(ytUrl) {
  try {
    const ytsave = require("ytsave");
    if (typeof ytsave === "function") {
      const r = await ytsave(ytUrl);
      if (typeof r === "string" && r.startsWith("http")) return { url: r, error: null };
      if (r?.url) return { url: r.url, error: null };
      if (r?.downloadUrl) return { url: r.downloadUrl, error: null };
    }
    for (const name of ["download", "mp3", "audio", "getAudio", "downloadAudio"]) {
      if (typeof ytsave[name] === "function") {
        const r = await ytsave[name](ytUrl);
        if (typeof r === "string" && r.startsWith("http")) return { url: r, error: null };
        if (r?.url) return { url: r.url, error: null };
        if (r?.downloadUrl) return { url: r.downloadUrl, error: null };
      }
    }
    return { url: null, error: "ytsave ke-load tapi gak ada fungsi yang cocok. Keys: " + Object.keys(ytsave).join(",") };
  } catch (e) {
    return { url: null, error: "ytsave crash: " + e.message };
  }
}

module.exports = async (req, res) => {
  try {
    await init();
    const q = req.query.q || "mangu";
    const songs = await ytmusic.searchSongs(q);
    const song = songs[0];
    if (!song) return res.status(200).json({ status: false, query: q, message: "Lagu tidak ditemukan" });

    const ytUrl = `https://www.youtube.com/watch?v=${song.videoId}`;
    const ytsaveRes = await getFromYtsave(ytUrl);
    let downloadUrl = ytsaveRes.url;
    let source = "ytsave";

    if (!downloadUrl) {
      downloadUrl = await getFromSaavn(q);
      source = "saavn-fallback";
    }
    if (!downloadUrl) {
      downloadUrl = await getFromItunes(q);
      source = "itunes-fallback";
    }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      ytsaveError: ytsaveRes.error || null,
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
