const mongoose = require('mongoose');

const ServicePricingSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    priceLabel: {
        type: String,
        trim: true
    },
    durationOrTime: {
        type: String,
        required: true,
        trim: true
    }
}, { _id: true });

const ProviderProfileSchema = new mongoose.Schema({
    serviceCategories: {
        type: [String],
        default: []
    },
    serviceName: {
        type: String,
        trim: true,
        default: ''
    },
    servicesOffered: {
        type: [String],
        default: []
    },
    serviceArea: {
        type: String,
        trim: true,
        default: ''
    },
    availability: {
        type: String,
        trim: true,
        default: '24/7'
    },
    phone: {
        type: String,
        trim: true,
        default: ''
    },
    whatsapp: {
        type: String,
        trim: true,
        default: ''
    },
    yearsExperience: {
        type: String,
        trim: true,
        default: ''
    },
    proofUrl: {
        type: String,
        trim: true,
        default: ''
    },
    bio: {
        type: String,
        trim: true,
        default: ''
    },
    servicesWithPricing: {
        type: [ServicePricingSchema],
        default: []
    },
    workingHours: {
        days: {
            type: String,
            trim: true,
            default: 'Mon-Sun'
        },
        hours: {
            type: String,
            trim: true,
            default: '24/7'
        }
    },
    rating: {
        type: Number,
        default: 0
    },
    jobsCompleted: {
        type: Number,
        default: 0
    },
    avgResponseMinutes: {
        type: Number,
        default: 0
    },
    submittedAt: {
        type: Date
    },
    reviewedAt: {
        type: Date
    },
    reviewNote: {
        type: String,
        trim: true,
        default: ''
    }
}, { _id: false });

const UserSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },
    username: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },
    password: {
        type: String,
        required: function () {
            return this.authProvider === 'local';
        }
    },
    authProvider: {
        type: String,
        enum: ['local', 'google', 'apple'],
        default: 'local'
    },
    googleId: {
        type: String,
        unique: true,
        sparse: true,
        trim: true
    },
    appleId: {
        type: String,
        unique: true,
        sparse: true,
        trim: true
    },
    avatarUrl: {
        type: String,
        trim: true
    },
    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },
    accountStatus: {
        type: String,
        enum: ['active', 'suspended'],
        default: 'active'
    },
    tripCount: {
        type: Number,
        default: 0
    },
    reportCount: {
        type: Number,
        default: 0
    },
    providerStatus: {
        type: String,
        enum: ['none', 'pending', 'approved', 'rejected'],
        default: 'none'
    },
    providerProfile: {
        type: ProviderProfileSchema,
        default: () => ({})
    },
    // Password reset fields
    resetPasswordToken: {
        type: String
    },
    resetPasswordExpires: {
        type: Date
    }
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);
