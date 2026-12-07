const YMusic = require("ytmusic-api");
const yt = require("@vreden/youtube_scraper");
const axios = require("axios");

const ytmusic = new YMusic();
let initialized = false;
async function init() {
  if (!initialized) { await ytmusic.initialize(); initialized = true; }
}

async function tryVreden(ytUrl) {
  const errors = [];
  // Coba semua bitrate, karena 128 sering Converting error
  for (const bitrate of [128, 64, 192, 320]) {
    try {
      const res = await yt.ytmp3(ytUrl, bitrate);
      const dl = res?.download;
      // YANG BENER: download harus status true + ada url
      if (dl?.status === true && dl?.url) {
        return { url: dl.url, bitrate, raw: res, error: null };
      }
      errors.push(`bitrate ${bitrate}: ${dl?.message || "no url"}`);
    } catch (e) {
      errors.push(`bitrate ${bitrate}: ${e.message}`);
    }
  }

  // Kalau semua ytmp3 gagal, coba ytmp4 kualitas paling rendah (360) terus ambil audionya
  try {
    if (typeof yt.ytmp4 === "function") {
      const res = await yt.ytmp4(ytUrl, "360");
      const dl = res?.download || res?.result?.download;
      if (dl?.status === true && dl?.url) {
        return { url: dl.url, bitrate: "ytmp4-360", raw: res, error: null };
      }
      errors.push(`ytmp4: ${dl?.message || "no url"}`);
    }
  } catch (e) {
    errors.push(`ytmp4: ${e.message}`);
  }

  return { url: null, bitrate: null, raw: null, error: errors.join(" | ") };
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

    const vreden = await tryVreden(ytUrl);
    let downloadUrl = vreden.url;
    let source = vreden.url ? `vreden-full-${vreden.bitrate}` : "vreden-gagal";

    if (!downloadUrl) {
      downloadUrl = await getFromSaavn(q);
      if (downloadUrl) source = "saavn-full";
    }

    return res.status(200).json({
      status: true,
      query: q,
      source: source,
      isFull: !!downloadUrl,
      vredenError: vreden.error || null,
      vredenBitrate: vreden.bitrate || null,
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
