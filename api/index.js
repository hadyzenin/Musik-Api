const YMusic = require("ytmusic-api");
const axios = require("axios");

const ytmusic = new YMusic();
let initialized = false;
async function init() {
  if (!initialized) { await ytmusic.initialize(); initialized = true; }
}

// yt-zmp - ESM, jadi harus dynamic import, jangan require di atas
async function getFromYtZmp(ytUrl) {
  try {
    const mod = await import("yt-zmp");
    const YouTube = mod.default || mod.YouTube || mod;

    // extract = cuma ambil metadata + formats, tanpa download file
    const info = await YouTube.extract(ytUrl);
    const formats = info?.formats || info?.result?.formats || [];

    // Cari audio only, urutan terbaik: mp3 / m4a / webm audio
    const audioOnly = formats.filter(f =>
      (f.url) && (f.mimeType?.includes("audio") || f.hasAudio && !f.hasVideo || f.audioOnly)
    );
    const best =
      audioOnly.find(f => f.mimeType?.includes("mp4") && f.audioBitrate >= 128) ||
      audioOnly.sort((a, b) => (b.audioBitrate || b.bitrate || 0) - (a.audioBitrate || a.bitrate || 0))[0] ||
      formats.find(f => f.url && f.hasAudio);

    if (!best?.url) {
      return { url: null, title: info?.title || null, error: "extract berhasil tapi gak ada format audio, total format: " + formats.length, raw: JSON.stringify(info)?.slice(0, 1000) };
    }

    return {
      url: best.url,
      title: info?.title || null,
      mime: best.mimeType || null,
      error: null,
      raw: null
    };
  } catch (e) {
    return { url: null, title: null, mime: null, error: "yt-zmp gagal: " + e.message, raw: null };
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
    const isDownload = req.query.download === "1" || req.query.mode === "download";

    // Cari lagu dulu pake ytmusic biar judul akurat
    const songs = await ytmusic.searchSongs(q);
    const song = songs[0];
    if (!song) return res.status(200).json({ status: false, query: q, message: "Lagu tidak ditemukan" });

    const ytUrl = `https://www.youtube.com/watch?v=${song.videoId}`;

    // 1. yt-zmp extract - ini yang utama, full, tanpa convert
    const zmp = await getFromYtZmp(ytUrl);
    let downloadUrl = zmp.url;
    let source = downloadUrl ? "yt-zmp-full" : "yt-zmp-gagal";

    // 2. Fallback Saavn
    if (!downloadUrl) {
      downloadUrl = await getFromSaavn(q);
      if (downloadUrl) source = "saavn-full";
    }

    // 3. Terakhir iTunes preview
    if (!downloadUrl) {
      try {
        const r = await axios.get(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=1`, { timeout: 10000 });
        downloadUrl = r.data?.results?.[0]?.previewUrl || null;
        if (downloadUrl) source = "itunes-preview-30detik";
      } catch (e) {}
    }

    // INI YANG LU MAU: kalau ?download=1, langsung redirect ke file MP3 nya, jadi HP langsung download
    if (isDownload && downloadUrl) {
      // Kasih nama file yang bagus biar gak jadi "videoplayback"
      const filename = `${song.name} - ${song.artist ? song.artist.name : "Unknown"}.mp3`.replace(/[\\/:*?"<>|]/g, "");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      return res.redirect(302, downloadUrl);
    }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      isFull: source.includes("full"),
      zmpError: zmp.error || null,
      zmpMime: zmp.mime || null,
      zmpRaw: zmp.raw || null,
      // Link langsung download, tinggal klik di HP
      directDownload: downloadUrl ? `${req.headers["x-forwarded-proto"] || "https"}://${req.headers.host}/hady?q=${encodeURIComponent(q)}&download=1` : null,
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
