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
    "https://pipedapi.adminforge.de",
    "https://pipedapi.leptons.xyz",
    "https://pipedapi-libre.kavin.rocks"
  ];

  for (const base of pipedInstances) {
    try {
      const res = await axios.get(`${base}/streams/${videoId}`, {
        headers: { "User-Agent": "Mozilla/5.0" },
        timeout: 15000
      });

      const audioStreams = res.data?.audioStreams || [];
      if (!audioStreams.length) continue;

      audioStreams.sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
      const best = audioStreams.find(a => a.mimeType && a.mimeType.includes("audio/mp4"))
        || audioStreams.find(a => a.mimeType && a.mimeType.includes("audio/webm"))
        || audioStreams[0];

      if (best && best.url && best.url.startsWith("http")) {
        return { url: best.url, source: base };
      }
    } catch (e) {
      continue;
    }
  }
  return { url: null, source: null };
}

module.exports = async (req, res) => {
  try {
    await init();

    const q = req.query.q || "Tidak akan pernah menyerahkanmu";
    const limit = parseInt(req.query.limit || "5");

    const songs = await ytmusic.searchSongs(q);

    const result = [];
    for (const song of songs.slice(0, limit)) {
      const dl = await getDownloadUrl(song.videoId);

      result.push({
        videoId: song.videoId,
        name: song.name,
        title: song.name,
        artist: song.artist ? song.artist.name : "",
        artists: song.artists ? song.artists.map(a => a.name) : [],
        album: song.album ? song.album.name : "",
        duration: song.duration,
        thumbnails: song.thumbnails,
        thumbnail: song.thumbnails && song.thumbnails.length ? song.thumbnails[song.thumbnails.length - 1].url : "",
        url: `https://music.youtube.com/watch?v=${song.videoId}`,
        downloadUrl: dl.url,
        audioUrl: dl.url,
        download: dl.url,
        source: dl.source
      });
    }

    return res.status(200).json({
      status: true,
      query: q,
      songs: result
    });

  } catch (err) {
    return res.status(500).json({
      status: false,
      error: err.message
    });
  }
};
