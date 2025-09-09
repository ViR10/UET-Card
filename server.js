const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const GridFSBucket = require('mongodb').GridFSBucket;
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors({
    origin: [
        'http://localhost:3000',
        'https://your-frontend.netlify.app', // Replace with your Netlify URL
        /\.netlify\.app$/
    ],
    credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// MongoDB Connection with proper error handling
mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/student-id-system', {
    useNewUrlParser: true,
    useUnifiedTopology: true,
})
.then(() => {
    console.log('MongoDB Connected:', process.env.NODE_ENV === 'production' ? 'Atlas Cloud' : 'Local');
    // Initialize GridFS after connection
    const conn = mongoose.connection;
    global.gfs = new GridFSBucket(conn.db, { bucketName: 'uploads' });
})
.catch(err => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
});

// Models
const Student = require('./models/Student');
const Admin = require('./models/Admin');

// Import routes
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const adminRoutes = require('./routes/admin');
const fileRoutes = require('./routes/files');

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/files', fileRoutes);

// Health check endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Student ID Card Management System API 🚀',
        status: 'Running',
        environment: process.env.NODE_ENV || 'development',
        version: '1.0.0'
    });
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Error:', error);
    res.status(error.status || 500).json({
        error: error.message || 'Internal Server Error',
        ...(process.env.NODE_ENV === 'development' && { stack: error.stack })
    });
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📱 Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
