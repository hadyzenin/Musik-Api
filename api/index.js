const YMusic = require("ytmusic-api");
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const os = require("os");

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
      headers: { "User-Agent": "Mozilla/5.0" }, timeout: 15000
    });
    const s = res.data?.data?.results?.[0];
    if (!s) return null;
    const dl = s.downloadUrl || [];
    const best = dl.find(x => x.quality === "320kbps") || dl[dl.length - 1];
    return best?.url || null;
  } catch (e) { return null; }
}

async function getFromGifted(ytUrl) {
  try {
    const res = await axios.get(`https://api.giftedtech.web.id/api/download/ytmp3?apikey=gifted&url=${encodeURIComponent(ytUrl)}`, {
      headers: { "User-Agent": "Mozilla/5.0" }, timeout: 30000
    });
    const d = res.data?.result || res.data?.data || res.data;
    return d?.download_url || d?.download || d?.url || d?.audio || null;
  } catch (e) { return null; }
}

// ytsave - downloadVideo(url, outputPath) - dia nyimpen file, bukan return link
async function downloadWithYtsave(ytUrl, outPath) {
  try {
    const mod = await import("ytsave");
    const ytsave = mod.default || mod;
    const fn = ytsave.downloadVideo;

    // Coba 3 bentuk panggil yang paling umum di package ini
    const attempts = [
      () => fn(ytUrl, outPath),
      () => fn(ytUrl, { output: outPath }),
      () => fn(ytUrl, { path: outPath, outputPath: outPath }),
      () => fn({ url: ytUrl, output: outPath }),
      () => fn(ytUrl, outPath, { quality: "audio" }),
    ];

    for (const attempt of attempts) {
      try {
        // Hapus file lama kalau ada
        try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch (e) {}
        const r = await attempt();
        // Cek apakah file ke-buat
        if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1000) {
          return { ok: true, path: outPath, result: typeof r };
        }
        // Kadang dia return path file
        if (typeof r === "string" && fs.existsSync(r) && fs.statSync(r).size > 1000) {
          return { ok: true, path: r, result: "path-string" };
        }
        if (r?.path && fs.existsSync(r.path)) return { ok: true, path: r.path, result: "obj-path" };
        if (r?.filePath && fs.existsSync(r.filePath)) return { ok: true, path: r.filePath, result: "obj-filePath" };
      } catch (e) { continue; }
    }
    return { ok: false, error: "downloadVideo dipanggil 5 cara, tapi file gak ke-buat di /tmp" };
  } catch (e) {
    return { ok: false, error: "import ytsave gagal: " + e.message };
  }
}

module.exports = async (req, res) => {
  try {
    await init();
    const q = req.query.q || "mangu";
    const format = req.query.format || "json";

    const songs = await ytmusic.searchSongs(q);
    const song = songs[0];
    if (!song) return res.status(200).json({ status: false, message: "Lagu tidak ditemukan" });

    const ytUrl = `https://www.youtube.com/watch?v=${song.videoId}`;

    // MODE 1: Langsung download MP3 full pake ytsave
    if (format === "mp3" || format === "file" || format === "audio") {
      const outPath = path.join(os.tmpdir(), `lagu_${Date.now()}.mp3`);
      const ytsaveRes = await downloadWithYtsave(ytUrl, outPath);

      if (ytsaveRes.ok) {
        const buffer = fs.readFileSync(ytsaveRes.path);
        res.setHeader("Content-Type", "audio/mpeg");
        res.setHeader("Content-Disposition", `attachment; filename="${song.name}.mp3"`);
        res.setHeader("Content-Length", buffer.length);
        return res.send(buffer);
      }

      // Kalau ytsave gagal, coba redirect ke link full lain
      const giftedUrl = await getFromGifted(ytUrl);
      if (giftedUrl) return res.redirect(giftedUrl);
      const saavnUrl = await getFromSaavn(q);
      if (saavnUrl) return res.redirect(saavnUrl);

      return res.status(500).json({ status: false, ytsaveError: ytsaveRes.error, message: "ytsave gagal, dan fallback full juga gagal" });
    }

    // MODE 2: JSON biasa - kasih link file ytsave nya
    const fileUrl = `https://hady-six.vercel.app/hady?q=${encodeURIComponent(q)}&format=mp3`;
    return res.status(200).json({
      status: true,
      query: q,
      source: "ytsave-file",
      isFull: true,
      note: "ytsave itu download file, bukan kasih link. Buka downloadUrl ini buat dapet MP3 full",
      songs: [{
        videoId: song.videoId,
        name: song.name,
        title: song.name,
        artist: song.artist ? song.artist.name : "",
        duration: song.duration,
        thumbnail: song.thumbnails?.length ? song.thumbnails[song.thumbnails.length - 1].url : "",
        url: `https://music.youtube.com/watch?v=${song.videoId}`,
        downloadUrl: fileUrl,
        audioUrl: fileUrl,
        download: fileUrl
      }]
    });
  } catch (err) {
    return res.status(500).json({ status: false, error: err.message });
  }
};
