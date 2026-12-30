const mongoose = require('mongoose');

const PayoutSchema = new mongoose.Schema({
    providerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    amountNgn: {
        type: Number,
        required: true,
        min: 0
    },
    bankName: {
        type: String,
        required: true,
        trim: true
    },
    accountNumberMasked: {
        type: String,
        required: true,
        trim: true
    },
    status: {
        type: String,
        enum: ['pending', 'paid', 'failed'],
        default: 'pending'
    },
    requestedAt: {
        type: Date,
        default: Date.now
    },
    processedAt: {
        type: Date
    }
}, { timestamps: true });

module.exports = mongoose.model('Payout', PayoutSchema);
