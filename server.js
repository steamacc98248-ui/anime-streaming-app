const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static('public'));

// Dynamic catalog reader for local videos folder
app.get('/api/catalog', (req, res) => {
  const videosDir = path.join(__dirname, 'videos');
  
  if (!fs.existsSync(videosDir)) {
    return res.json([]);
  }

  const catalog = [];
  const shows = fs.readdirSync(videosDir);

  shows.forEach(show => {
    const showPath = path.join(videosDir, show);
    if (fs.statSync(showPath).isDirectory()) {
      const seasonsData = [];
      const seasons = fs.readdirSync(showPath);

      seasons.forEach(season => {
        const seasonPath = path.join(showPath, season);
        if (fs.statSync(seasonPath).isDirectory()) {
          const episodes = fs.readdirSync(seasonPath).filter(file => file.endsWith('.mp4'));
          seasonsData.push({ season, episodes });
        }
      });

      catalog.push({ title: show, seasons: seasonsData });
    }
  });

  res.json(catalog);
});

// Stream local video files
app.get('/stream', (req, res) => {
  const fileRelPath = req.query.file;
  if (!fileRelPath) return res.status(400).send('Missing file path');
  
  const absolutePath = path.join(__dirname, 'videos', fileRelPath);
  res.sendFile(absolutePath);
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));