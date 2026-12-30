const mongoose = require('mongoose');

const SystemSettingSchema = new mongoose.Schema({
    commissionRatePercent: {
        type: Number,
        default: 15,
        min: 0,
        max: 50
    },
    maintenanceMode: {
        type: Boolean,
        default: false
    },
    allowNewProviderApplications: {
        type: Boolean,
        default: true
    },
    smartVoicePriceNgn: {
        type: Number,
        default: 2500,
        min: 0
    }
}, { timestamps: true });

module.exports = mongoose.model('SystemSetting', SystemSettingSchema);
