const mongoose = require('mongoose');

const AuditLogSchema = new mongoose.Schema({
    adminId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    },
    adminEmail: {
        type: String,
        trim: true,
        default: 'admin@arrowdrive.ng'
    },
    action: {
        type: String,
        required: true,
        trim: true
    },
    targetType: {
        type: String,
        required: true,
        trim: true
    },
    targetId: {
        type: String,
        trim: true,
        default: ''
    },
    note: {
        type: String,
        trim: true,
        default: ''
    }
}, { timestamps: true });

module.exports = mongoose.model('AuditLog', AuditLogSchema);
