const YMusic = require("ytmusic-api");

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
