require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');

const notificationRoutes = require('./routes/notifications');
const announcementRoutes = require('./routes/announcements');
const pdfRoutes = require('./routes/pdf');
const projectRoutes = require('./routes/projects');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));

app.use('/notify/notifications', notificationRoutes);
app.use('/notify/announcements', announcementRoutes);
app.use('/notify/pdf', pdfRoutes);
app.use('/notify/projects', projectRoutes);

app.get('/', (req, res) => res.render('dashboard'));
app.get('/pengumuman/:projectId', (req, res) =>
  res.render('announcement', { projectId: req.params.projectId })
);
app.get('/admin', (req, res) => res.render('admin'));

app.get('/health', (req, res) => res.json({
  status: 'ok',
  service: 'kelompok5-notify',
  timestamp: new Date(),
  port: process.env.PORT || 8080,
}));

app.use((req, res) => res.status(404).json({ error: 'Route tidak ditemukan' }));
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error', message: err.message });
});

module.exports = app;
