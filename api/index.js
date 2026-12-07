const YMusic = require("ytmusic-api");
const ytdl = require("@distube/ytdl-core");

const ytmusic = new YMusic();
let initialized = false;

async function init() {
  if (!initialized) {
    await ytmusic.initialize();
    initialized = true;
  }
}

async function getDownloadUrl(videoId) {
  const info = await ytdl.getInfo(`https://music.youtube.com/watch?v=${videoId}`);
  const formats = ytdl.filterFormats(info.formats, "audioonly");
  formats.sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0));
  const best = formats.find(f => f.mimeType && f.mimeType.includes("audio/mp4"))
    || formats.find(f => f.mimeType && f.mimeType.includes("audio/webm"))
    || formats[0];
  return best ? best.url : null;
}

module.exports = async (req, res) => {
  try {
    await init();

    const q = req.query.q || "Tidak akan pernah menyerahkanmu";
    const limit = parseInt(req.query.limit || "5");

    const songs = await ytmusic.searchSongs(q);

    const result = [];
    for (const song of songs.slice(0, limit)) {
      let downloadUrl = null;
      try {
        downloadUrl = await getDownloadUrl(song.videoId);
      } catch (e) {
        downloadUrl = null;
      }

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
        downloadUrl: downloadUrl,
        audioUrl: downloadUrl,
        download: downloadUrl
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
