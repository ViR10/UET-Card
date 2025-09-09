const multer = require('multer');
const path = require('path');

// Use memory storage so we can push the buffer into MongoDB GridFS
const storage = multer.memoryStorage();

// File filter
const fileFilter = (req, file, cb) => {
    // Check file type
    const allowedTypes = /jpeg|jpg|png/;
    const extension = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimeType = allowedTypes.test(file.mimetype);
    
    if (extension && mimeType) {
        return cb(null, true);
    } else {
        cb(new Error('Only JPEG, JPG, and PNG files are allowed!'));
    }
};

// Configure multer
const upload = multer({
    storage,
    limits: {
        fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5000000 // 5MB default
    },
    fileFilter
});

// Error handling middleware for multer
const handleUploadError = (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                success: false,
                message: 'File size too large. Maximum 5MB allowed.'
            });
        }
    }
    
    if (err && typeof err.message === 'string' && err.message.includes('Only JPEG')) {
        return res.status(400).json({
            success: false,
            message: err.message
        });
    }
    
    next(err);
};

module.exports = { upload, handleUploadError };
