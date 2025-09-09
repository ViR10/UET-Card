const User = require('../models/User');
const { uploadBuffer, deleteFileById } = require('../utils/gridfs');
const mongoose = require('mongoose');

// Get student profile
const getProfile = async (req, res) => {
    try {
        const student = await User.findById(req.user.id).select('-password');
        
        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student profile not found'
            });
        }

        res.json({
            success: true,
            data: student
        });

    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch profile',
            error: error.message
        });
    }
};

// Update student profile
const updateProfile = async (req, res) => {
    try {
        // Fetch current profile and enforce lock after submission (unless rejected)
        const current = await User.findById(req.user.id);
        if (!current) {
            return res.status(404).json({ success: false, message: 'Student not found' });
        }
        // Block edits only while a submitted profile is pending review
        if (current.approvalStatus === 'pending' && current.profileSubmitted) {
            return res.status(400).json({
                success: false,
                message: 'Profile is locked while pending review. Please wait for admin decision.'
            });
        }

        const {
            cnic,
            registrationNumber,
            expiryDate
        } = req.body || {};

        const updateData = {};
        if (cnic) updateData.cnic = cnic;
        if (registrationNumber) updateData.registrationNumber = registrationNumber;
        if (expiryDate) updateData.expiryDate = new Date(expiryDate);

        // If profile was approved, mark as needing re-approval upon any change
        if (current.approvalStatus === 'approved') {
            updateData.profileSubmitted = false;
            updateData.approvalStatus = 'pending';
        }

        // Handle file upload (store in GridFS)
        if (req.file && req.file.buffer) {
            // Delete old GridFS file if present
            if (current && current.profilePhoto && current.profilePhoto.gridfsId) {
                try { await deleteFileById(current.profilePhoto.gridfsId); } catch (e) { /* ignore */ }
            }

            // Build filename
            const userIdPart = req.user && req.user.id ? String(req.user.id) : 'anon';
            const ts = Date.now();
            const ext = (req.file.originalname || '').split('.').pop() || 'jpg';
            const safeExt = ext.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
            const filename = `profile-${userIdPart}-${ts}.${safeExt}`;

            // Upload to GridFS
            const saved = await uploadBuffer({
                buffer: req.file.buffer,
                filename,
                contentType: req.file.mimetype || 'image/jpeg',
                metadata: { userId: userIdPart }
            });

            if (!saved || !saved._id) {
                throw new Error('Failed to save file to GridFS');
            }

            updateData.profilePhoto = {
                gridfsId: saved._id,
                filename: saved.filename || filename,
                originalName: req.file.originalname,
                size: req.file.size,
                contentType: req.file.mimetype || 'image/jpeg',
                uploadDate: new Date()
            };
        }

        const student = await User.findByIdAndUpdate(
            req.user.id,
            updateData,
            { new: true, runValidators: true }
        ).select('-password');

        res.json({
            success: true,
            message: 'Profile updated successfully',
            data: student
        });

    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update profile',
            error: error.message
        });
    }
};

// Submit profile for approval
const submitForApproval = async (req, res) => {
    try {
        const student = await User.findById(req.user.id);
        
        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }

        // Check if profile is complete
        if (!student.cnic || !student.registrationNumber || !student.expiryDate || !student.profilePhoto) {
            return res.status(400).json({
                success: false,
                message: 'Please complete all profile fields before submitting'
            });
        }

        // Update submission status
        student.profileSubmitted = true;
        student.submissionDate = new Date();
        student.approvalStatus = 'pending';
        
        await student.save();

        res.json({
            success: true,
            message: 'Profile submitted for approval successfully'
        });

    } catch (error) {
        console.error('Submit approval error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to submit profile',
            error: error.message
        });
    }
};

// Get ID card (only if approved)
const getIdCard = async (req, res) => {
    try {
        const student = await User.findById(req.user.id).select('-password');
        
        if (!student) {
            return res.status(404).json({
                success: false,
                message: 'Student not found'
            });
        }

        if (student.approvalStatus !== 'approved') {
            return res.status(403).json({
                success: false,
                message: 'ID card not available. Your profile is still pending approval.'
            });
        }

        res.json({
            success: true,
            message: 'ID card data retrieved successfully',
            data: {
                fullName: student.fullName,
                registrationNumber: student.registrationNumber,
                cnic: student.cnic,
                expiryDate: student.expiryDate,
                profilePhoto: student.profilePhoto
            }
        });

    } catch (error) {
        console.error('Get ID card error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to get ID card',
            error: error.message
        });
    }
};

module.exports = {
    getProfile,
    updateProfile,
    submitForApproval,
    getIdCard
};
