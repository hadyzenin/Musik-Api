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

// 1. ytsave - pake dynamic import, karena dia ESM
async function getFromYtsave(ytUrl) {
  try {
    const mod = await import("ytsave");
    const ytsave = mod.default || mod;
    const keys = Object.keys(ytsave);

    // Coba semua bentuk exportnya
    const candidates = [];
    if (typeof ytsave === "function") candidates.push(ytsave);
    for (const name of ["download", "mp3", "audio", "getAudio", "downloadAudio", "getInfo", "default"]) {
      if (typeof ytsave[name] === "function") candidates.push(ytsave[name]);
    }
    // Kalau exportnya object { download: ... }
    if (ytsave.download && typeof ytsave.download === "object") {
      for (const k of Object.keys(ytsave.download)) {
        if (typeof ytsave.download[k] === "function") candidates.push(ytsave.download[k]);
      }
    }

    for (const fn of candidates) {
      try {
        const r = await fn(ytUrl);
        if (typeof r === "string" && r.startsWith("http")) return { url: r, error: null, keys };
        if (r?.url) return { url: r.url, error: null, keys };
        if (r?.downloadUrl) return { url: r.downloadUrl, error: null, keys };
        if (r?.audio) return { url: r.audio, error: null, keys };
        if (r?.data?.url) return { url: r.data.url, error: null, keys };
      } catch (e) { continue; }
    }
    return { url: null, error: "ytsave ke-load tapi gak ada fungsi yang return link. Keys: " + keys.join(","), keys };
  } catch (e) {
    return { url: null, error: "ytsave import gagal: " + e.message, keys: [] };
  }
}

// 2. API full lagu Indonesia - GiftedTech
async function getFromGifted(ytUrl) {
  try {
    const res = await axios.get(`https://api.giftedtech.web.id/api/download/ytmp3?apikey=gifted&url=${encodeURIComponent(ytUrl)}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      timeout: 30000
    });
    const d = res.data?.result || res.data?.data || res.data;
    const url = d?.download_url || d?.download || d?.url || d?.audio;
    if (url && url.startsWith("http")) return url;
    return null;
  } catch (e) { return null; }
}

// 3. API full lagu Indonesia - Ryzendesu
async function getFromRyzendesu(ytUrl) {
  try {
    const res = await axios.get(`https://api.ryzendesu.vip/api/downloader/ytmp3?url=${encodeURIComponent(ytUrl)}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      timeout: 30000
    });
    const d = res.data?.result || res.data?.data || res.data;
    const url = d?.download || d?.url || d?.audio || d?.downloadUrl;
    if (url && url.startsWith("http")) return url;
    return null;
  } catch (e) { return null; }
}

// 4. Saavn - full kalau ada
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
    return best?.url || null;
  } catch (e) { return null; }
}

// 5. Terakhir baru iTunes preview 30 detik
async function getFromItunes(q) {
  try {
    const res = await axios.get(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=1`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      timeout: 15000
    });
    return res.data?.results?.[0]?.previewUrl || null;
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

    // Urutan: ytsave (full) -> Gifted (full) -> Ryzendesu (full) -> Saavn (full) -> iTunes (30 detik)
    const ytsaveRes = await getFromYtsave(ytUrl);
    let downloadUrl = ytsaveRes.url;
    let source = "ytsave-full";

    if (!downloadUrl) { downloadUrl = await getFromGifted(ytUrl); source = "gifted-full"; }
    if (!downloadUrl) { downloadUrl = await getFromRyzendesu(ytUrl); source = "ryzendesu-full"; }
    if (!downloadUrl) { downloadUrl = await getFromSaavn(q); source = "saavn-full"; }
    if (!downloadUrl) { downloadUrl = await getFromItunes(q); source = "itunes-preview-30detik"; }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      isFull: source.includes("full"),
      ytsaveError: ytsaveRes.error || null,
      ytsaveKeys: ytsaveRes.keys || [],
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
