const mongoose = require('mongoose');

const BroadcastSchema = new mongoose.Schema({
    adminId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    message: {
        type: String,
        required: true,
        trim: true
    },
    targetAudience: {
        type: String,
        enum: ['all', 'users', 'providers'],
        default: 'all'
    },
    stateFilter: {
        type: String,
        trim: true,
        default: 'All Nigeria'
    }
}, { timestamps: true });

module.exports = mongoose.model('Broadcast', BroadcastSchema);
