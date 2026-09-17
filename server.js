const express = require('express');
const fs = require('fs');
const path = require('path');
const app = express();

app.use(express.static('public'));

// API Endpoint: Get catalog of all Anime, Seasons, and Episodes
app.get('/api/catalog', (req, res) => {
  const videosDir = path.join(__dirname, 'videos');
  
  if (!fs.existsSync(videosDir)) {
    return res.json([]);
  }

  const catalog = [];
  const shows = fs.readdirSync(videosDir);

  shows.forEach(showName => {
    const showPath = path.join(videosDir, showName);
    if (fs.statSync(showPath).isDirectory()) {
      const showData = { title: showName, seasons: [] };
      const seasons = fs.readdirSync(showPath);

      seasons.forEach(seasonName => {
        const seasonPath = path.join(showPath, seasonName);
        if (fs.statSync(seasonPath).isDirectory()) {
          const episodes = fs.readdirSync(seasonPath).filter(file => file.endsWith('.mp4'));
          showData.seasons.push({ season: seasonName, episodes });
        }
      });
      catalog.push(showData);
    }
  });

  res.json(catalog);
});

// Stream specific episode by video path parameter
app.get('/stream', (req, res) => {
  const videoRelPath = req.query.file; // e.g. "Naruto/Season 1/Episode 01.mp4"
  if (!videoRelPath) return res.status(400).send("Missing video path");

  const videoPath = path.join(__dirname, 'videos', videoRelPath);
  if (!fs.existsSync(videoPath)) return res.status(404).send("Episode not found");

  const stat = fs.statSync(videoPath);
  const fileSize = stat.size;
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunksize = (end - start) + 1;

    const file = fs.createReadStream(videoPath, { start, end });
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': 'video/mp4',
    });
    file.pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': fileSize, 'Content-Type': 'video/mp4' });
    fs.createReadStream(videoPath).pipe(res);
  }
});

app.listen(3000, () => {
  console.log('Anime Hub running at http://localhost:3000');
});