const YMusic = require("ytmusic-api");
const yt = require("@vreden/youtube_scraper");

const ytmusic = new YMusic();
let initialized = false;

async function init() {
  if (!initialized) {
    await ytmusic.initialize();
    initialized = true;
  }
}

module.exports = async (req, res) => {
  try {
    await init();
    const q = req.query.q || "mangu";
    const bitrate = parseInt(req.query.bitrate) || 128;

    // Cari lagu dulu pake ytmusic biar judul / artis akurat
    const songs = await ytmusic.searchSongs(q);
    const song = songs[0];
    if (!song) return res.status(200).json({ status: false, query: q, message: "Lagu tidak ditemukan" });

    const ytUrl = `https://www.youtube.com/watch?v=${song.videoId}`;

    // Download audio as MP3 pake @vreden/youtube_scraper
    // ytmp3(url, 128) -> return { status, result: { title, download: { url } } }
    let vredenRes = null;
    let vredenError = null;
    try {
      vredenRes = await yt.ytmp3(ytUrl, bitrate);
    } catch (e) {
      vredenError = e.message;
    }

    // Bongkar semua kemungkinan bentuk return nya, biar gak null lagi
    const r = vredenRes?.result || vredenRes?.data || vredenRes || {};
    const downloadUrl =
      r?.download?.url ||
      r?.download ||
      r?.url ||
      r?.audio ||
      r?.link ||
      vredenRes?.download?.url ||
      vredenRes?.download ||
      vredenRes?.url ||
      null;

    const isFull = !!downloadUrl;

    return res.status(200).json({
      status: true,
      query: q,
      source: isFull ? "vreden-full" : "vreden-gagal",
      isFull: isFull,
      vredenError: vredenError || null,
      vredenRaw: (() => {
        try { return JSON.stringify(vredenRes)?.slice(0, 2000); } catch (e) { return String(vredenRes)?.slice(0, 2000); }
      })(),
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
