const mongoose = require('mongoose');

const HazardReportSchema = new mongoose.Schema({
    authorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    authorName: {
        type: String,
        required: true,
        trim: true
    },
    authorHandle: {
        type: String,
        trim: true,
        default: ''
    },
    category: {
        type: String,
        trim: true,
        default: 'Hazard'
    },
    content: {
        type: String,
        required: true,
        trim: true
    },
    locationArea: {
        type: String,
        trim: true,
        default: 'Nigeria'
    },
    isUrgent: {
        type: Boolean,
        default: false
    },
    resolved: {
        type: Boolean,
        default: false
    },
    resolvedAt: {
        type: Date
    },
    resolvedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, { timestamps: true });

module.exports = mongoose.model('HazardReport', HazardReportSchema);
