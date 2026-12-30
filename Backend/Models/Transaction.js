const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    providerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    serviceName: {
        type: String,
        required: true,
        trim: true
    },
    serviceCategory: {
        type: String,
        trim: true,
        default: 'Mechanic'
    },
    amountNgn: {
        type: Number,
        required: true,
        min: 0
    },
    platformFeeNgn: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    providerNetNgn: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    status: {
        type: String,
        enum: ['pending', 'active', 'completed', 'refunded', 'cancelled', 'disputed'],
        default: 'pending'
    },
    paymentRef: {
        type: String,
        trim: true,
        default: ''
    },
    locationArea: {
        type: String,
        trim: true,
        default: 'Nigeria'
    },
    disputeNote: {
        type: String,
        trim: true,
        default: ''
    }
}, { timestamps: true });

module.exports = mongoose.model('Transaction', TransactionSchema);
