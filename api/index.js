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

async function getDownloadUrl(videoId) {
  const pipedInstances = [
    "https://pipedapi.kavin.rocks",
    "https://pipedapi.adminforge.de"
  ];

  for (const base of pipedInstances) {
    try {
      const res = await axios.get(`${base}/streams/${videoId}`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        timeout: 8000
      });

      const audioStreams = res.data?.audioStreams || [];
      if (!audioStreams.length) continue;

      audioStreams.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      const best = audioStreams.find(a => a.mimeType && a.mimeType.includes("audio/mp4"))
        || audioStreams[0];

      if (best && best.url && best.url.startsWith("http")) {
        return best.url;
      }
    } catch (e) {
      continue;
    }
  }
  return null;
}

module.exports = async (req, res) => {
  try {
    await init();

    const q = req.query.q || "mangu";

    const songs = await ytmusic.searchSongs(q);
    const song = songs[0];

    if (!song) {
      return res.status(200).json({ status: false, query: q, message: "Lagu tidak ditemukan" });
    }

    const downloadUrl = await getDownloadUrl(song.videoId);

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
          url: `https://music.youtube.com/watch?v=${song.videoId}`,
          downloadUrl: downloadUrl,
          audioUrl: downloadUrl,
          download: downloadUrl
        }
      ]
    });

  } catch (err) {
    return res.status(500).json({
      status: false,
      error: err.message
    });
  }
};
