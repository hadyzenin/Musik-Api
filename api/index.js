const YMusic = require("ytmusic-api");

const ytmusic = new YMusic();
let initialized = false;

async function init() {
  if (!initialized) {
    await ytmusic.initialize();
    initialized = true;
  }
}

module.exports = async (req, res) =>const YMusic = require("ytmusic-api");
const axios = require("axios");

// Coba load ytsave dengan semua cara, karena docs nya gak jelas
let ytsave = null;
try { ytsave = require("ytsave"); } catch (e) { ytsave = null; }

const ytmusic = new YMusic();
let initialized = false;
async function init() {
  if (!initialized) {
    await ytmusic.initialize();
    initialized = true;
  }
}

// Fallback biar gak null - Saavn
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

// Coba semua kemungkinan fungsi ytsave
async function getFromYtsave(videoId, ytUrl) {
  if (!ytsave) return { url: null, error: "ytsave tidak ke-install" };
  const keys = Object.keys(ytsave);
  try {
    // Kemungkinan 1: ytsave(url) langsung return link
    if (typeof ytsave === "function") {
      const r = await ytsave(ytUrl);
      if (typeof r === "string" && r.startsWith("http")) return { url: r, error: null };
      if (r?.url) return { url: r.url, error: null };
      if (r?.downloadUrl) return { url: r.downloadUrl, error: null };
    }
    // Kemungkinan 2: ytsave.download / ytsave.mp3 / ytsave.audio
    for (const fnName of ["download", "mp3", "audio", "getAudio", "downloadAudio", "getDownloadUrl"]) {
      if (typeof ytsave[fnName] === "function") {
        const r = await ytsave[fnName](ytUrl);
        if (typeof r === "string" && r.startsWith("http")) return { url: r, error: null };
        if (r?.url) return { url: r.url, error: null };
        if (r?.downloadUrl) return { url: r.downloadUrl, error: null };
        if (r?.audio) return { url: r.audio, error: null };
      }
    }
    // Kemungkinan 3: ytsave.getInfo
    if (typeof ytsave.getInfo === "function") {
      const info = await ytsave.getInfo(ytUrl);
      const formats = info?.formats || info?.audioFormats || [];
      const audio = formats.filter(f => f.mimeType?.includes("audio") || f.url);
      if (audio[0]?.url) return { url: audio[0].url, error: null };
    }
    return { url: null, error: `ytsave ke-load tapi gak ada fungsi yang cocok. Keys: ${keys.join(",") || "kosong"}` };
  } catch (e) {
    return { url: null, error: e.message };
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

    // 1. Coba ytsave dulu sesuai permintaan lu
    const ytsaveRes = await getFromYtsave(song.videoId, ytUrl);
    let downloadUrl = ytsaveRes.url;
    let source = "ytsave";
    let ytsaveError = ytsaveRes.error;

    // 2. Kalau ytsave gagal / null, jangan biarin null, ambil dari Saavn
    if (!downloadUrl) {
      downloadUrl = await getFromSaavn(q);
      source = "saavn-fallback";
    }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      ytsaveError: ytsaveError || null,
      ytsaveKeys: ytsave ? Object.keys(ytsave) : [],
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
};const YMusic = require("ytmusic-api");
const axios = require("axios");

// Coba load ytsave dengan semua cara, karena docs nya gak jelas
let ytsave = null;
try { ytsave = require("ytsave"); } catch (e) { ytsave = null; }

const ytmusic = new YMusic();
let initialized = false;
async function init() {
  if (!initialized) {
    await ytmusic.initialize();
    initialized = true;
  }
}

// Fallback biar gak null - Saavn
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

// Coba semua kemungkinan fungsi ytsave
async function getFromYtsave(videoId, ytUrl) {
  if (!ytsave) return { url: null, error: "ytsave tidak ke-install" };
  const keys = Object.keys(ytsave);
  try {
    // Kemungkinan 1: ytsave(url) langsung return link
    if (typeof ytsave === "function") {
      const r = await ytsave(ytUrl);
      if (typeof r === "string" && r.startsWith("http")) return { url: r, error: null };
      if (r?.url) return { url: r.url, error: null };
      if (r?.downloadUrl) return { url: r.downloadUrl, error: null };
    }
    // Kemungkinan 2: ytsave.download / ytsave.mp3 / ytsave.audio
    for (const fnName of ["download", "mp3", "audio", "getAudio", "downloadAudio", "getDownloadUrl"]) {
      if (typeof ytsave[fnName] === "function") {
        const r = await ytsave[fnName](ytUrl);
        if (typeof r === "string" && r.startsWith("http")) return { url: r, error: null };
        if (r?.url) return { url: r.url, error: null };
        if (r?.downloadUrl) return { url: r.downloadUrl, error: null };
        if (r?.audio) return { url: r.audio, error: null };
      }
    }
    // Kemungkinan 3: ytsave.getInfo
    if (typeof ytsave.getInfo === "function") {
      const info = await ytsave.getInfo(ytUrl);
      const formats = info?.formats || info?.audioFormats || [];
      const audio = formats.filter(f => f.mimeType?.includes("audio") || f.url);
      if (audio[0]?.url) return { url: audio[0].url, error: null };
    }
    return { url: null, error: `ytsave ke-load tapi gak ada fungsi yang cocok. Keys: ${keys.join(",") || "kosong"}` };
  } catch (e) {
    return { url: null, error: e.message };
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

    // 1. Coba ytsave dulu sesuai permintaan lu
    const ytsaveRes = await getFromYtsave(song.videoId, ytUrl);
    let downloadUrl = ytsaveRes.url;
    let source = "ytsave";
    let ytsaveError = ytsaveRes.error;

    // 2. Kalau ytsave gagal / null, jangan biarin null, ambil dari Saavn
    if (!downloadUrl) {
      downloadUrl = await getFromSaavn(q);
      source = "saavn-fallback";
    }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      ytsaveError: ytsaveError || null,
      ytsaveKeys: ytsave ? Object.keys(ytsave) : [],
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
}; {
  try {
    await init();
    const q = req.query.q || "mangu";
    const songs = await ytmusic.searchSongs(q);
    const song = songs[0];

    if (!song) {
      return res.status(200).json({ status: false, query: q, message: "Lagu tidak ditemukan" });
    }

    return res.status(200).json({
      status: true,
      query: q,
      songs: [
        {
          videoId: song.videoId,
          name: song.name,
          title: song.name,
          artist: song.artist ? song.artist.name : "",
          duration: song.duration,
          thumbnail: song.thumbnails && song.thumbnails.length ? song.thumbnails[song.thumbnails.length - 1].url : "",
          url: `https://music.youtube.com/watch?v=${song.videoId}`
        }
      ]
    });
  } catch (err) {
    return res.status(500).json({ status: false, error: err.message });
  }
};
