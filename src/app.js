const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const { openDownloadStreamById, findFileById } = require('./utils/gridfs');

// Import routes
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/student');
const adminRoutes = require('./routes/admin');

const app = express();

// Security middleware
app.use(helmet({
    contentSecurityPolicy: false
}));

// CORS configuration
app.use(cors({
    origin: process.env.NODE_ENV === 'production' 
        ? ['https://yourdomain.com'] 
        : ['http://localhost:3000', 'http://localhost:3001'],
    credentials: true
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100,
    message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
if (process.env.NODE_ENV === 'development') {
    app.use(morgan('dev'));
}

// Cookie parser (for JWT in cookies)
app.use(cookieParser());

// Static files
app.use(express.static(path.join(__dirname, '../public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/admin', adminRoutes);

// Stream files from MongoDB GridFS (public route to allow <img> usage)
app.get('/api/files/:id', async (req, res) => {
    try {
        // Validate ObjectId format
        if (!/^[0-9a-fA-F]{24}$/.test(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid file ID format' });
        }
        
        const file = await findFileById(req.params.id);
        if (!file) {
            return res.status(404).json({ success: false, message: 'File not found' });
        }
        
        // Set appropriate headers
        if (file.contentType) {
            res.set('Content-Type', file.contentType);
        } else {
            res.set('Content-Type', 'image/jpeg'); // default for profile photos
        }
        res.set('Cache-Control', 'public, max-age=3600'); // 1 hour cache
        
        const stream = openDownloadStreamById(req.params.id);
        stream.on('error', (err) => {
            console.error('GridFS stream error:', err);
            if (!res.headersSent) {
                res.status(404).json({ success: false, message: 'File stream error' });
            }
        });
        stream.pipe(res);
    } catch (err) {
        console.error('File serving error:', err);
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: 'Server error serving file' });
        }
    }
});

// Serve uploaded files (legacy, kept for backward compatibility if any)
app.use('/uploads', express.static(path.join(process.cwd(), 'public', 'uploads')));

// Serve HTML pages
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/login.html'));
});

app.get('/register', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/register.html'));
});

app.get('/student/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/student-dashboard.html'));
});

app.get('/admin/dashboard', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/admin-dashboard.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    
    // Mongoose validation error
    if (err.name === 'ValidationError') {
        const errors = Object.values(err.errors).map(val => val.message);
        return res.status(400).json({
            success: false,
            message: 'Validation Error',
            errors
        });
    }
    
    // Mongoose duplicate key error
    if (err.code === 11000) {
        const field = Object.keys(err.keyValue);
        return res.status(409).json({
            success: false,
            message: `${field} already exists`
        });
    }
    
    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        return res.status(401).json({
            success: false,
            message: 'Invalid token'
        });
    }
    
    res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
});

// Handle 404 - FIXED: Removed the problematic '*' route
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'Route not found'
    });
});

module.exports = app;
